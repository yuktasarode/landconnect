import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '../../../src/features/auth/AuthProvider';
import ConversationItem from '../../../src/features/messaging/components/ConversationItem';
import { getConversations } from '../../../src/features/messaging/services/conversationService';
import type { Conversation } from '../../../src/features/messaging/types/messaging';
import Screen from '../../../src/components/screen';
export default function MessagesScreen() {
  const { user } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async () => { try { setError(''); setConversations(await getConversations()); } catch (e) { setError(e instanceof Error ? e.message : 'Unable to load conversations'); } finally { setLoading(false); } }, []);
  useEffect(() => { load(); }, [load]);
  return <Screen><View style={styles.screen}><View style={styles.header}><Pressable onPress={() => router.back()}><Text style={styles.back}>‹ Back</Text></Pressable><Text style={styles.heading}>Messages</Text></View>
    {loading ? <View style={styles.center}><ActivityIndicator size="large" /></View> : error ? <View style={styles.center}><Text style={styles.error}>{error}</Text><Pressable onPress={load}><Text style={styles.link}>Try again</Text></Pressable></View> : <FlatList data={conversations} keyExtractor={(item) => item.id} renderItem={({ item }) => <ConversationItem conversation={item} currentUserId={user?.id ?? ''} onPress={() => router.push({ pathname: '/(app)/messages/[conversationId]', params: { conversationId: item.id } })} />} refreshControl={<RefreshControl refreshing={false} onRefresh={load} />} ListEmptyComponent={<View style={styles.empty}><Text style={styles.emptyTitle}>No conversations yet</Text><Text style={styles.muted}>Contact a property owner to start chatting.</Text></View>} />}
  </View></Screen>;
}
const styles = StyleSheet.create({ screen: { flex: 1, backgroundColor: '#fff' }, header: { padding: 18, borderBottomWidth: 1, borderColor: '#edf0ef' }, back: { color: '#205744', fontWeight: '700' }, heading: { fontSize: 23, fontWeight: '800', color: '#22352d', marginTop: 10 }, center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }, error: { color: '#a32b2b' }, link: { color: '#205744', fontWeight: '700' }, empty: { padding: 32, alignItems: 'center', gap: 8 }, emptyTitle: { fontSize: 18, fontWeight: '800', color: '#2b3a33' }, muted: { color: '#6c7a72', textAlign: 'center' } });
