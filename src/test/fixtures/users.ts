import type { User } from '@supabase/supabase-js';

export const buyer = { id: 'buyer-test-001', email: 'buyer@example.test', role: 'buyer' as const };
export const seller = { id: 'seller-test-001', email: 'seller@example.test', role: 'seller' as const };

/** Minimal deterministic Supabase user shape for service/controller tests. */
export function authUser(id: string, email: string): User {
  return { id, email, app_metadata: {}, user_metadata: {}, aud: 'authenticated', created_at: '2026-01-01T00:00:00Z' } as User;
}
