const mockRpc = jest.fn();
const mockInvoke = jest.fn();
jest.mock('../../../lib/supabase', () => ({
  supabase: { rpc: (...a: unknown[]) => mockRpc(...a), functions: { invoke: (...a: unknown[]) => mockInvoke(...a) } },
}));

import { openMeetingRoom, requestMeetingToken, toInviteCandidates } from '../services/meetingService';

describe('toInviteCandidates', () => {
  it('lists each other participant once, only from conversations that include the host', () => {
    const rows = [
      { id: 'c1', conversation_participants: [{ user_id: 'host' }, { user_id: 'buyer', profile: { full_name: 'Ravi' } }] },
      { id: 'c2', conversation_participants: [{ user_id: 'host' }, { user_id: 'broker', profile: { full_name: 'Asha' } }] },
      { id: 'c3', conversation_participants: [{ user_id: 'host' }, { user_id: 'buyer', profile: { full_name: 'Ravi' } }] },
      { id: 'c4', conversation_participants: [{ user_id: 'x' }, { user_id: 'y' }] },
    ];
    expect(toInviteCandidates(rows, 'host')).toEqual([
      { userId: 'broker', name: 'Asha', conversationId: 'c2' },
      { userId: 'buyer', name: 'Ravi', conversationId: 'c1' },
    ]);
  });
});

describe('openMeetingRoom', () => {
  beforeEach(() => { mockRpc.mockReset(); mockInvoke.mockReset(); });

  it('requires at least one invitee and de-duplicates', async () => {
    await expect(openMeetingRoom('p1', [])).rejects.toThrow('Choose at least one person');
    mockRpc.mockResolvedValue({ data: { id: 'm1' }, error: null });
    await openMeetingRoom('p1', ['a', 'a', 'b']);
    expect(mockRpc).toHaveBeenCalledWith('open_meeting_room', { target_property: 'p1', invitee_ids: ['a', 'b'] });
  });

  it('surfaces server refusals (e.g. inviting someone who never messaged the host)', async () => {
    mockRpc.mockResolvedValue({ data: null, error: new Error('You can only invite people who have messaged you about this property') });
    await expect(openMeetingRoom('p1', ['stranger'])).rejects.toThrow('only invite people who have messaged you');
  });
});

describe('requestMeetingToken', () => {
  it('asks the token function for a meeting token', async () => {
    mockInvoke.mockResolvedValue({ data: { serverUrl: 'wss://lk', token: 't' }, error: null });
    await expect(requestMeetingToken('m1')).resolves.toEqual({ serverUrl: 'wss://lk', token: 't' });
    expect(mockInvoke).toHaveBeenCalledWith('livekit-token', { body: { meeting_id: 'm1' } });
  });
  it('fails clearly when credentials are missing', async () => {
    mockInvoke.mockResolvedValue({ data: {}, error: null });
    await expect(requestMeetingToken('m1')).rejects.toThrow('Meeting credentials are unavailable');
  });
});
