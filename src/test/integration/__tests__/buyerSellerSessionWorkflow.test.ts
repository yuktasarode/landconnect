import { createIndependentSessions } from '../../helpers/independentSessions';
import { createRealtimeHarness } from '../../helpers/realtimeHarness';

type MessageEvent = { id: string; from: string; to: string; body: string };

describe('independent Buyer/Seller test sessions (workflow harness)', () => {
  it('keeps sessions separate, supports restore/logout, and delivers events to the target inbox only', () => {
    const sessions = createIndependentSessions();
    expect(sessions.buyer.session?.userId).not.toBe(sessions.seller.session?.userId);
    const event = { kind: 'listing-published', listingId: 'property-test-001' };
    sessions.deliver(sessions.buyer, event);
    expect(sessions.buyer.inbox).toContain(event);
    expect(sessions.seller.inbox).toHaveLength(0);
    sessions.logout(sessions.buyer);
    expect(sessions.buyer.session).toBeNull();
    sessions.restore(sessions.buyer);
    expect(sessions.buyer.session?.userId).toBe(sessions.buyer.id);
    expect(sessions.seller.session?.userId).toBe(sessions.seller.id);
  });
  it('routes realtime messages between isolated participant callbacks and removes listeners', () => {
    const realtime = createRealtimeHarness<MessageEvent>();
    const buyerEvents: MessageEvent[] = [];
    const sellerEvents: MessageEvent[] = [];
    const unsubBuyer = realtime.subscribe((event) => { if (event.to === 'buyer-test-001') buyerEvents.push(event); });
    const unsubSeller = realtime.subscribe((event) => { if (event.to === 'seller-test-001') sellerEvents.push(event); });
    realtime.emit({ id: 'm1', from: 'buyer-test-001', to: 'seller-test-001', body: 'Hello' });
    realtime.emit({ id: 'm2', from: 'seller-test-001', to: 'buyer-test-001', body: 'Hi' });
    expect(sellerEvents.map((m) => m.id)).toEqual(['m1']);
    expect(buyerEvents.map((m) => m.id)).toEqual(['m2']);
    unsubBuyer(); unsubSeller();
    expect(realtime.listenerCount()).toBe(0);
  });
  it('does not deliver while disconnected and resumes after reconnect', () => {
    const realtime = createRealtimeHarness<string>(); const received: string[] = [];
    realtime.subscribe((value) => received.push(value));
    realtime.disconnect(); realtime.emit('offline');
    realtime.reconnect(); realtime.emit('online');
    expect(received).toEqual(['online']);
  });
});
