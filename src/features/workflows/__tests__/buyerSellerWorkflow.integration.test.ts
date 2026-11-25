/**
 * Service-integration workflow tests for LandConnect.
 * These call the real feature services with an in-memory Supabase-compatible adapter.
 * They validate service composition and persistence/realtime behavior, not live RLS,
 * network transport, native navigation, or real RTC media.
 */
const state: any = { properties: [], messages: [], calls: [], conversations: [], channels: [], nextId: 1, failNext: null };
const mockSupabase: any = {
  from: jest.fn(),
  rpc: jest.fn(async (name: string, args: any) => {
    if (state.failNext) { const error = state.failNext; state.failNext = null; return { data: null, error }; }
    if (name === 'start_conversation') {
      const id = `conversation-${state.nextId++}`;
      const row = { id, property_id: args.property_id, created_by: 'buyer-1', created_at: new Date(1).toISOString(), last_message_at: null, conversation_participants: [{ user_id: 'buyer-1' }, { user_id: args.other_user_id }] };
      state.conversations.push(row); return { data: id, error: null };
    }
    if (name === 'start_call') {
      const call = { id: `call-${state.nextId++}`, conversation_id: args.target_conversation, caller_id: 'buyer-1', receiver_id: args.target_receiver, call_type: args.requested_type, status: 'ringing', room_name: 'room-test', created_at: new Date(2).toISOString(), accepted_at: null, ended_at: null };
      state.calls.push(call); return { data: call, error: null };
    }
    if (name === 'transition_call') {
      const call = state.calls.find((c: any) => c.id === args.target_call);
      if (!call) return { data: null, error: new Error('Call not found') };
      const statuses: any = { accept: 'accepted', reject: 'rejected', cancel: 'cancelled', end: 'ended' };
      call.status = statuses[args.requested_action]; if (args.requested_action === 'accept') call.accepted_at = new Date(3).toISOString(); if (['end','reject','cancel'].includes(args.requested_action)) call.ended_at = new Date(4).toISOString();
      return { data: { ...call }, error: null };
    }
    return { data: null, error: new Error(`Unexpected RPC ${name}`) };
  }),
  channel: jest.fn((name: string) => {
    const channel: any = { name, handlers: [], on(_type: string, filter: any, callback: Function) { this.handlers.push({ filter, callback }); return this; }, subscribe() { state.channels.push(this); return this; } };
    return channel;
  }),
  removeChannel: jest.fn(async (channel: any) => { state.channels = state.channels.filter((c: any) => c !== channel); return 'ok'; }),
  storage: { from: jest.fn(() => ({ upload: jest.fn(async () => ({ error: null })), getPublicUrl: jest.fn(() => ({ data: { publicUrl: 'https://test.invalid/image.jpg' } })), remove: jest.fn(async () => ({ error: null })) })) },
  functions: { invoke: jest.fn(async () => ({ data: { serverUrl: 'wss://test.invalid', token: 'test-token' }, error: null })) },
};

class Query {
  table: string; operation = 'select'; payload: any; filters: Array<[string, any]> = []; queryText?: string; limitCount?: number; orderColumn?: string; orderAscending = true;
  constructor(table: string) { this.table = table; }
  select(_columns?: string) { return this; }
  insert(payload: any) { this.operation = 'insert'; this.payload = payload; return this; }
  update(payload: any) { this.operation = 'update'; this.payload = payload; return this; }
  delete() { this.operation = 'delete'; return this; }
  eq(column: string, value: any) { this.filters.push([column, value]); return this; }
  lt(column: string, value: any) { this.filters.push([`${column}__lt`, value]); return this; }
  or(query: string) { this.queryText = query; return this; }
  order(column: string, options?: any) { this.orderColumn = column; this.orderAscending = options?.ascending ?? true; return this; }
  limit(count: number) { this.limitCount = count; return this; }
  async single() { const result = this.execute(); return { data: result.data?.[0] ?? null, error: result.error }; }
  execute() {
    if (state.failNext) { const error = state.failNext; state.failNext = null; return { data: null, error }; }
    const rows = state[this.table] ?? [];
    if (this.operation === 'insert') {
      const incoming = Array.isArray(this.payload) ? this.payload : [this.payload];
      const inserted = incoming.map((row: any) => ({ id: `${this.table}-${state.nextId++}`, created_at: new Date(state.nextId).toISOString(), status: this.table === 'properties' ? 'active' : undefined, ...row }));
      rows.push(...inserted); return { data: inserted, error: null };
    }
    if (this.operation === 'update') {
      const matched = rows.filter((row: any) => this.filters.every(([key, value]) => row[key] === value));
      matched.forEach((row: any) => Object.assign(row, this.payload)); return { data: matched, error: null };
    }
    if (this.operation === 'delete') { const before = rows.length; const kept = rows.filter((row: any) => !this.filters.every(([key, value]) => row[key] === value)); state[this.table] = kept; return { data: rows.slice(0, before - kept.length), error: null }; }
    let filtered = rows.filter((row: any) => this.filters.every(([key, value]) => key.endsWith('__lt') ? row[key.replace('__lt', '')] < value : row[key] === value));
    if (this.orderColumn) {
      filtered = [...filtered].sort((a: any, b: any) => {
        const left = a[this.orderColumn!]; const right = b[this.orderColumn!];
        const comparison = left < right ? -1 : left > right ? 1 : 0;
        return this.orderAscending ? comparison : -comparison;
      });
    }
    if (this.limitCount) filtered = filtered.slice(0, this.limitCount); return { data: filtered, error: null };
  }
  then(resolve: Function, reject?: Function) { return Promise.resolve(this.execute()).then(resolve as any, reject as any); }
}

jest.mock('../../../lib/supabase', () => ({ supabase: mockSupabase }));
// Require services only after the in-memory mock has been declared. Jest hoists
// jest.mock calls, but static imports can evaluate before the mock object is ready.
const { createProperty, updateProperty, listProperties, getProperty } = require('../../marketplace/services/propertyService');
const { startConversation } = require('../../messaging/services/conversationService');
const { sendMessage, getMessages, subscribeToMessages } = require('../../messaging/services/messageService');
const { startCall, transitionCall, requestCallToken } = require('../../calling/services/callService');
const { supabase } = require('../../../lib/supabase');


const draft: any = { title: 'Seller plot', description: 'Workflow listing', price: 120000, area: 900, area_unit: 'sqft', location: 'Test City', latitude: 10, longitude: 20, property_type: 'land' };
const reset = () => { state.properties = []; state.messages = []; state.calls = []; state.conversations = []; state.channels = []; state.nextId = 1; state.failNext = null; jest.clearAllMocks(); mockSupabase.from.mockImplementation((table: string) => new Query(table)); };

describe('Buyer/Seller service workflow integration', () => {
  beforeEach(reset);
  it('Seller creates a listing that Buyer can discover and open', async () => {
    const created = await createProperty(draft, 'seller-1');
    expect(created.owner_id).toBe('seller-1');
    const buyerResults = await listProperties();
    expect(buyerResults).toHaveLength(1);
    expect(buyerResults[0].id).toBe(created.id);
    expect((await getProperty(created.id)).title).toBe(draft.title);
  });
  it('Seller edits a listing and updated coordinates persist through service retrieval', async () => {
    const created = await createProperty(draft, 'seller-1');
    const updated = await updateProperty(created.id, { ...draft, title: 'Updated plot', latitude: 18.52, longitude: 73.86 });
    expect(updated.title).toBe('Updated plot');
    expect(updated.latitude).toBe(18.52);
    expect(updated.longitude).toBe(73.86);
    const buyerView = await getProperty(created.id);
    expect(buyerView.title).toBe('Updated plot');
    expect(buyerView.latitude).toBe(18.52);
  });
  it('Buyer starts a property-linked conversation, messages Seller, and Seller reply persists', async () => {
    const property = await createProperty(draft, 'seller-1');
    const conversationId = await startConversation('seller-1', property.id);
    const buyerMessage = await sendMessage(conversationId, 'buyer-1', 'Is this property available?');
    const sellerReply = await sendMessage(conversationId, 'seller-1', 'Yes, it is available.');
    expect(buyerMessage.conversation_id).toBe(conversationId);
    expect(sellerReply.sender_id).toBe('seller-1');
    const history = await getMessages(conversationId);
    expect(history.messages.map((m: { content: string }) => m.content)).toEqual(['Is this property available?', 'Yes, it is available.']);
    expect(history.hasMore).toBe(false);
  });
  it('delivers inserted message events to a subscribed conversation and removes subscription on cleanup', async () => {
    const conversationId = await startConversation('seller-1', 'property-1');
    const received: any[] = [];
    const cleanup = subscribeToMessages(conversationId, (message: unknown) => received.push(message));
    const sent = await sendMessage(conversationId, 'buyer-1', 'Realtime hello');
    const channel = state.channels[0];
    channel.handlers[0].callback({ new: sent });
    expect(received).toEqual([sent]);
    cleanup();
    expect(state.channels).toHaveLength(0);
    expect(mockSupabase.removeChannel).toHaveBeenCalledWith(channel);
  });
  it('starts an audio call, accepts it, ends it, and verifies state transitions', async () => {
    const conversationId = await startConversation('seller-1', 'property-1');
    const call = await startCall(conversationId, 'seller-1', 'audio');
    expect(call.status).toBe('ringing');
    const accepted = await transitionCall(call.id, 'accept');
    expect(accepted.status).toBe('accepted');
    const ended = await transitionCall(call.id, 'end');
    expect(ended.status).toBe('ended');
    expect(ended.ended_at).toBeTruthy();
  });
  it('starts video call and requests token credentials', async () => {
    const call = await startCall('conversation-x', 'seller-1', 'video');
    expect(call.call_type).toBe('video');
    await expect(requestCallToken(call.id)).resolves.toEqual({ serverUrl: 'wss://test.invalid', token: 'test-token' });
  });
  it('propagates injected RPC failures and rejects empty message', async () => {
    state.failNext = new Error('backend unavailable');
    await expect(startConversation('seller-1')).rejects.toThrow('backend unavailable');
    await expect(sendMessage('conversation-1', 'buyer-1', '  ')).rejects.toThrow('Message cannot be empty');
  });
  it('supports reject and cancel terminal call transitions', async () => {
    const rejectedCall = await startCall('conversation-x', 'seller-1', 'audio');
    expect((await transitionCall(rejectedCall.id, 'reject')).status).toBe('rejected');
    const cancelledCall = await startCall('conversation-y', 'seller-1', 'video');
    expect((await transitionCall(cancelledCall.id, 'cancel')).status).toBe('cancelled');
  });
  it('handles token endpoint errors and missing credentials', async () => {
    (supabase.functions.invoke as jest.Mock).mockResolvedValueOnce({ data: null, error: new Error('token service unavailable') });
    await expect(requestCallToken('call-x')).rejects.toThrow('token service unavailable');
    (supabase.functions.invoke as jest.Mock).mockResolvedValueOnce({ data: { serverUrl: 'wss://test.invalid' }, error: null });
    await expect(requestCallToken('call-y')).rejects.toThrow('Call credentials are unavailable');
  });
  it('propagates property database errors without creating a listing', async () => {
    state.failNext = new Error('listing write denied');
    await expect(createProperty(draft, 'seller-1')).rejects.toThrow('listing write denied');
    expect(state.properties).toHaveLength(0);
  });
  it('simulates independent buyer and seller callbacks without duplicate delivery', async () => {
    const conversationId = await startConversation('seller-1', 'property-1');
    const buyerEvents: any[] = []; const sellerEvents: any[] = [];
    const unsubBuyer = subscribeToMessages(conversationId, (m: unknown) => buyerEvents.push(m));
    const unsubSeller = subscribeToMessages(conversationId, (m: unknown) => sellerEvents.push(m));
    const message = await sendMessage(conversationId, 'buyer-1', 'Independent session event');
    for (const channel of [...state.channels]) channel.handlers[0].callback({ new: message });
    expect(buyerEvents).toHaveLength(1); expect(sellerEvents).toHaveLength(1);
    unsubBuyer(); unsubSeller();
    expect(state.channels).toHaveLength(0);
  });
});
