import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useAuth } from '../../../src/features/auth/AuthProvider';
import { getConversation } from '../../../src/features/messaging/services/conversationService';
import { getMessages, sendMessage, subscribeToMessages } from '../../../src/features/messaging/services/messageService';
import type { Conversation, Message } from '../../../src/features/messaging/types/messaging';
import MessageBubble from '../../../src/features/messaging/components/MessageBubble';
import CallAction from '../../../src/features/calling/components/CallAction';
import Screen from '../../../src/components/screen';
import { errorMessage } from '../../../src/lib/errors';
import { getOpenMeetingForProperty } from '../../../src/features/meetings/services/meetingService';
import type { MeetingRoom } from '../../../src/features/meetings/types';
export default function ChatScreen() {
  const { conversationId } = useLocalSearchParams<{ conversationId: string }>();
  const { user } = useAuth();
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const listRef = useRef<FlatList<Message>>(null);
  const [meeting, setMeeting] = useState<MeetingRoom | null>(null);
  const propertyId = conversation?.property_id ?? null;
  const messageCount = messages.length;
  // An invite arrives as a chat message, so re-check for an open meeting whenever messages change.
  useEffect(() => {
    if (!propertyId) return;
    let alive = true;
    getOpenMeetingForProperty(propertyId).then((m) => { if (alive) setMeeting(m); }).catch(() => {});
    return () => { alive = false; };
  }, [propertyId, messageCount]);
  const appendUnique = useCallback((message: Message) => setMessages((current) => current.some((item) => item.id === message.id) ? current : [...current, message]), []);
  useEffect(() => { if (!conversationId) return; let alive = true;
    Promise.all([getConversation(conversationId), getMessages(conversationId)]).then(([details, history]) => { if (alive) { setConversation(details); setMessages((current) => { const byId = new Map([...history.messages, ...current].map((message) => [message.id, message] as const)); return [...byId.values()].sort((a, b) => a.created_at.localeCompare(b.created_at)); }); setHasMore(history.hasMore); } }).catch((e) => { if (alive) setError(errorMessage(e, 'Unable to load chat')); }).finally(() => { if (alive) setLoading(false); });
    const unsubscribe = subscribeToMessages(conversationId, appendUnique);
    return () => { alive = false; unsubscribe(); };
  }, [conversationId, appendUnique]);
  async function loadOlder() { if (!hasMore || loadingOlder || !messages.length) return; setLoadingOlder(true); try { const page = await getMessages(conversationId, messages[0].created_at); setMessages((current) => { const known = new Set(current.map((m) => m.id)); return [...page.messages.filter((m) => !known.has(m.id)), ...current]; }); setHasMore(page.hasMore); } catch (e) { setError(errorMessage(e, 'Unable to load earlier messages')); } finally { setLoadingOlder(false); } }
  async function submit() { const content = text.trim(); if (!content || !user || sending) return; setSending(true); setError(''); try { const message = await sendMessage(conversationId, user.id, content); appendUnique(message); setText(''); } catch (e) { setError(errorMessage(e, 'Message failed to send')); } finally { setSending(false); } }
  const otherParticipant = conversation?.conversation_participants.find((p) => p.user_id !== user?.id);
  const otherName = otherParticipant?.profile?.full_name ?? 'Conversation';
  return <Screen backgroundColor="#fff"><View style={styles.screen}><View style={styles.header}><Pressable onPress={() => router.back()}><Text style={styles.back}>‹</Text></Pressable><View style={styles.headText}><Text style={styles.name}>{otherName}</Text>{conversation?.property?.title && <Text style={styles.property} numberOfLines={1}>{conversation.property.title}</Text>}</View><CallAction conversationId={conversationId} receiverId={otherParticipant?.user_id ?? ""} callType="audio" /><CallAction conversationId={conversationId} receiverId={otherParticipant?.user_id ?? ""} callType="video" /></View>
    {meeting && <Pressable style={styles.meetingBanner} accessibilityRole="button" onPress={() => router.push({ pathname: '/(app)/meetings/[meetingId]', params: { meetingId: meeting.id } })}><Text style={styles.meetingBannerText} numberOfLines={1}>📹 Meeting room open for this property</Text><Text style={styles.meetingJoin}>Join meeting</Text></Pressable>}
    {loading ? <View style={styles.center}><ActivityIndicator size="large" /></View> : error && !messages.length ? <View style={styles.center}><Text style={styles.error}>{error}</Text></View> : <FlatList ref={listRef} ListHeaderComponent={hasMore ? <Pressable onPress={loadOlder} disabled={loadingOlder} style={styles.loadOlder}><Text style={styles.link}>{loadingOlder ? 'Loading…' : 'Load earlier messages'}</Text></Pressable> : undefined} data={messages} keyExtractor={(item) => item.id} renderItem={({ item }) => <MessageBubble message={item} isOwn={item.sender_id === user?.id} />} contentContainerStyle={styles.messages} onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })} ListEmptyComponent={<View style={styles.empty}><Text style={styles.muted}>Send a message to start the conversation.</Text></View>} />}
    {!!error && messages.length > 0 && <Text style={styles.inlineError}>{error}</Text>}
    <View style={styles.composer}><TextInput placeholderTextColor="#8a949c" value={text} onChangeText={setText} placeholder="Write a message…" multiline maxLength={5000} style={styles.input}/><Pressable onPress={submit} disabled={!text.trim() || sending} style={[styles.send, (!text.trim() || sending) && styles.sendDisabled]}><Text style={styles.sendText}>{sending ? '…' : 'Send'}</Text></Pressable></View>
  </View></Screen>;
}
const styles = StyleSheet.create({ meetingBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: '#e8f5ec', borderBottomWidth: 1, borderColor: '#cfe6d7' }, meetingBannerText: { flex: 1, color: '#1e5a43', fontWeight: '700' }, meetingJoin: { color: '#fff', backgroundColor: '#25a35a', fontWeight: '800', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14, overflow: 'hidden' }, screen: { flex: 1, backgroundColor: '#fff' }, header: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderColor: '#edf0ef' }, back: { fontSize: 30, color: '#205744' }, headText: { flex: 1 }, name: { fontSize: 17, fontWeight: '800', color: '#26372e' }, property: { fontSize: 12, color: '#758078', marginTop: 2 }, callIcon: { color: '#205744', fontSize: 20, paddingHorizontal: 4 }, center: { flex: 1, alignItems: 'center', justifyContent: 'center' }, messages: { paddingVertical: 12, flexGrow: 1 }, empty: { padding: 24, alignItems: 'center' }, muted: { color: '#6c7a72' }, error: { color: '#a32b2b' }, inlineError: { color: '#a32b2b', paddingHorizontal: 12, fontSize: 12 }, composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 10, borderTopWidth: 1, borderColor: '#e9eeeb' }, input: { flex: 1, maxHeight: 120, minHeight: 42, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: '#f3f6f4', borderRadius: 20, color: '#24352d' }, send: { backgroundColor: '#205744', paddingHorizontal: 16, paddingVertical: 12, borderRadius: 20 }, sendDisabled: { opacity: 0.45 }, sendText: { color: '#fff', fontWeight: '800' }, loadOlder: { alignItems: 'center', padding: 12 }, link: { color: '#205744', fontWeight: '700' } });
