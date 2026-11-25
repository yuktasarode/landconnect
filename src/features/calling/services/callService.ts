import { supabase } from '../../../lib/supabase';
import type { CallRecord, CallType, CallStatus } from '../types/call';

export async function startCall(conversationId: string, receiverId: string, callType: CallType): Promise<CallRecord> {
  if (!conversationId || !receiverId) throw new Error('Conversation and receiver are required');
  if (callType !== 'audio' && callType !== 'video') throw new Error('Invalid call type');
  const { data, error } = await supabase.rpc('start_call', {
    target_conversation: conversationId,
    target_receiver: receiverId,
    requested_type: callType,
  });
  if (error) throw error;
  if (!data) throw new Error('Call could not be started');
  return data as CallRecord;
}

const transitions: Record<'accept' | 'reject' | 'cancel' | 'end', { status: CallStatus; rpc: string }> = {
  accept: { status: 'accepted', rpc: 'transition_call' },
  reject: { status: 'rejected', rpc: 'transition_call' },
  cancel: { status: 'cancelled', rpc: 'transition_call' },
  end: { status: 'ended', rpc: 'transition_call' },
};
export async function transitionCall(callId: string, action: keyof typeof transitions): Promise<CallRecord> {
  const transition = transitions[action];
  const { data, error } = await supabase.rpc(transition.rpc, { target_call: callId, requested_action: action });
  if (error) throw error;
  if (!data) throw new Error('Call state could not be updated');
  return data as CallRecord;
}
export async function getCall(callId: string): Promise<CallRecord> {
  const { data, error } = await supabase.from('calls').select('*').eq('id', callId).single();
  if (error) throw error;
  return data as CallRecord;
}
export async function requestCallToken(callId: string): Promise<{ serverUrl: string; token: string }> {
  if (!callId) throw new Error('Call ID is required');
  const { data, error } = await supabase.functions.invoke('livekit-token', { body: { call_id: callId } });
  if (error) throw error;
  if (!data?.serverUrl || !data?.token) throw new Error('Call credentials are unavailable');
  return data;
}
export function subscribeToCallUpdates(callId: string, callback: (call: CallRecord) => void) {
  const channel = supabase.channel(`calls:updates:${callId}`)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'calls', filter: `id=eq.${callId}` }, payload => callback(payload.new as CallRecord))
    .subscribe();
  return () => { void supabase.removeChannel(channel); };
}

export function subscribeToIncomingCalls(userId: string, callback: (call: CallRecord) => void) {
  const channel = supabase.channel(`calls:incoming:${userId}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'calls', filter: `receiver_id=eq.${userId}` }, payload => callback(payload.new as CallRecord))
    .subscribe();
  return () => { void supabase.removeChannel(channel); };
}

/** Display name of the other call participant (readable via the chat-participant profile policy). */
export async function getParticipantName(userId: string): Promise<string> {
  if (!userId) return '';
  const { data, error } = await supabase.from('profiles').select('full_name').eq('id', userId).maybeSingle();
  if (error || !data) return '';
  return (data.full_name as string | null) ?? '';
}

/**
 * Called when the app (re)starts. A freshly started app cannot be in a call, so any
 * accepted call or outgoing ringing call for this user is stale (e.g. the app was killed)
 * and is closed so it does not block new calls. Incoming calls that are still ringing
 * and recent are returned so the UI can show them.
 */
export async function reconcileActiveCalls(userId: string, now: number = Date.now(), ringWindowMs = 40_000): Promise<CallRecord[]> {
  if (!userId) return [];
  const { data, error } = await supabase
    .from('calls')
    .select('*')
    .or(`caller_id.eq.${userId},receiver_id.eq.${userId}`)
    .in('status', ['ringing', 'accepted']);
  if (error || !data) return [];
  const incoming: CallRecord[] = [];
  for (const call of data as CallRecord[]) {
    try {
      if (call.status === 'accepted') await transitionCall(call.id, 'end');
      else if (call.caller_id === userId) await transitionCall(call.id, 'cancel');
      else if (now - new Date(call.created_at).getTime() < ringWindowMs) incoming.push(call);
    } catch {
      // Another device/state change won the race; nothing to clean up.
    }
  }
  return incoming;
}
