import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import Screen from '../../../src/components/screen';
import { useAuth } from '../../../src/features/auth/AuthProvider';
import { canSell } from '../../../src/features/auth/permissions';
import { listMyMeetings } from '../../../src/features/meetings/services/meetingService';
import type { MeetingRoom } from '../../../src/features/meetings/types';
import { errorMessage } from '../../../src/lib/errors';

export default function MeetingsScreen() {
  const { user, profile } = useAuth();
  const [meetings, setMeetings] = useState<MeetingRoom[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try { setError(''); setMeetings(await listMyMeetings()); }
    catch (e) { setError(errorMessage(e, 'Could not load meeting rooms.')); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);
  // Refresh whenever the screen is shown, e.g. after leaving a meeting.
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  return (
    <Screen backgroundColor="#fff">
      <View style={styles.screen}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Back" hitSlop={8}><Text style={styles.back}>‹</Text></Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Meeting rooms</Text>
            <Text style={styles.subtitle}>Group video rooms for a property</Text>
          </View>
        </View>
        {loading ? <View style={styles.center}><ActivityIndicator size="large" /></View> : error ? (
          <View style={styles.center}><Text style={styles.error}>{error}</Text><Pressable onPress={load}><Text style={styles.link}>Try again</Text></Pressable></View>
        ) : (
          <FlatList
            data={meetings}
            keyExtractor={(m) => m.id}
            contentContainerStyle={meetings.length ? styles.list : styles.emptyList}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} />}
            renderItem={({ item }) => {
              const isHost = item.host_id === user?.id;
              const host = item.meeting_room_members?.find((m) => m.member_role === 'host');
              const count = item.meeting_room_members?.length ?? 0;
              return (
                <Pressable style={styles.row} accessibilityRole="button" onPress={() => router.push({ pathname: '/(app)/meetings/[meetingId]', params: { meetingId: item.id } })}>
                  <View style={styles.icon}><Text style={styles.iconText}>📹</Text></View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle} numberOfLines={1}>{item.property?.title ?? item.title}</Text>
                    <Text style={styles.rowMeta} numberOfLines={1}>{isHost ? 'You are hosting' : `Hosted by ${host?.profile?.full_name ?? 'the owner'}`} · {count} member{count === 1 ? '' : 's'}</Text>
                  </View>
                  <Text style={styles.join}>Join</Text>
                </Pressable>
              );
            }}
            ListEmptyComponent={
              <View style={styles.empty}>
                <Text style={styles.emptyTitle}>No open meeting rooms</Text>
                <Text style={styles.muted}>
                  {canSell(profile?.role)
                    ? 'Open one of your listings and tap "Start meeting room" to invite the people who messaged you about it.'
                    : 'When a seller or broker invites you to a meeting about a property, it will show up here and in your chat.'}
                </Text>
              </View>
            }
          />
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderColor: '#edf0ef' },
  back: { fontSize: 30, color: '#205744' },
  title: { fontSize: 18, fontWeight: '800', color: '#174b3d' },
  subtitle: { fontSize: 12, color: '#6c7882', marginTop: 2 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  error: { color: '#b42318', textAlign: 'center', paddingHorizontal: 20 },
  link: { color: '#1f5d46', fontWeight: '700' },
  list: { paddingVertical: 6 },
  emptyList: { flexGrow: 1, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderColor: '#f0f3f1' },
  icon: { width: 46, height: 46, borderRadius: 23, backgroundColor: '#e8f2ed', alignItems: 'center', justifyContent: 'center' },
  iconText: { fontSize: 22 },
  rowTitle: { fontSize: 16, fontWeight: '700', color: '#1f2a24' },
  rowMeta: { fontSize: 12, color: '#6c7882', marginTop: 3 },
  join: { color: '#fff', backgroundColor: '#25a35a', fontWeight: '800', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 16, overflow: 'hidden' },
  empty: { alignItems: 'center', paddingHorizontal: 32, gap: 8 },
  emptyTitle: { fontWeight: '700', fontSize: 17, color: '#29343c' },
  muted: { color: '#75818b', textAlign: 'center', lineHeight: 20 },
});
