import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Conversation } from '../types/messaging';
export default function ConversationItem({ conversation, currentUserId, onPress }: { conversation: Conversation; currentUserId: string; onPress: () => void }) {
  const other = conversation.conversation_participants.find((p) => p.user_id !== currentUserId)?.profile;
  const title = conversation.property?.title ?? other?.full_name ?? 'Conversation';
  const preview = conversation.latest_message?.content ?? 'Start the conversation';
  const time = conversation.latest_message?.created_at ?? conversation.created_at;
  return <Pressable onPress={onPress} style={styles.item}>
    <View style={styles.avatar}><Text style={styles.avatarText}>{(other?.full_name?.[0] ?? 'U').toUpperCase()}</Text></View>
    <View style={styles.body}><Text style={styles.title} numberOfLines={1}>{title}</Text>{conversation.property && <Text style={styles.subtitle} numberOfLines={1}>{other?.full_name ?? 'Property contact'}</Text>}<Text style={styles.preview} numberOfLines={1}>{conversation.latest_message?.sender_id === currentUserId ? 'You: ' : ''}{preview}</Text></View>
    <Text style={styles.time}>{new Date(time).toLocaleDateString()}</Text>
  </Pressable>;
}
const styles = StyleSheet.create({ item: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#edf0ef', backgroundColor: '#fff', gap: 12 }, avatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: '#e6f1eb', alignItems: 'center', justifyContent: 'center' }, avatarText: { color: '#205744', fontWeight: '800', fontSize: 18 }, body: { flex: 1, gap: 3 }, title: { fontWeight: '800', color: '#25342d' }, subtitle: { fontSize: 12, color: '#61736a' }, preview: { fontSize: 13, color: '#69747c' }, time: { fontSize: 11, color: '#87928c' } });
