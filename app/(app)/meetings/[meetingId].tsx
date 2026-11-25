import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useAuth } from '../../../src/features/auth/AuthProvider';
import { ensureCallPermissions } from '../../../src/features/calling/callPermissions';
import MeetingRoom from '../../../src/features/meetings/components/MeetingRoom';
import { closeMeetingRoom, getMeeting, requestMeetingToken, subscribeToMeeting } from '../../../src/features/meetings/services/meetingService';
import type { MeetingRoom as MeetingRecord } from '../../../src/features/meetings/types';
import { errorMessage } from '../../../src/lib/errors';

function leave() {
  if (router.canGoBack()) router.back();
  else router.replace('/(app)/meetings');
}

/** Lobby (who's invited, Join) → group room. Ends automatically for guests when the host closes it. */
export default function MeetingScreen() {
  const { meetingId } = useLocalSearchParams<{ meetingId: string }>();
  const { user } = useAuth();
  const [meeting, setMeeting] = useState<MeetingRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [credentials, setCredentials] = useState<{ serverUrl: string; token: string } | null>(null);

  useEffect(() => {
    if (!meetingId) return;
    let alive = true;
    getMeeting(meetingId).then((m) => { if (alive) setMeeting(m); }).catch(() => {}).finally(() => { if (alive) setLoading(false); });
    const unsubscribe = subscribeToMeeting(meetingId, (updated) => {
      if (!alive) return;
      setMeeting((current) => (current ? { ...current, ...updated } : current));
    });
    return () => { alive = false; unsubscribe(); };
  }, [meetingId]);

  const isHost = !!meeting && meeting.host_id === user?.id;
  const closed = meeting?.status === 'closed';

  // The host ended the meeting: the room unmounts (render checks `closed`); tell guests why.
  const inRoom = !!credentials;
  useEffect(() => {
    if (closed && inRoom && !isHost) Alert.alert('Meeting ended', 'The host ended this meeting.');
  }, [closed, inRoom, isHost]);

  async function join() {
    if (!meeting || joining) return;
    setJoining(true);
    try {
      if (!(await ensureCallPermissions('video'))) return;
      setCredentials(await requestMeetingToken(meeting.id));
    } catch (e) {
      Alert.alert('Could not join meeting', errorMessage(e, 'Please try again.'));
    } finally {
      setJoining(false);
    }
  }

  const endForAll = useCallback(() => {
    if (!meeting) return;
    Alert.alert('End meeting for everyone?', 'All participants will be disconnected.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'End meeting', style: 'destructive', onPress: () => {
          closeMeetingRoom(meeting.id)
            .then((updated) => { setMeeting((current) => (current ? { ...current, ...updated } : current)); setCredentials(null); leave(); })
            .catch((e) => Alert.alert('Could not end meeting', errorMessage(e, 'Please try again.')));
        },
      },
    ]);
  }, [meeting]);

  const onError = useCallback((message: string) => {
    Alert.alert('Meeting problem', message);
    setCredentials(null);
  }, []);

  const invite = useCallback(() => {
    if (!meeting) return;
    router.push({ pathname: '/(app)/meetings/new', params: { propertyId: meeting.property_id, title: meeting.property?.title ?? meeting.title } });
  }, [meeting]);

  if (loading) return <View style={styles.center}><ActivityIndicator size="large" color="#fff" /></View>;
  if (!meeting) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Meeting room not found</Text>
        <Text style={styles.note}>You may not be invited to this meeting.</Text>
        <Pressable onPress={leave}><Text style={styles.link}>Go back</Text></Pressable>
      </View>
    );
  }

  const title = meeting.property?.title ?? meeting.title;
  if (credentials && !closed) {
    return (
      <MeetingRoom
        serverUrl={credentials.serverUrl}
        token={credentials.token}
        title={title}
        isHost={isHost}
        onLeave={() => setCredentials(null)}
        onEndForAll={endForAll}
        onInvite={isHost ? invite : undefined}
        onError={onError}
      />
    );
  }

  const members = meeting.meeting_room_members ?? [];
  return (
    <View style={styles.screen}>
      <Pressable onPress={leave} style={styles.backRow} accessibilityRole="button" accessibilityLabel="Back"><Text style={styles.link}>‹ Back</Text></Pressable>
      <View style={styles.header}>
        <View style={styles.avatar}><Text style={styles.avatarText}>📹</Text></View>
        <Text style={styles.title} numberOfLines={2}>{title}</Text>
        <Text style={styles.note}>{closed ? 'This meeting has ended.' : isHost ? 'You are the host' : 'Property meeting room'}</Text>
        <Text style={styles.secure}>🔒 Only invited members can join · phone numbers stay private</Text>
      </View>
      <View style={styles.members}>
        <Text style={styles.membersTitle}>Invited ({members.length})</Text>
        {members.map((m) => (
          <Text key={m.user_id} style={styles.member} numberOfLines={1}>
            {m.user_id === user?.id ? 'You' : m.profile?.full_name ?? 'LandConnect user'}{m.member_role === 'host' ? ' · host' : ''}
          </Text>
        ))}
      </View>
      {!closed && (
        <View style={styles.actions}>
          <Pressable style={[styles.join, joining && styles.disabled]} disabled={joining} onPress={join} accessibilityRole="button">
            {joining ? <ActivityIndicator color="#fff" /> : <Text style={styles.joinText}>Join meeting</Text>}
          </Pressable>
          {isHost && (
            <View style={styles.hostRow}>
              <Pressable onPress={invite} style={styles.hostButton}><Text style={styles.hostText}>＋ Invite people</Text></Pressable>
              <Pressable onPress={endForAll} style={[styles.hostButton, styles.endAll]}><Text style={styles.hostText}>End meeting</Text></Pressable>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0b1f17', paddingTop: 48, paddingBottom: 40 },
  center: { flex: 1, backgroundColor: '#0b1f17', alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  backRow: { paddingHorizontal: 20, paddingBottom: 10 },
  header: { alignItems: 'center', paddingHorizontal: 24 },
  avatar: { width: 96, height: 96, borderRadius: 48, backgroundColor: '#2f6b52', alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  avatarText: { fontSize: 40 },
  title: { color: '#fff', fontSize: 22, fontWeight: '800', textAlign: 'center' },
  note: { color: '#d6e6dc', fontSize: 15, marginTop: 6, textAlign: 'center' },
  secure: { color: '#a9c4b6', fontSize: 12, marginTop: 8, textAlign: 'center' },
  members: { margin: 20, padding: 14, backgroundColor: 'rgba(255,255,255,0.07)', borderRadius: 12, flexShrink: 1 },
  membersTitle: { color: '#a9c4b6', fontWeight: '700', marginBottom: 6 },
  member: { color: '#e8f1ec', fontSize: 15, paddingVertical: 3 },
  actions: { marginTop: 'auto', paddingHorizontal: 20, gap: 14 },
  join: { backgroundColor: '#25a35a', borderRadius: 14, padding: 16, alignItems: 'center' },
  joinText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  disabled: { opacity: 0.6 },
  hostRow: { flexDirection: 'row', gap: 12 },
  hostButton: { flex: 1, backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: 12, padding: 13, alignItems: 'center' },
  endAll: { backgroundColor: '#b42318' },
  hostText: { color: '#fff', fontWeight: '700' },
  link: { color: '#b9d9c8', fontWeight: '700' },
});
