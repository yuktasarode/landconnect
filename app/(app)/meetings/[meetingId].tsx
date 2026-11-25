import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useAuth } from '../../../src/features/auth/AuthProvider';
import { ensureCallPermissions } from '../../../src/features/calling/callPermissions';
import MeetingRoom from '../../../src/features/meetings/components/MeetingRoom';
import { closeMeetingRoom, getMeeting, requestMeetingToken, ringMeeting, setActiveMeeting, subscribeToMeeting } from '../../../src/features/meetings/services/meetingService';
import { useRingtone } from '../../../src/features/calling/useRingtone';
import type { MeetingRoom as MeetingRecord } from '../../../src/features/meetings/types';
import { errorMessage } from '../../../src/lib/errors';

function leave() {
  if (router.canGoBack()) router.back();
  else router.replace('/(app)/meetings');
}

/** Lobby (who's invited, Join) → group room. Ends automatically for guests when the host closes it. */
export default function MeetingScreen() {
  const { meetingId, incoming } = useLocalSearchParams<{ meetingId: string; incoming?: string }>();
  const { user } = useAuth();
  const [meeting, setMeeting] = useState<MeetingRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [credentials, setCredentials] = useState<{ serverUrl: string; token: string } | null>(null);
  // Opened by MeetingRingListener: show the incoming-meeting screen and ring until answered.
  const [ringing, setRinging] = useState(incoming === '1');

  // Tell the ring listener which meeting is on screen, so a re-ring doesn't open a second copy.
  useEffect(() => {
    if (!meetingId) return;
    setActiveMeeting(meetingId);
    return () => setActiveMeeting(null);
  }, [meetingId]);

  // Stop ringing after 45 s without an answer (the lobby with "Join meeting" stays open).
  useEffect(() => {
    if (!ringing) return;
    const timer = setTimeout(() => setRinging(false), 45_000);
    return () => clearTimeout(timer);
  }, [ringing]);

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
  const showIncoming = ringing && !credentials && !closed && !!meeting && !isHost;
  useRingtone(showIncoming ? 'incoming' : null);

  // The host ended the meeting: the room unmounts (render checks `closed`); tell guests why.
  const inRoom = !!credentials;
  useEffect(() => {
    if (closed && inRoom && !isHost) Alert.alert('Meeting ended', 'The host ended this meeting.');
  }, [closed, inRoom, isHost]);

  async function join() {
    if (!meeting || joining) return;
    setRinging(false);
    setJoining(true);
    try {
      if (!(await ensureCallPermissions('video'))) return;
      setCredentials(await requestMeetingToken(meeting.id));
      // The host starting the meeting rings every invited guest's phone.
      if (meeting.host_id === user?.id) void ringMeeting(meeting.id).catch(() => {});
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

  const ringAgain = useCallback(() => {
    if (!meeting) return;
    ringMeeting(meeting.id)
      .then((count) => Alert.alert('Ringing', count ? `Ringing ${count} invited ${count === 1 ? 'person' : 'people'}.` : 'No guests to ring yet — invite someone first.'))
      .catch((e) => Alert.alert('Could not ring', errorMessage(e, 'Please try again.')));
  }, [meeting]);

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
        onRing={isHost ? ringAgain : undefined}
        onError={onError}
      />
    );
  }

  const members = meeting.meeting_room_members ?? [];
  const hostName = members.find((m) => m.member_role === 'host')?.profile?.full_name ?? 'The owner';

  if (showIncoming) {
    return (
      <View style={[styles.screen, styles.incoming]}>
        <View style={styles.header}>
          <View style={styles.avatar}><Text style={styles.avatarText}>📹</Text></View>
          <Text style={styles.title} numberOfLines={2}>{hostName}</Text>
          <Text style={styles.note}>Incoming meeting · {title}</Text>
          <Text style={styles.secure}>🔒 Private meeting room · phone numbers stay private</Text>
        </View>
        <View style={styles.ringActions}>
          <Pressable accessibilityRole="button" accessibilityLabel="Decline" onPress={() => { setRinging(false); leave(); }} style={styles.ringButton}>
            <View style={[styles.ringCircle, { backgroundColor: '#e0403a' }]}><Text style={styles.ringGlyph}>✕</Text></View>
            <Text style={styles.ringLabel}>Decline</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Join" onPress={join} disabled={joining} style={styles.ringButton}>
            <View style={[styles.ringCircle, { backgroundColor: '#25a35a' }]}>{joining ? <ActivityIndicator color="#fff" /> : <Text style={styles.ringGlyph}>📹</Text>}</View>
            <Text style={styles.ringLabel}>Join</Text>
          </Pressable>
        </View>
      </View>
    );
  }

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
              <Pressable onPress={invite} style={styles.hostButton}><Text style={styles.hostText}>＋ Invite</Text></Pressable>
              <Pressable onPress={ringAgain} style={styles.hostButton}><Text style={styles.hostText}>🔔 Ring</Text></Pressable>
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
  incoming: { justifyContent: 'space-between', paddingTop: 96, paddingBottom: 64 },
  ringActions: { flexDirection: 'row', justifyContent: 'space-evenly' },
  ringButton: { alignItems: 'center', width: 96 },
  ringCircle: { width: 70, height: 70, borderRadius: 35, alignItems: 'center', justifyContent: 'center' },
  ringGlyph: { color: '#fff', fontSize: 28 },
  ringLabel: { color: '#e8f1ec', marginTop: 8, fontWeight: '600' },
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
