import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Screen from '../../../src/components/screen';
import { useAuth } from '../../../src/features/auth/AuthProvider';
import { getInviteCandidates, getOpenMeetingForProperty, openMeetingRoom } from '../../../src/features/meetings/services/meetingService';
import type { InviteCandidate, MeetingRoom } from '../../../src/features/meetings/types';
import { errorMessage } from '../../../src/lib/errors';

/** Host picks who to invite to the property's meeting room (only people who messaged them about it). */
export default function NewMeetingScreen() {
  const { propertyId, title } = useLocalSearchParams<{ propertyId: string; title?: string }>();
  const { user } = useAuth();
  const [candidates, setCandidates] = useState<InviteCandidate[]>([]);
  const [existing, setExisting] = useState<MeetingRoom | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!propertyId || !user?.id) return;
    let alive = true;
    Promise.all([getInviteCandidates(propertyId, user.id), getOpenMeetingForProperty(propertyId)])
      .then(([people, meeting]) => { if (alive) { setCandidates(people); setExisting(meeting); } })
      .catch((e) => { if (alive) setError(errorMessage(e, 'Could not load people to invite.')); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [propertyId, user?.id]);

  const alreadyIn = new Set(existing?.meeting_room_members?.map((m) => m.user_id) ?? []);
  const available = candidates.filter((c) => !alreadyIn.has(c.userId));

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  async function start() {
    if (!propertyId || saving) return;
    setSaving(true);
    try {
      const meeting = await openMeetingRoom(propertyId, [...selected]);
      router.replace({ pathname: '/(app)/meetings/[meetingId]', params: { meetingId: meeting.id } });
    } catch (e) {
      Alert.alert('Could not start meeting', errorMessage(e, 'Please try again.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen backgroundColor="#fff">
      <View style={styles.screen}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Back" hitSlop={8}><Text style={styles.back}>‹</Text></Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{existing ? 'Invite to meeting' : 'Start meeting room'}</Text>
            {!!title && <Text style={styles.subtitle} numberOfLines={1}>{title}</Text>}
          </View>
        </View>
        <Text style={styles.explain}>
          Invite buyers and brokers who have messaged you about this property. They get a message in your chat and can join the group video room. Phone numbers are never shared.
        </Text>
        {loading ? <View style={styles.center}><ActivityIndicator size="large" /></View> : error ? (
          <View style={styles.center}><Text style={styles.error}>{error}</Text></View>
        ) : (
          <FlatList
            data={available}
            keyExtractor={(c) => c.userId}
            renderItem={({ item }) => {
              const on = selected.has(item.userId);
              return (
                <Pressable style={styles.row} onPress={() => toggle(item.userId)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={item.name}>
                  <View style={[styles.check, on && styles.checkOn]}>{on && <Text style={styles.checkMark}>✓</Text>}</View>
                  <Text style={styles.name}>{item.name}</Text>
                </Pressable>
              );
            }}
            ListEmptyComponent={
              <View style={styles.empty}>
                <Text style={styles.emptyTitle}>{candidates.length ? 'Everyone is already invited' : 'No one to invite yet'}</Text>
                <Text style={styles.muted}>{candidates.length ? 'Open the meeting room to join.' : 'People appear here after they message you about this property.'}</Text>
              </View>
            }
          />
        )}
        <View style={styles.footer}>
          {existing && (
            <Pressable style={styles.secondary} onPress={() => router.replace({ pathname: '/(app)/meetings/[meetingId]', params: { meetingId: existing.id } })}>
              <Text style={styles.secondaryText}>Open current room</Text>
            </Pressable>
          )}
          <Pressable style={[styles.primary, (!selected.size || saving) && styles.disabled]} disabled={!selected.size || saving} onPress={start} accessibilityRole="button">
            {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>{existing ? `Invite ${selected.size || ''}`.trim() : `Start & invite ${selected.size || ''}`.trim()}</Text>}
          </Pressable>
        </View>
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
  explain: { color: '#55625b', lineHeight: 20, padding: 16, backgroundColor: '#f3f7f4', margin: 16, borderRadius: 10 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  error: { color: '#b42318', textAlign: 'center', paddingHorizontal: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: 1, borderColor: '#f0f3f1' },
  check: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: '#9fb5aa', alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: '#1e5a43', borderColor: '#1e5a43' },
  checkMark: { color: '#fff', fontWeight: '900' },
  name: { fontSize: 16, color: '#1f2a24', fontWeight: '600' },
  empty: { alignItems: 'center', paddingHorizontal: 32, paddingTop: 30, gap: 8 },
  emptyTitle: { fontWeight: '700', fontSize: 16, color: '#29343c' },
  muted: { color: '#75818b', textAlign: 'center' },
  footer: { flexDirection: 'row', gap: 10, padding: 16, borderTopWidth: 1, borderColor: '#edf0ef' },
  primary: { flex: 1, backgroundColor: '#1e5a43', borderRadius: 10, padding: 15, alignItems: 'center' },
  primaryText: { color: '#fff', fontWeight: '800' },
  secondary: { flex: 1, borderWidth: 1, borderColor: '#1e5a43', borderRadius: 10, padding: 15, alignItems: 'center' },
  secondaryText: { color: '#1e5a43', fontWeight: '800' },
  disabled: { opacity: 0.5 },
});
