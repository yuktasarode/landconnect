import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

const mockBack = jest.fn();
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  router: { back: () => mockBack(), replace: (...a: any[]) => mockReplace(...a), canGoBack: () => true },
  useLocalSearchParams: () => ({ callId: 'call-1' }),
}));

let mockUserId = 'receiver-1';
jest.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ user: { id: mockUserId } }) }));

jest.mock('../components/CallRoom', () => {
  const { Text, Pressable } = require('react-native');
  return {
    __esModule: true,
    default: (props: any) => (
      <Pressable accessibilityRole="button" accessibilityLabel="room-hangup" onPress={props.onHangUp}>
        <Text>{`ROOM ${props.callType} ${props.serverUrl} ${props.token} ${props.peerName}`}</Text>
      </Pressable>
    ),
  };
});

let mockUpdate: ((call: any) => void) | null = null;
const mockUnsubscribe = jest.fn();
jest.mock('../services/callService', () => ({
  getCall: jest.fn(),
  getParticipantName: jest.fn(),
  requestCallToken: jest.fn(),
  transitionCall: jest.fn(),
  subscribeToCallUpdates: jest.fn((_id: string, cb: any) => { mockUpdate = cb; return mockUnsubscribe; }),
}));

import CallingScreen from '../../../../app/(app)/calling/[callId]';
import { getCall, getParticipantName, requestCallToken, transitionCall } from '../services/callService';
import { RING_TIMEOUT_MS } from '../callUi';

const baseCall = {
  id: 'call-1', conversation_id: 'conv-1', caller_id: 'caller-1', receiver_id: 'receiver-1',
  call_type: 'video', status: 'ringing', room_name: 'lc-room', created_at: '2026-11-25T00:00:00Z', accepted_at: null, ended_at: null,
};

beforeEach(() => {
  jest.clearAllMocks();
  mockUpdate = null;
  mockUserId = 'receiver-1';
  (getCall as jest.Mock).mockResolvedValue(baseCall);
  (getParticipantName as jest.Mock).mockResolvedValue('Asha Patel');
  (requestCallToken as jest.Mock).mockResolvedValue({ serverUrl: 'wss://lk', token: 'tok' });
  (transitionCall as jest.Mock).mockImplementation(async (_id: string, action: string) => ({
    ...baseCall,
    status: { accept: 'accepted', reject: 'rejected', cancel: 'cancelled', end: 'ended' }[action],
  }));
});

describe('CallingScreen — receiver', () => {
  it('shows an incoming call with the caller name and Accept/Decline', async () => {
    const screen = await render(<CallingScreen />);
    await waitFor(() => expect(screen.getByText('Asha Patel')).toBeTruthy());
    expect(screen.getByText('Incoming video call')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Accept' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Decline' })).toBeTruthy();
    expect(getParticipantName).toHaveBeenCalledWith('caller-1');
  });

  it('accepting fetches a token once and joins the media room', async () => {
    const screen = await render(<CallingScreen />);
    await waitFor(() => screen.getByRole('button', { name: 'Accept' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Accept' }));
    await waitFor(() => expect(screen.getByText('ROOM video wss://lk tok Asha Patel')).toBeTruthy());
    expect(transitionCall).toHaveBeenCalledWith('call-1', 'accept');
    expect(requestCallToken).toHaveBeenCalledTimes(1);
  });

  it('declining shows the outcome and leaves the screen', async () => {
    jest.useFakeTimers();
    try {
      const screen = await render(<CallingScreen />);
      await waitFor(() => screen.getByRole('button', { name: 'Decline' }));
      await fireEvent.press(screen.getByRole('button', { name: 'Decline' }));
      await waitFor(() => expect(screen.getByText('You declined the call')).toBeTruthy());
      expect(transitionCall).toHaveBeenCalledWith('call-1', 'reject');
      await act(async () => { jest.advanceTimersByTime(2000); });
      expect(mockBack).toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it('hanging up inside the room ends the call', async () => {
    (getCall as jest.Mock).mockResolvedValue({ ...baseCall, status: 'accepted' });
    const screen = await render(<CallingScreen />);
    await waitFor(() => screen.getByRole('button', { name: 'room-hangup' }));
    await fireEvent.press(screen.getByRole('button', { name: 'room-hangup' }));
    await waitFor(() => expect(transitionCall).toHaveBeenCalledWith('call-1', 'end'));
    await waitFor(() => expect(screen.getByText('Call ended')).toBeTruthy());
  });

  it('closes the room when the other side ends the call (realtime update)', async () => {
    (getCall as jest.Mock).mockResolvedValue({ ...baseCall, status: 'accepted' });
    const screen = await render(<CallingScreen />);
    await waitFor(() => screen.getByText(/^ROOM/));
    await act(async () => { mockUpdate!({ ...baseCall, status: 'ended' }); });
    expect(screen.queryByText(/^ROOM/)).toBeNull();
    expect(screen.getByText('Call ended')).toBeTruthy();
  });
});

describe('CallingScreen — caller', () => {
  beforeEach(() => { mockUserId = 'caller-1'; });

  it('shows Calling… with a Cancel button', async () => {
    const screen = await render(<CallingScreen />);
    await waitFor(() => expect(screen.getByText('Calling… (video call)')).toBeTruthy());
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Accept' })).toBeNull();
    expect(getParticipantName).toHaveBeenCalledWith('receiver-1');
  });

  it('cancels automatically with "No answer" after the ring timeout', async () => {
    jest.useFakeTimers();
    try {
      const screen = await render(<CallingScreen />);
      await waitFor(() => screen.getByText('Calling… (video call)'));
      await act(async () => { jest.advanceTimersByTime(RING_TIMEOUT_MS + 10); });
      expect(transitionCall).toHaveBeenCalledWith('call-1', 'cancel');
      await waitFor(() => expect(screen.getByText('No answer')).toBeTruthy());
    } finally {
      jest.useRealTimers();
    }
  });

  it('shows "Call declined" when the receiver rejects', async () => {
    const screen = await render(<CallingScreen />);
    await waitFor(() => screen.getByText('Calling… (video call)'));
    await act(async () => { mockUpdate!({ ...baseCall, status: 'rejected' }); });
    expect(screen.getByText('Call declined')).toBeTruthy();
  });

  it('cancels a still-ringing call if the caller leaves the screen', async () => {
    const screen = await render(<CallingScreen />);
    await waitFor(() => screen.getByText('Calling… (video call)'));
    await screen.unmount();
    expect(transitionCall).toHaveBeenCalledWith('call-1', 'cancel');
    expect(mockUnsubscribe).toHaveBeenCalled();
  });

  it('ends the call if the token cannot be issued', async () => {
    (getCall as jest.Mock).mockResolvedValue({ ...baseCall, status: 'accepted' });
    (requestCallToken as jest.Mock).mockRejectedValue(new Error('Calling service is not configured'));
    await render(<CallingScreen />);
    await waitFor(() => expect(transitionCall).toHaveBeenCalledWith('call-1', 'end'));
  });
});

describe('CallingScreen — missing call', () => {
  it('renders "Call not found"', async () => {
    (getCall as jest.Mock).mockRejectedValue(new Error('nope'));
    const screen = await render(<CallingScreen />);
    await waitFor(() => expect(screen.getByText('Call not found')).toBeTruthy());
  });
});
