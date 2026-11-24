import { supabase } from '../../../lib/supabase';
import type { Message } from '../types/messaging';
import { validateMessageContent } from '../types/messaging';
const PAGE_SIZE = 40;
export async function sendMessage(conversationId: string, senderId: string, content: string): Promise<Message> {
  const validation = validateMessageContent(content);
  if (validation) throw new Error(validation);
  const { data, error } = await supabase.from('messages').insert({ conversation_id: conversationId, sender_id: senderId, content: content.trim() }).select().single();
  if (error) throw error;
  return data as Message;
}
export async function getMessages(conversationId: string, before?: string): Promise<{ messages: Message[]; hasMore: boolean }> {
  let query = supabase.from('messages').select('*').eq('conversation_id', conversationId).order('created_at', { ascending: false }).limit(PAGE_SIZE + 1);
  if (before) query = query.lt('created_at', before);
  const { data, error } = await query;
  if (error) throw error;
  const rows = (data ?? []) as Message[];
  const hasMore = rows.length > PAGE_SIZE;
  return { messages: rows.slice(0, PAGE_SIZE).reverse(), hasMore };
}
export function subscribeToMessages(conversationId: string, onMessage: (message: Message) => void) {
  const channel = supabase.channel(`messages:${conversationId}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversationId}` }, (payload) => onMessage(payload.new as Message))
    .subscribe();
  return () => { void supabase.removeChannel(channel); };
}
