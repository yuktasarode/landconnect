export type ConversationParticipant = { user_id: string; joined_at: string; profile?: { id: string; full_name: string | null } | null };
export type Conversation = {
  id: string;
  property_id: string | null;
  created_by: string;
  created_at: string;
  last_message_at: string | null;
  conversation_participants: ConversationParticipant[];
  property?: { id: string; title: string } | null;
  latest_message?: Message | null;
};
export type Message = { id: string; conversation_id: string; sender_id: string; content: string; created_at: string };
export function validateMessageContent(content: string): string | null {
  const trimmed = content.trim();
  if (!trimmed) return 'Message cannot be empty';
  if (trimmed.length > 5000) return 'Message must be 5000 characters or fewer';
  return null;
}
