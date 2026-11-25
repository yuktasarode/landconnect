jest.mock('../../../lib/supabase', () => ({ supabase: { rpc: jest.fn(), from: jest.fn() } }));
import { supabase } from '../../../lib/supabase';
import { getParticipantName, reconcileActiveCalls } from '../services/callService';

const ME = 'me';
const NOW = Date.parse('2026-11-25T12:00:00Z');

function mockCallsQuery(result: { data: unknown; error: unknown }) {
  const query: any = {};
  query.select = jest.fn(() => query);
  query.or = jest.fn(() => query);
  query.in = jest.fn(() => Promise.resolve(result));
  (supabase.from as jest.Mock).mockReturnValue(query);
  return query;
}

function call(overrides: Record<string, unknown>) {
  return { id: 'c', caller_id: ME, receiver_id: 'other', call_type: 'audio', status: 'ringing', created_at: new Date(NOW).toISOString(), ...overrides };
}

describe('reconcileActiveCalls', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (supabase.rpc as jest.Mock).mockResolvedValue({ data: { id: 'x', status: 'ended' }, error: null });
  });

  it('queries only this user\'s active calls', async () => {
    const query = mockCallsQuery({ data: [], error: null });
    await reconcileActiveCalls(ME, NOW);
    expect(supabase.from).toHaveBeenCalledWith('calls');
    expect(query.or).toHaveBeenCalledWith('caller_id.eq.me,receiver_id.eq.me');
    expect(query.in).toHaveBeenCalledWith('status', ['ringing', 'accepted']);
  });

  it('ends stale accepted calls and cancels my outgoing ringing calls', async () => {
    mockCallsQuery({ data: [call({ id: 'a1', status: 'accepted' }), call({ id: 'r1', status: 'ringing' })], error: null });
    await expect(reconcileActiveCalls(ME, NOW)).resolves.toEqual([]);
    expect(supabase.rpc).toHaveBeenCalledWith('transition_call', { target_call: 'a1', requested_action: 'end' });
    expect(supabase.rpc).toHaveBeenCalledWith('transition_call', { target_call: 'r1', requested_action: 'cancel' });
  });

  it('returns recent incoming ringing calls without touching them', async () => {
    const recent = call({ id: 'in1', caller_id: 'other', receiver_id: ME, created_at: new Date(NOW - 5_000).toISOString() });
    const old = call({ id: 'in2', caller_id: 'other', receiver_id: ME, created_at: new Date(NOW - 120_000).toISOString() });
    mockCallsQuery({ data: [recent, old], error: null });
    await expect(reconcileActiveCalls(ME, NOW)).resolves.toEqual([recent]);
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it('keeps going when one transition loses a race', async () => {
    mockCallsQuery({ data: [call({ id: 'a1', status: 'accepted' }), call({ id: 'a2', status: 'accepted' })], error: null });
    (supabase.rpc as jest.Mock)
      .mockResolvedValueOnce({ data: null, error: new Error('Call is already terminal') })
      .mockResolvedValueOnce({ data: { id: 'a2', status: 'ended' }, error: null });
    await expect(reconcileActiveCalls(ME, NOW)).resolves.toEqual([]);
    expect(supabase.rpc).toHaveBeenCalledTimes(2);
  });

  it('returns nothing on query error or missing user', async () => {
    mockCallsQuery({ data: null, error: new Error('network') });
    await expect(reconcileActiveCalls(ME, NOW)).resolves.toEqual([]);
    await expect(reconcileActiveCalls('', NOW)).resolves.toEqual([]);
  });
});

describe('getParticipantName', () => {
  beforeEach(() => jest.clearAllMocks());

  function mockProfileQuery(result: { data: unknown; error: unknown }) {
    const query: any = {};
    query.select = jest.fn(() => query);
    query.eq = jest.fn(() => query);
    query.maybeSingle = jest.fn(() => Promise.resolve(result));
    (supabase.from as jest.Mock).mockReturnValue(query);
    return query;
  }

  it('returns the participant full name', async () => {
    const q = mockProfileQuery({ data: { full_name: 'Asha Patel' }, error: null });
    await expect(getParticipantName('u2')).resolves.toBe('Asha Patel');
    expect(supabase.from).toHaveBeenCalledWith('profiles');
    expect(q.select).toHaveBeenCalledWith('full_name');
    expect(q.eq).toHaveBeenCalledWith('id', 'u2');
  });

  it('falls back to an empty string when hidden by RLS or on error', async () => {
    mockProfileQuery({ data: null, error: null });
    await expect(getParticipantName('u2')).resolves.toBe('');
    mockProfileQuery({ data: null, error: new Error('denied') });
    await expect(getParticipantName('u2')).resolves.toBe('');
    await expect(getParticipantName('')).resolves.toBe('');
  });
});
