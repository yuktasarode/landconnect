jest.mock('../../../lib/supabase', () => ({ supabase: { from: jest.fn(), channel: jest.fn(), removeChannel: jest.fn() } }));
import { supabase } from '../../../lib/supabase';
import { sendMessage, getMessages, subscribeToMessages } from '../services/messageService';
const mockSupabase = supabase as jest.Mocked<typeof supabase>;
describe('messageService', () => {
  beforeEach(() => jest.clearAllMocks());
  it('rejects empty message before making a database request', async () => {
    await expect(sendMessage('c1', 'u1', '  ')).rejects.toThrow('Message cannot be empty');
    expect(mockSupabase.from).not.toHaveBeenCalled();
  });
  it('persists trimmed message content', async () => {
    const single = jest.fn().mockResolvedValue({ data: { id: 'm1', content: 'Hi', sender_id: 'u1' }, error: null });
    const select = jest.fn().mockReturnValue({ single });
    const insert = jest.fn().mockReturnValue({ select });
    (mockSupabase.from as jest.Mock).mockReturnValue({ insert });
    await expect(sendMessage('c1', 'u1', '  Hi  ')).resolves.toMatchObject({ id: 'm1', content: 'Hi' });
    expect(insert).toHaveBeenCalledWith({ conversation_id: 'c1', sender_id: 'u1', content: 'Hi' });
  });
  it('loads messages oldest-first for display and signals pagination', async () => {
    const rows = Array.from({ length: 41 }, (_, i) => ({ id: `m${40 - i}`, created_at: new Date(40 - i).toISOString() }));
    const limit = jest.fn().mockResolvedValue({ data: rows, error: null });
    const lt = jest.fn().mockReturnValue({ limit });
    const query = { eq: jest.fn().mockReturnValue({ order: jest.fn().mockReturnValue({ limit }) }), order: jest.fn().mockReturnValue({ limit }), limit, lt };
    (mockSupabase.from as jest.Mock).mockReturnValue({ select: jest.fn().mockReturnValue(query) });
    const result = await getMessages('c1');
    expect(result.messages).toHaveLength(40);
    expect(result.messages[0].id).toBe('m1');
    expect(result.messages[39].id).toBe('m40');
    expect(result.hasMore).toBe(true);
  });
  it('propagates persistence errors', async () => {
    const single = jest.fn().mockResolvedValue({ data: null, error: new Error('Insert denied') });
    const select = jest.fn().mockReturnValue({ single });
    const insert = jest.fn().mockReturnValue({ select });
    (mockSupabase.from as jest.Mock).mockReturnValue({ insert });
    await expect(sendMessage('c1', 'u1', 'hello')).rejects.toThrow('Insert denied');
  });
  it('subscribes to conversation-specific inserts and returns cleanup', () => {
  const channel = {
    on: jest.fn(),
    subscribe: jest.fn(),
  };

  channel.on.mockReturnValue(channel);
  channel.subscribe.mockReturnValue(channel);

  (mockSupabase.channel as jest.Mock).mockReturnValue(channel);

  const callback = jest.fn();
  const cleanup = subscribeToMessages('c42', callback);

  expect(mockSupabase.channel).toHaveBeenCalledWith('messages:c42');

  expect(channel.on).toHaveBeenCalledWith(
    'postgres_changes',
    expect.objectContaining({
      event: 'INSERT',
      schema: 'public',
      table: 'messages',
      filter: 'conversation_id=eq.c42',
    }),
    expect.any(Function),
  );

  expect(typeof cleanup).toBe('function');

  const handler = channel.on.mock.calls[0][2];

  const event = {
    new: {
      id: 'm1',
      conversation_id: 'c42',
      sender_id: 'u2',
      content: 'hello',
    },
  };

  handler({ new: event.new });

  expect(callback).toHaveBeenCalledWith(event.new);

  cleanup();

  expect(mockSupabase.removeChannel).toHaveBeenCalledWith(channel);
});
});
