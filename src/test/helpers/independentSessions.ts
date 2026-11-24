/**
 * Deterministic independent-session harness. Each participant owns its own state and
 * event inbox; no mutable singleton is shared between simulated auth sessions.
 * This is a test double, not a Supabase-authenticated integration environment.
 */
export type TestParticipant = { id: string; role: 'buyer' | 'seller'; session: { accessToken: string; userId: string } | null; inbox: unknown[] };
export function createIndependentSessions() {
  const buyer: TestParticipant = { id: 'buyer-test-001', role: 'buyer', session: { accessToken: 'buyer-test-token', userId: 'buyer-test-001' }, inbox: [] };
  const seller: TestParticipant = { id: 'seller-test-001', role: 'seller', session: { accessToken: 'seller-test-token', userId: 'seller-test-001' }, inbox: [] };
  return {
    buyer, seller,
    deliver(target: TestParticipant, event: unknown) { target.inbox.push(event); },
    logout(target: TestParticipant) { target.session = null; },
    restore(target: TestParticipant) { target.session = { accessToken: `${target.id}-restored-token`, userId: target.id }; },
  };
}
