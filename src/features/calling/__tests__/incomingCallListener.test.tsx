import React from 'react';
import { act, render, waitFor } from '@testing-library/react-native';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (...a: any[]) => mockPush(...a) } }));
jest.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ user: { id: 'me' } }) }));

let mockIncoming: ((call: any) => void) | null = null;
const mockUnsubscribe = jest.fn();
jest.mock('../services/callService', () => ({
  reconcileActiveCalls: jest.fn(),
  subscribeToIncomingCalls: jest.fn((_id: string, cb: any) => { mockIncoming = cb; return mockUnsubscribe; }),
}));

import IncomingCallListener from '../components/IncomingCallListener';
import { reconcileActiveCalls } from '../services/callService';

const ringing = { id: 'c1', status: 'ringing', receiver_id: 'me', caller_id: 'other' };

beforeEach(() => { jest.clearAllMocks(); mockIncoming = null; (reconcileActiveCalls as jest.Mock).mockResolvedValue([]); });

it('opens the call screen once per incoming ringing call', async () => {
  await render(<IncomingCallListener />);
  await act(async () => { mockIncoming!(ringing); mockIncoming!(ringing); });
  expect(mockPush).toHaveBeenCalledTimes(1);
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/(app)/calling/[callId]', params: { callId: 'c1' } });
});

it('ignores calls that are no longer ringing', async () => {
  await render(<IncomingCallListener />);
  await act(async () => { mockIncoming!({ ...ringing, id: 'c2', status: 'cancelled' }); });
  expect(mockPush).not.toHaveBeenCalled();
});

it('reconciles stale calls on mount and surfaces a call that is ringing now', async () => {
  (reconcileActiveCalls as jest.Mock).mockResolvedValue([{ ...ringing, id: 'c3' }]);
  await render(<IncomingCallListener />);
  expect(reconcileActiveCalls).toHaveBeenCalledWith('me');
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith({ pathname: '/(app)/calling/[callId]', params: { callId: 'c3' } }));
});

it('unsubscribes on unmount', async () => {
  const screen = await render(<IncomingCallListener />);
  await screen.unmount();
  expect(mockUnsubscribe).toHaveBeenCalled();
});
