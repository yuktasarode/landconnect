/**
 * Two-phone simulation of messaging and calling.
 *
 * The buyer's and the seller's real screens (chat, incoming-call listener, call screen)
 * are rendered at the same time, each with its own signed-in user, and talk to each
 * other only through a shared fake backend that follows the same rules as the database
 * functions and delivers realtime events (see src/test/helpers/fakeChatBackend.ts).
 */
import React from 'react';
import { Alert, View } from 'react-native';
import { act, fireEvent, render, waitFor, within } from '@testing-library/react-native';
import { createFakeChatBackend, type FakeChatBackend } from '../../../test/helpers/fakeChatBackend';
import { RING_TIMEOUT_MS } from '../../calling/callUi';

let mockBackend: FakeChatBackend;
const mockPush = jest.fn();
const mockBack = jest.fn();

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
// Route params come from the phone the screen is on (each phone has its own navigation).
jest.mock('expo-router', () => {
  const { createContext, useContext } = require('react');
  const PhoneParams = createContext({});
  return {
    PhoneParams,
    router: { push: (...a: any[]) => mockPush(...a), back: () => mockBack(), replace: jest.fn(), canGoBack: () => true },
    useLocalSearchParams: () => useContext(PhoneParams),
  };
});
// Each phone gets its own signed-in user through context, so two users can be on screen at once.
jest.mock('../../auth/AuthProvider', () => {
  const { createContext, useContext } = require('react');
  const PhoneUser = createContext(null);
  return { PhoneUser, useAuth: () => useContext(PhoneUser) };
});
jest.mock('../../messaging/services/messageService', () => ({
  sendMessage: (...a: [string, string, string]) => mockBackend.sendMessage(...a),
  getMessages: (id: string) => mockBackend.getMessages(id),
  subscribeToMessages: (id: string, cb: any) => mockBackend.subscribeToMessages(id, cb),
}));
jest.mock('../../messaging/services/conversationService', () => ({
  getConversation: (id: string) => mockBackend.getConversation(id),
}));
jest.mock('../../meetings/services/meetingService', () => ({
  getOpenMeetingForProperty: jest.fn(async () => null),
}));
jest.mock('../../calling/services/callService', () => ({
  startCall: (...a: [string, string, any]) => mockBackend.startCall(...a),
  transitionCall: (...a: [string, any]) => mockBackend.transitionCall(...a),
  getCall: (id: string) => mockBackend.getCall(id),
  requestCallToken: (id: string) => mockBackend.requestCallToken(id),
  subscribeToCallUpdates: (id: string, cb: any) => mockBackend.subscribeToCallUpdates(id, cb),
  subscribeToIncomingCalls: (id: string, cb: any) => mockBackend.subscribeToIncomingCalls(id, cb),
  getParticipantName: (id: string) => mockBackend.getParticipantName(id),
  reconcileActiveCalls: () => mockBackend.reconcileActiveCalls(),
}));
// LiveKit media can't run in Jest; the room shows who joined and offers a hang-up button.
jest.mock('../../calling/components/CallRoom', () => {
  const { Pressable, Text } = require('react-native');
  return {
    __esModule: true,
    default: (props: any) => (
      <Pressable accessibilityRole="button" accessibilityLabel="Hang up" onPress={props.onHangUp}>
        <Text>{`IN ${props.callType} CALL WITH ${props.peerName}`}</Text>
      </Pressable>
    ),
  };
});

import ChatScreen from '../../../../app/(app)/messages/[conversationId]';
import CallingScreen from '../../../../app/(app)/calling/[callId]';
import IncomingCallListener from '../../calling/components/IncomingCallListener';
import CallAction from '../../calling/components/CallAction';

const { PhoneUser } = jest.requireMock('../../auth/AuthProvider');
const { PhoneParams } = jest.requireMock('expo-router');

const BUYER = 'buyer-1';
const SELLER = 'seller-1';
const BROKER = 'broker-1';
const CHAT = 'conv-buyer-seller';
const BROKER_CHAT = 'conv-broker-seller';

// ── Phones ──────────────────────────────────────────────────────────────────
// All phones live in ONE rendered tree, side by side, each with its own signed-in user
// and its own route params. Showing a new screen on a phone replaces (unmounts) the old one.
type Slot = { userId: string; params: Record<string, string>; screen: React.ReactElement; key: number };
let slots = new Map<string, Slot>();
let root: Awaited<ReturnType<typeof render>> | null = null;
let nextKey = 0;

function Phones() {
  return (
    <View>
      {[...slots].map(([name, slot]) => (
        <PhoneUser.Provider key={`${name}-${slot.key}`} value={{ user: { id: slot.userId }, session: { user: { id: slot.userId } }, profile: null, loading: false }}>
          <PhoneParams.Provider value={slot.params}>
            <View testID={`phone-${name}`}>{slot.screen}</View>
          </PhoneParams.Provider>
        </PhoneUser.Provider>
      ))}
    </View>
  );
}

async function refresh() {
  if (root) await root.rerender(<Phones />);
  else root = await render(<Phones />);
}

/** Queries scoped to one phone's screen (always resolved against the latest render). */
function on(name: string): ReturnType<typeof within> {
  return new Proxy({} as ReturnType<typeof within>, { get: (_t, prop) => (within(root!.getByTestId(`phone-${name}`)) as any)[prop] });
}

async function show(name: string, userId: string, screen: React.ReactElement, params: Record<string, string> = {}) {
  slots.set(name, { userId, params, screen, key: nextKey++ });
  await refresh();
  return on(name);
}

async function hide(name: string) {
  slots.delete(name);
  await refresh();
}

async function openChat(userId: string) {
  const p = await show(userId, userId, <ChatScreen />, { conversationId: CHAT });
  await waitFor(() => expect(p.getByPlaceholderText('Write a message…')).toBeTruthy());
  return p;
}

async function send(p: ReturnType<typeof on>, text: string) {
  await fireEvent.changeText(p.getByPlaceholderText('Write a message…'), text);
  await fireEvent.press(p.getByText('Send'));
}

/** Navigates `userId`'s phone to the call screen (replacing whatever it showed). */
async function openCall(userId: string, callId: string) {
  const p = await show(userId, userId, <CallingScreen />, { callId });
  await waitFor(() => expect(p.queryByText('Call not found')).toBeNull());
  return p;
}

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  slots = new Map();
  root = null;
  mockBackend = createFakeChatBackend();
  mockBackend.addUser(BUYER, 'Asha Buyer');
  mockBackend.addUser(SELLER, 'Ravi Seller');
  mockBackend.addUser(BROKER, 'Meera Broker');
  mockBackend.addConversation(CHAT, [BUYER, SELLER], { id: 'prop-1', title: '2-acre farmland near Nashik' });
  mockBackend.addConversation(BROKER_CHAT, [BROKER, SELLER]);
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => {
  jest.useRealTimers();
  alertSpy.mockRestore();
});

// ─────────────────────────────────────────────────────────────────────────────
describe('messaging between two phones', () => {
  it('each side sees the other person and the listing in the chat header', async () => {
    const buyer = await openChat(BUYER);
    const seller = await openChat(SELLER);
    await waitFor(() => expect(buyer.getByText('Ravi Seller')).toBeTruthy());
    await waitFor(() => expect(seller.getByText('Asha Buyer')).toBeTruthy());
    expect(buyer.getByText('2-acre farmland near Nashik')).toBeTruthy();
  });

  it('a message sent by the buyer appears instantly on both phones, and the reply comes back', async () => {
    const buyer = await openChat(BUYER);
    const seller = await openChat(SELLER);

    await send(buyer, '  Is the plot still available?  ');
    await waitFor(() => expect(seller.getByText('Is the plot still available?')).toBeTruthy());
    expect(buyer.getByText('Is the plot still available?')).toBeTruthy();
    expect(buyer.getByPlaceholderText('Write a message…').props.value).toBe('');

    await send(seller, 'Yes, site visits on Saturday.');
    await waitFor(() => expect(buyer.getByText('Yes, site visits on Saturday.')).toBeTruthy());

    // Same order everywhere: server history, buyer screen, seller screen.
    const order = ['Is the plot still available?', 'Yes, site visits on Saturday.'];
    expect(mockBackend.history(CHAT)).toEqual(order);
    for (const p of [buyer, seller]) {
      expect(p.getAllByText(/available\?|Saturday/).map((n) => n.props.children)).toEqual(order);
    }
  });

  it('someone opening the chat later sees the full history in order', async () => {
    await mockBackend.receiveFrom(BUYER, CHAT, 'Hello');
    await mockBackend.receiveFrom(SELLER, CHAT, 'Hi, how can I help?');
    await mockBackend.receiveFrom(BUYER, CHAT, 'Price negotiable?');
    const seller = await openChat(SELLER);
    await waitFor(() => expect(seller.getByText('Price negotiable?')).toBeTruthy());
    expect(seller.getAllByText(/Hello|help\?|negotiable\?/).map((n) => n.props.children))
      .toEqual(['Hello', 'Hi, how can I help?', 'Price negotiable?']);
  });

  it('a realtime event delivered twice (reconnect) is shown only once', async () => {
    const buyer = await openChat(BUYER);
    await act(async () => { await mockBackend.receiveFrom(SELLER, CHAT, 'Documents are ready'); });
    await waitFor(() => expect(buyer.getByText('Documents are ready')).toBeTruthy());
    await act(async () => { mockBackend.redeliver(CHAT, 'Documents are ready'); });
    expect(buyer.getAllByText('Documents are ready')).toHaveLength(1);
  });

  it('a failed send keeps the text, shows the real reason, and the retry goes through', async () => {
    const buyer = await openChat(BUYER);
    const seller = await openChat(SELLER);
    mockBackend.failNextSend('Network request failed');
    await send(buyer, 'Can we meet tomorrow?');
    await waitFor(() => expect(buyer.getByText('Network request failed')).toBeTruthy());
    expect(buyer.getByPlaceholderText('Write a message…').props.value).toBe('Can we meet tomorrow?');
    expect(seller.queryByText('Can we meet tomorrow?')).toBeNull();

    await fireEvent.press(buyer.getByText('Send'));
    await waitFor(() => expect(seller.getByText('Can we meet tomorrow?')).toBeTruthy());
    expect(buyer.queryByText('Network request failed')).toBeNull();
  });

  it('blank messages cannot be sent', async () => {
    const buyer = await openChat(BUYER);
    await fireEvent.changeText(buyer.getByPlaceholderText('Write a message…'), '   \n  ');
    await fireEvent.press(buyer.getByText('Send'));
    expect(mockBackend.history(CHAT)).toEqual([]);
  });

  it('leaving the chat stops listening for new messages', async () => {
    const buyer = await openChat(BUYER);
    expect(mockBackend.messageSubscriberCount(CHAT)).toBe(1);
    await hide(BUYER);
    expect(mockBackend.messageSubscriberCount(CHAT)).toBe(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('calling between two phones', () => {
  /** Buyer taps the call button in the chat; seller's phone is listening for incoming calls. */
  async function buyerCallsSeller(type: 'audio' | 'video' = 'audio') {
    await show('seller-listener', SELLER, <IncomingCallListener />);
    const chat = await openChat(BUYER);
    await fireEvent.press(chat.getByLabelText(type === 'audio' ? 'Start audio call' : 'Start video call'));
    await waitFor(() => expect(mockBackend.lastCall()).toBeTruthy());
    return mockBackend.lastCall()!;
  }

  it('buyer calls, seller\'s phone rings, seller answers, both join, and hanging up ends it for both', async () => {
    const call = await buyerCallsSeller('audio');
    expect(call).toMatchObject({ caller_id: BUYER, receiver_id: SELLER, call_type: 'audio', status: 'ringing' });
    // Both phones navigate to the same call screen: the caller from the button, the receiver from the listener.
    const toCall = { pathname: '/(app)/calling/[callId]', params: { callId: call.id } };
    expect(mockPush.mock.calls.filter(([arg]) => JSON.stringify(arg) === JSON.stringify(toCall))).toHaveLength(2);

    const caller = await openCall(BUYER, call.id);
    const receiver = await openCall(SELLER, call.id);
    await waitFor(() => expect(caller.getByText('Calling… (audio call)')).toBeTruthy());
    await waitFor(() => expect(receiver.getByText('Incoming audio call')).toBeTruthy());
    await waitFor(() => expect(receiver.getByText('Asha Buyer')).toBeTruthy());
    expect(caller.queryByRole('button', { name: 'Accept' })).toBeNull();

    await fireEvent.press(receiver.getByRole('button', { name: 'Accept' }));
    await waitFor(() => expect(receiver.getByText('IN audio CALL WITH Asha Buyer')).toBeTruthy());
    await waitFor(() => expect(caller.getByText('IN audio CALL WITH Ravi Seller')).toBeTruthy());
    expect(mockBackend.call(call.id)!.status).toBe('accepted');

    await fireEvent.press(caller.getByRole('button', { name: 'Hang up' }));
    await waitFor(() => expect(caller.getByText('Call ended')).toBeTruthy());
    await waitFor(() => expect(receiver.getByText('Call ended')).toBeTruthy());
    expect(mockBackend.call(call.id)).toMatchObject({ status: 'ended' });
    expect(mockBackend.call(call.id)!.ended_at).not.toBeNull();
  });

  it('seller declines: each side sees the right outcome', async () => {
    const call = await buyerCallsSeller('video');
    const caller = await openCall(BUYER, call.id);
    const receiver = await openCall(SELLER, call.id);
    await waitFor(() => expect(receiver.getByText('Incoming video call')).toBeTruthy());

    await fireEvent.press(receiver.getByRole('button', { name: 'Decline' }));
    await waitFor(() => expect(receiver.getByText('You declined the call')).toBeTruthy());
    await waitFor(() => expect(caller.getByText('Call declined')).toBeTruthy());
    expect(mockBackend.call(call.id)!.status).toBe('rejected');
  });

  it('buyer cancels while ringing: seller sees a missed call', async () => {
    const call = await buyerCallsSeller();
    const caller = await openCall(BUYER, call.id);
    const receiver = await openCall(SELLER, call.id);
    await waitFor(() => expect(caller.getByRole('button', { name: 'Cancel' })).toBeTruthy());

    await fireEvent.press(caller.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(caller.getByText('Call cancelled')).toBeTruthy());
    await waitFor(() => expect(receiver.getByText('Missed call')).toBeTruthy());
    expect(receiver.queryByRole('button', { name: 'Accept' })).toBeNull();
  });

  it('nobody answers: the call gives up after the ring timeout', async () => {
    const call = await buyerCallsSeller();
    jest.useFakeTimers();
    const caller = await openCall(BUYER, call.id);
    const receiver = await openCall(SELLER, call.id);
    await waitFor(() => expect(receiver.getByText('Incoming audio call')).toBeTruthy());

    await act(async () => { jest.advanceTimersByTime(RING_TIMEOUT_MS + 10); });
    await waitFor(() => expect(caller.getByText('No answer')).toBeTruthy());
    await waitFor(() => expect(receiver.getByText('Missed call')).toBeTruthy());
    expect(mockBackend.call(call.id)!.status).toBe('cancelled');
  });

  it('edge case: a third person calling someone who is already on a call is told why it failed', async () => {
    const call = await buyerCallsSeller();
    const receiver = await openCall(SELLER, call.id);
    await waitFor(() => expect(receiver.getByRole('button', { name: 'Accept' })).toBeTruthy());
    await fireEvent.press(receiver.getByRole('button', { name: 'Accept' }));

    const broker = await show(BROKER, BROKER, <CallAction conversationId={BROKER_CHAT} receiverId={SELLER} callType="video" />);
    await fireEvent.press(broker.getByLabelText('Start video call'));
    await waitFor(() => expect(alertSpy).toHaveBeenCalledWith('Call could not start', 'A participant already has an active call'));
    expect(mockBackend.calls()).toHaveLength(1);
  });

  it('edge case: answering on one side while the caller cancels at the same moment ends cleanly', async () => {
    const call = await buyerCallsSeller();
    const caller = await openCall(BUYER, call.id);
    const receiver = await openCall(SELLER, call.id);
    await waitFor(() => expect(receiver.getByRole('button', { name: 'Accept' })).toBeTruthy());

    // The cancel reaches the server first; the receiver's Accept then loses the race.
    await act(async () => { await mockBackend.transitionCall(call.id, 'cancel'); });
    await fireEvent.press(receiver.queryByRole('button', { name: 'Accept' }) ?? receiver.getByText('Missed call'));
    await waitFor(() => expect(receiver.getByText('Missed call')).toBeTruthy());
    await waitFor(() => expect(caller.getByText('Call cancelled')).toBeTruthy());
    expect(alertSpy).not.toHaveBeenCalled();
    expect(mockBackend.call(call.id)!.status).toBe('cancelled');
  });

  it('after a call ends, the same two people can call again', async () => {
    const first = await buyerCallsSeller();
    await act(async () => { await mockBackend.transitionCall(first.id, 'accept'); await mockBackend.transitionCall(first.id, 'end'); });
    const second = await buyerCallsSeller('video');
    expect(second.id).not.toBe(first.id);
    expect(second.status).toBe('ringing');
  });

  it('leaving the call screen mid-call hangs up instead of leaving the call open', async () => {
    const call = await buyerCallsSeller();
    await act(async () => { await mockBackend.transitionCall(call.id, 'accept'); });
    const caller = await openCall(BUYER, call.id);
    await waitFor(() => expect(caller.getByText('IN audio CALL WITH Ravi Seller')).toBeTruthy());
    await hide(BUYER);
    await waitFor(() => expect(mockBackend.call(call.id)!.status).toBe('ended'));
    expect(mockBackend.callSubscriberCount(call.id)).toBe(0);
  });
});
