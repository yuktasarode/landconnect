import type { AppRole } from './authService';

/**
 * Client-side mirror of the database rules (RLS) so screens only offer actions
 * the backend will accept. The database stays the real authority.
 */

/** Sellers and brokers can create and manage listings; buyers cannot. */
export function canSell(role: AppRole | null | undefined): boolean {
  return role === 'seller' || role === 'broker';
}

/** Only the listing's owner can edit, pause, or add photos to it. */
export function canManageListing(userId: string | null | undefined, ownerId: string | null | undefined): boolean {
  return !!userId && !!ownerId && userId === ownerId;
}

/** Anyone signed in except the owner can contact the owner about a listing that is still active. */
export function canContactOwner(
  userId: string | null | undefined,
  property: { owner_id: string; status: string } | null | undefined,
): boolean {
  return !!userId && !!property && property.owner_id !== userId && property.status === 'active';
}

export function roleLabel(role: AppRole | null | undefined): string {
  if (role === 'seller') return 'Seller';
  if (role === 'broker') return 'Broker';
  if (role === 'buyer') return 'Buyer';
  return 'Member';
}
