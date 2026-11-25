import { canContactOwner, canManageListing, canSell, roleLabel } from '../permissions';

describe('role permissions', () => {
  it('only sellers and brokers can sell', () => {
    expect(canSell('seller')).toBe(true);
    expect(canSell('broker')).toBe(true);
    expect(canSell('buyer')).toBe(false);
    expect(canSell(null)).toBe(false);
    expect(canSell(undefined)).toBe(false);
  });

  it('only the owner can manage a listing', () => {
    expect(canManageListing('seller-1', 'seller-1')).toBe(true);
    expect(canManageListing('seller-2', 'seller-1')).toBe(false);
    expect(canManageListing(undefined, 'seller-1')).toBe(false);
    expect(canManageListing('seller-1', null)).toBe(false);
  });

  it('non-owners can contact the owner only while the listing is active', () => {
    const active = { owner_id: 'seller-1', status: 'active' };
    expect(canContactOwner('buyer-1', active)).toBe(true);
    expect(canContactOwner('broker-1', active)).toBe(true);
    expect(canContactOwner('seller-1', active)).toBe(false);
    expect(canContactOwner('buyer-1', { ...active, status: 'sold' })).toBe(false);
    expect(canContactOwner('buyer-1', { ...active, status: 'inactive' })).toBe(false);
    expect(canContactOwner(undefined, active)).toBe(false);
  });

  it('labels roles for display', () => {
    expect(roleLabel('buyer')).toBe('Buyer');
    expect(roleLabel('seller')).toBe('Seller');
    expect(roleLabel('broker')).toBe('Broker');
    expect(roleLabel(null)).toBe('Member');
  });
});
