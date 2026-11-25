/**
 * In-memory stand-in for Supabase messaging + calling, shared by several simulated
 * phones in one test. It mirrors the rules of the real database functions:
 *   - messages: only conversation participants may send, as themselves; content 1–5000 chars
 *   - start_call: both users must be in the conversation; nobody can be in two calls at once
 *   - transition_call: accept/reject = receiver while ringing, cancel = caller while ringing,
 *     end = either side once accepted, nothing after a terminal state
 * and it delivers "realtime" events to every subscriber, like Supabase Realtime does
 * (including the sender's own subscription).
 * Errors are thrown as plain { message, code } objects, exactly like PostgrestError.
 * Row-level-security itself is tested against real Postgres in supabase/tests/.
 */
import type { CallRecord, CallType } from '../../features/calling/types/call';
import type { Conversation, Message } from '../../features/messaging/types/messaging';

type User = { id: string; name: string };
type ConversationRow = { id: string; property: { id: string; title: string } | null; participants: string[]; created_at: string; last_message_at: string | null };
type Listener<T> = (value: T) => void;
type CallAction = 'accept' | 'reject' | 'cancel' | 'end';

const clone = <T,>(value: T): T => (value === undefined ? value : JSON.parse(JSON.stringify(value)));
const dbError = (message: string, code = 'P0001') => ({ message, code, details: null, hint: null });

export function createFakeChatBackend() {
  let clock = Date.parse('2026-11-25T10:00:00Z');
  let seq = 0;
  const now = () => new Date((clock += 1000)).toISOString();
  const nextId = (prefix: string) => `${prefix}-${++seq}`;

  const users = new Map<string, User>();
  const conversations = new Map<string, ConversationRow>();
  const messages: Message[] = [];
  const calls = new Map<string, CallRecord>();
  const messageListeners = new Map<string, Set<Listener<Message>>>();
  const callListeners = new Map<string, Set<Listener<CallRecord>>>();
  const incomingListeners = new Map<string, Set<Listener<CallRecord>>>();
  let failNextSend: string | null = null;

  const listen = <T,>(map: Map<string, Set<Listener<T>>>, key: string, cb: Listener<T>) => {
    if (!map.has(key)) map.set(key, new Set());
    map.get(key)!.add(cb);
    return () => { map.get(key)?.delete(cb); };
  };
  const emit = <T,>(map: Map<string, Set<Listener<T>>>, key: string, value: T) => {
    [...(map.get(key) ?? [])].forEach((cb) => cb(clone(value)));
  };
  const isActive = (c: CallRecord) => c.status === 'ringing' || c.status === 'accepted';
  const inCall = (userId: string) => [...calls.values()].some((c) => isActive(c) && (c.caller_id === userId || c.receiver_id === userId));

  function updateCall(call: CallRecord, patch: Partial<CallRecord>) {
    Object.assign(call, patch);
    emit(callListeners, call.id, call);
    return clone(call);
  }

  return {
    // ── world setup ──────────────────────────────────────────────────────────
    addUser(id: string, name: string) { users.set(id, { id, name }); },
    addConversation(id: string, participants: [string, string], property: { id: string; title: string } | null = null) {
      conversations.set(id, { id, property, participants, created_at: now(), last_message_at: null });
    },
    /** Makes the next send fail like a dropped connection would. */
    failNextSend(message: string) { failNextSend = message; },

    // ── inspection for assertions ────────────────────────────────────────────
    history: (conversationId: string) => messages.filter((m) => m.conversation_id === conversationId).map((m) => m.content),
    call: (id: string) => clone(calls.get(id)),
    calls: () => [...calls.values()].map((c) => clone(c)),
    lastCall: () => clone([...calls.values()].at(-1)),
    messageSubscriberCount: (conversationId: string) => messageListeners.get(conversationId)?.size ?? 0,
    callSubscriberCount: (callId: string) => callListeners.get(callId)?.size ?? 0,
    /** Re-delivers an existing message, like Realtime does after a reconnect. */
    redeliver(conversationId: string, content: string) {
      const message = messages.find((m) => m.conversation_id === conversationId && m.content === content)!;
      emit(messageListeners, conversationId, message);
    },
    /** Inserts a message as if it was sent from another device. */
    receiveFrom(senderId: string, conversationId: string, content: string) {
      return this.sendMessage(conversationId, senderId, content);
    },

    // ── conversationService ──────────────────────────────────────────────────
    async getConversation(conversationId: string): Promise<Conversation> {
      const row = conversations.get(conversationId);
      if (!row) throw dbError('JSON object requested, multiple (or no) rows returned', 'PGRST116');
      return {
        id: row.id, property_id: row.property?.id ?? null, created_by: row.participants[0], created_at: row.created_at,
        last_message_at: row.last_message_at, property: row.property,
        conversation_participants: row.participants.map((id) => ({ user_id: id, joined_at: row.created_at, profile: { id, full_name: users.get(id)?.name ?? null } })),
      };
    },

    // ── messageService ───────────────────────────────────────────────────────
    async sendMessage(conversationId: string, senderId: string, content: string): Promise<Message> {
      if (failNextSend) { const m = failNextSend; failNextSend = null; throw dbError(m, 'NETWORK'); }
      const row = conversations.get(conversationId);
      if (!row || !row.participants.includes(senderId)) throw dbError('new row violates row-level security policy for table "messages"', '42501');
      const trimmed = content.trim();
      if (!trimmed) throw new Error('Message cannot be empty');
      if (trimmed.length > 5000) throw new Error('Message must be 5000 characters or fewer');
      const message: Message = { id: nextId('msg'), conversation_id: conversationId, sender_id: senderId, content: trimmed, created_at: now() };
      messages.push(message);
      row.last_message_at = message.created_at;
      emit(messageListeners, conversationId, message);
      return clone(message);
    },
    async getMessages(conversationId: string) {
      return { messages: messages.filter((m) => m.conversation_id === conversationId).map((m) => clone(m)), hasMore: false };
    },
    subscribeToMessages(conversationId: string, cb: Listener<Message>) { return listen(messageListeners, conversationId, cb); },

    // ── callService ──────────────────────────────────────────────────────────
    /** The real RPC takes the caller from the JWT; in a 2-person chat that is the other participant. */
    async startCall(conversationId: string, receiverId: string, callType: CallType): Promise<CallRecord> {
      const row = conversations.get(conversationId);
      const callerId = row?.participants.find((id) => id !== receiverId);
      if (!row || !callerId || !row.participants.includes(receiverId)) throw dbError('Both users must be conversation participants');
      if (inCall(callerId) || inCall(receiverId)) throw dbError('A participant already has an active call');
      const call: CallRecord = {
        id: nextId('call'), conversation_id: conversationId, caller_id: callerId, receiver_id: receiverId, call_type: callType,
        status: 'ringing', room_name: `lc-${seq}`, created_at: now(), accepted_at: null, ended_at: null,
      };
      calls.set(call.id, call);
      emit(incomingListeners, receiverId, call);
      return clone(call);
    },
    async transitionCall(callId: string, action: CallAction): Promise<CallRecord> {
      const call = calls.get(callId);
      if (!call) throw dbError('Call not found');
      if (!isActive(call)) throw dbError('Call is already terminal');
      if ((action === 'accept' || action === 'reject' || action === 'cancel') && call.status !== 'ringing') throw dbError(`${action} not allowed`);
      if (action === 'end' && call.status !== 'accepted') throw dbError('End only allowed after acceptance');
      const at = now();
      if (action === 'accept') return updateCall(call, { status: 'accepted', accepted_at: at });
      if (action === 'reject') return updateCall(call, { status: 'rejected', ended_at: at });
      if (action === 'cancel') return updateCall(call, { status: 'cancelled', ended_at: at });
      return updateCall(call, { status: 'ended', ended_at: at });
    },
    async getCall(callId: string): Promise<CallRecord> {
      const call = calls.get(callId);
      if (!call) throw dbError('JSON object requested, multiple (or no) rows returned', 'PGRST116');
      return clone(call);
    },
    async requestCallToken(callId: string) {
      const call = calls.get(callId);
      if (!call || call.status !== 'accepted') throw dbError('Call is not active');
      return { serverUrl: 'wss://sim.livekit', token: `token-${callId}` };
    },
    subscribeToCallUpdates(callId: string, cb: Listener<CallRecord>) { return listen(callListeners, callId, cb); },
    subscribeToIncomingCalls(userId: string, cb: Listener<CallRecord>) { return listen(incomingListeners, userId, cb); },
    async getParticipantName(userId: string) { return users.get(userId)?.name ?? ''; },
    async reconcileActiveCalls() { return [] as CallRecord[]; },
  };
}

export type FakeChatBackend = ReturnType<typeof createFakeChatBackend>;
