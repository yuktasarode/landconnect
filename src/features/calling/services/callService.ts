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
