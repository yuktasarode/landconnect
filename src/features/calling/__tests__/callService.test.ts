jest.mock('../../../lib/supabase', () => ({ supabase: { rpc: jest.fn(), from: jest.fn(), functions: { invoke: jest.fn() }, channel: jest.fn(), removeChannel: jest.fn() } }));
import { supabase } from '../../../lib/supabase';
import { startCall, transitionCall, requestCallToken } from '../services/callService';

describe('callService', () => {
  it('rejects invalid runtime call types before RPC', async () => {
    await expect(startCall('conversation-1', 'receiver-1', 'screen-share' as any)).rejects.toThrow('Invalid call type');
    expect(supabase.rpc).not.toHaveBeenCalled();
  });
  beforeEach(() => jest.clearAllMocks());
  it('creates a call through the authorized RPC', async () => {
    const call = { id: 'call-1', status: 'ringing' };
    (supabase.rpc as jest.Mock).mockResolvedValue({ data: call, error: null });
    await expect(startCall('conv-1', 'user-2', 'audio')).resolves.toEqual(call);
    expect(supabase.rpc).toHaveBeenCalledWith('start_call', { target_conversation: 'conv-1', target_receiver: 'user-2', requested_type: 'audio' });
  });
  it('rejects missing participants before calling Supabase', async () => {
    await expect(startCall('', 'user-2', 'audio')).rejects.toThrow('Conversation and receiver are required');
    expect(supabase.rpc).not.toHaveBeenCalled();
  });
  it('transitions call state through RPC', async () => {
    const call = { id: 'call-1', status: 'ended' };
    (supabase.rpc as jest.Mock).mockResolvedValue({ data: call, error: null });
    await expect(transitionCall('call-1', 'end')).resolves.toEqual(call);
    expect(supabase.rpc).toHaveBeenCalledWith('transition_call', { target_call: 'call-1', requested_action: 'end' });
  });
  it('requires server URL and token from the function response', async () => {
    (supabase.functions.invoke as jest.Mock).mockResolvedValue({ data: {}, error: null });
    await expect(requestCallToken('call-1')).rejects.toThrow('Call credentials are unavailable');
  });
});
