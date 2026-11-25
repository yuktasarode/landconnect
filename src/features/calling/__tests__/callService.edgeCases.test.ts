jest.mock('../../../lib/supabase', () => ({ supabase: { rpc: jest.fn(), from: jest.fn(), functions: { invoke: jest.fn() }, channel: jest.fn(), removeChannel: jest.fn() } }));
import { supabase } from '../../../lib/supabase';
import { startCall, transitionCall, getCall, requestCallToken, subscribeToIncomingCalls, subscribeToCallUpdates } from '../services/callService';
import { ringingCall } from '../../../test/fixtures/calls';

describe('calling service integration boundaries and recovery cases', () => {
  beforeEach(() => jest.clearAllMocks());
  it.each(['audio', 'video'] as const)('creates requested %s call and records correct type', async (type) => {
    const record = { ...ringingCall, call_type: type };
    (supabase.rpc as jest.Mock).mockResolvedValue({ data: record, error: null });
    await expect(startCall('conversation-test-001', 'seller-test-001', type)).resolves.toMatchObject({ call_type: type, receiver_id: 'seller-test-001' });
  });
  it.each(['accept', 'reject', 'cancel', 'end'] as const)('dispatches %s transition', async (action) => {
    const data = { ...ringingCall, status: action === 'accept' ? 'accepted' : action === 'reject' ? 'rejected' : action === 'cancel' ? 'cancelled' : 'ended' };
    (supabase.rpc as jest.Mock).mockResolvedValue({ data, error: null });
    await expect(transitionCall(ringingCall.id, action)).resolves.toMatchObject({ id: ringingCall.id });
    expect(supabase.rpc).toHaveBeenCalledWith('transition_call', { target_call: ringingCall.id, requested_action: action });
  });
  it('rejects call start when server RPC errors', async () => {
    (supabase.rpc as jest.Mock).mockResolvedValue({ data: null, error: new Error('receiver unavailable') });
    await expect(startCall('conversation-test-001', 'seller-test-001', 'audio')).rejects.toThrow('receiver unavailable');
  });
  it('rejects null RPC responses for transitions', async () => {
    (supabase.rpc as jest.Mock).mockResolvedValue({ data: null, error: null });
    await expect(transitionCall('call-test-001', 'end')).rejects.toThrow('Call state could not be updated');
  });
  it('loads persisted call record and propagates lookup errors', async () => {
    const single = jest.fn().mockResolvedValueOnce({ data: ringingCall, error: null }).mockResolvedValueOnce({ data: null, error: new Error('missing call') });
    const eq = jest.fn().mockReturnValue({ single }); const select = jest.fn().mockReturnValue({ eq });
    (supabase.from as jest.Mock).mockReturnValue({ select });
    await expect(getCall(ringingCall.id)).resolves.toEqual(ringingCall);
    await expect(getCall('missing')).rejects.toThrow('missing call');
  });
  it('subscribes to a specific call status and cleans up', () => {
    const channel = { on: jest.fn(), subscribe: jest.fn() };
    channel.on.mockReturnValue(channel);
    channel.subscribe.mockReturnValue(channel);
    (supabase.channel as jest.Mock).mockReturnValue(channel);
    const callback = jest.fn();
    const cleanup = subscribeToCallUpdates(ringingCall.id, callback);
    expect(supabase.channel).toHaveBeenCalledWith(`calls:updates:${ringingCall.id}`);
    expect(channel.on).toHaveBeenCalledWith('postgres_changes', expect.objectContaining({ table: 'calls', event: 'UPDATE', filter: `id=eq.${ringingCall.id}` }), expect.any(Function));
    const handler = channel.on.mock.calls[0][2];
    const updated = { ...ringingCall, status: 'accepted' };
    handler({ new: updated });
    expect(callback).toHaveBeenCalledWith(updated);
    cleanup();
    expect(supabase.removeChannel).toHaveBeenCalledWith(channel);
  });
  it('propagates token endpoint errors and rejects missing credentials', async () => {
    (supabase.functions.invoke as jest.Mock).mockResolvedValueOnce({ data: null, error: new Error('expired session') }).mockResolvedValueOnce({ data: { serverUrl: 'wss://rtc.test', token: 'token' }, error: null }).mockResolvedValueOnce({ data: { serverUrl: '', token: '' }, error: null });
    await expect(requestCallToken('call-test-001')).rejects.toThrow('expired session');
    await expect(requestCallToken('call-test-001')).resolves.toEqual({ serverUrl: 'wss://rtc.test', token: 'token' });
    await expect(requestCallToken('call-test-001')).rejects.toThrow('Call credentials are unavailable');
  });
  it('filters incoming subscription by receiver and cleans up channel', () => {
    const channel = { on: jest.fn(), subscribe: jest.fn() }; channel.on.mockReturnValue(channel); channel.subscribe.mockReturnValue(channel);
    (supabase.channel as jest.Mock).mockReturnValue(channel);
    const callback = jest.fn(); const cleanup = subscribeToIncomingCalls('seller-test-001', callback);
    expect(supabase.channel).toHaveBeenCalledWith('calls:incoming:seller-test-001');
    expect(channel.on).toHaveBeenCalledWith('postgres_changes', expect.objectContaining({ table: 'calls', filter: 'receiver_id=eq.seller-test-001', event: 'INSERT' }), expect.any(Function));
    const handler = channel.on.mock.calls[0][2]; handler({ new: ringingCall }); expect(callback).toHaveBeenCalledWith(ringingCall);
    cleanup(); expect(supabase.removeChannel).toHaveBeenCalledWith(channel);
  });
});
