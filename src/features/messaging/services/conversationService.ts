import { supabase } from '../../../lib/supabase';
import type { Conversation } from '../types/messaging';

export async function startConversation(otherUserId: string, propertyId: string | null = null): Promise<string> {
  if (!otherUserId) throw new Error('A conversation participant is required');
  const { data, error } = await supabase.rpc('start_conversation', { other_user_id: otherUserId, property_id: propertyId });
  if (error) throw error;
  if (!data) throw new Error('Conversation could not be created');
  return data as string;
}
export async function getConversations(): Promise<Conversation[]> {
  const { data, error } = await supabase.from('conversations')
    .select('id, property_id, created_by, created_at, last_message_at, property:properties(id,title), conversation_participants(user_id,joined_at,profile:profiles(id,full_name))')
    .order('last_message_at', { ascending: false, nullsFirst: false }).order('created_at', { ascending: false });
  if (error) throw error;
  // Supabase infers to-one joins as arrays without generated DB types; the API returns objects.
  const conversations = (data ?? []) as unknown as Conversation[];
  if (!conversations.length) return conversations;
  const latestRows = await Promise.all(conversations.map(async (conversation) => {
    const { data: latest, error: latestError } = await supabase.from('messages').select('*').eq('conversation_id', conversation.id).order('created_at', { ascending: false }).limit(1);
    if (latestError) throw latestError;
    return [conversation.id, latest?.[0] ?? null] as const;
  }));
  const latestByConversation = new Map(latestRows);
  return conversations.map((conversation) => ({ ...conversation, latest_message: latestByConversation.get(conversation.id) ?? null }));
}
export async function getConversation(conversationId: string): Promise<Conversation> {
  const { data, error } = await supabase.from('conversations')
    .select('id, property_id, created_by, created_at, last_message_at, property:properties(id,title), conversation_participants(user_id,joined_at,profile:profiles(id,full_name))')
    .eq('id', conversationId).single();
  if (error) throw error;
  return data as unknown as Conversation;
}
