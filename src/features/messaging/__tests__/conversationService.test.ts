jest.mock('../../../lib/supabase', () => ({ supabase: { rpc: jest.fn(), from: jest.fn() } }));
import { supabase } from '../../../lib/supabase';
import { startConversation } from '../services/conversationService';
describe('conversationService', () => {
  beforeEach(() => jest.clearAllMocks());
  it('calls atomic start conversation RPC with property context', async () => {
    (supabase.rpc as jest.Mock).mockResolvedValue({ data: 'conv-1', error: null });
    await expect(startConversation('owner-1', 'property-1')).resolves.toBe('conv-1');
    expect(supabase.rpc).toHaveBeenCalledWith('start_conversation', { other_user_id: 'owner-1', property_id: 'property-1' });
  });
  it('passes property context separately so different properties do not merge', async () => {
    (supabase.rpc as jest.Mock).mockResolvedValue({ data: 'conversation', error: null });
    await startConversation('owner-1', 'property-a');
    await startConversation('owner-1', 'property-b');
    expect(supabase.rpc).toHaveBeenNthCalledWith(1, 'start_conversation', { other_user_id: 'owner-1', property_id: 'property-a' });
    expect(supabase.rpc).toHaveBeenNthCalledWith(2, 'start_conversation', { other_user_id: 'owner-1', property_id: 'property-b' });
  });
  it('rejects missing participant id without calling RPC', async () => {
    await expect(startConversation('')).rejects.toThrow('A conversation participant is required');
    expect(supabase.rpc).not.toHaveBeenCalled();
  });
  it('propagates database errors', async () => {
    (supabase.rpc as jest.Mock).mockResolvedValue({ data: null, error: new Error('Denied') });
    await expect(startConversation('owner-1')).rejects.toThrow('Denied');
  });
});
