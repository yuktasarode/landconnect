import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import {
  getCall,
  getParticipantName,
  requestCallToken,
  subscribeToCallUpdates,
  transitionCall,
} from '../../../src/features/calling/services/callService';
import { useAuth } from '../../../src/features/auth/AuthProvider';
import CallRoom from '../../../src/features/calling/components/CallRoom';
import { describeEndedCall, END_SCREEN_MS, initialsFor, RING_TIMEOUT_MS } from '../../../src/features/calling/callUi';
import { isTerminalCall, type CallAction, type CallRecord } from '../../../src/features/calling/types/call';
import { errorMessage } from '../../../src/lib/errors';
import { ensureCallPermissions } from '../../../src/features/calling/callPermissions';
import { useRingtone } from '../../../src/features/calling/useRingtone';

type Credentials = { serverUrl: string; token: string };

function leaveScreen() {
  if (router.canGoBack()) router.back();
  else router.replace('/(app)/home');
}

export default function CallingScreen() {
  const { callId } = useLocalSearchParams<{ callId: string }>();
  const { user } = useAuth();
  const [call, setCall] = useState<CallRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [credentials, setCredentials] = useState<Credentials | null>(null);
  const [peerName, setPeerName] = useState('');
  const [timedOut, setTimedOut] = useState(false);
  const callRef = useRef<CallRecord | null>(null);
  const tokenRequestedFor = useRef<string | null>(null);

  const applyCall = useCallback((next: CallRecord) => {
    callRef.current = next;
    setCall(next);
  }, []);

  // Load the call and follow its status in realtime (accept / reject / hang-up from the other side).
  useEffect(() => {
    if (!callId) return;
    let alive = true;
    getCall(callId)
      .then((loaded) => { if (alive) applyCall(loaded); })
      .catch(() => { /* rendered as "Call not found" */ })
      .finally(() => { if (alive) setLoading(false); });
    const unsubscribe = subscribeToCallUpdates(callId, (updated) => { if (alive) applyCall(updated); });
    return () => { alive = false; unsubscribe(); };
  }, [callId, applyCall]);

  const isCaller = !!call && user?.id === call.caller_id;
  const peerId = call ? (isCaller ? call.receiver_id : call.caller_id) : '';

  // Receiver hears the ringtone (and vibrates); caller hears ringback — until the call leaves 'ringing'.
  useRingtone(call?.status === 'ringing' ? (isCaller ? 'outgoing' : 'incoming') : null);

  useEffect(() => {
    if (!peerId) return;
    let alive = true;
    getParticipantName(peerId).then((name) => { if (alive) setPeerName(name); }).catch(() => {});
    return () => { alive = false; };
  }, [peerId]);

  // Once accepted, fetch a short-lived LiveKit token from the edge function (once per call).
  useEffect(() => {
    if (!call || call.status !== 'accepted' || tokenRequestedFor.current === call.id) return;
    tokenRequestedFor.current = call.id;
    requestCallToken(call.id)
      .then((creds) => setCredentials(creds))
      .catch((error) => {
        tokenRequestedFor.current = null;
        Alert.alert('Call could not connect', errorMessage(error, 'Unable to prepare the call.'));
        void transitionCall(call.id, 'end').then(applyCall).catch(() => {});
      });
  }, [call, applyCall]);

  // Caller side: give up after RING_TIMEOUT_MS without an answer.
  useEffect(() => {
    if (!call || call.status !== 'ringing' || !isCaller) return;
    const timer = setTimeout(() => {
      setTimedOut(true);
      void transitionCall(call.id, 'cancel').then(applyCall).catch(() => {});
    }, RING_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [call, isCaller, applyCall]);

  // Show the end-of-call summary briefly, then leave.
  const terminal = !!call && isTerminalCall(call.status);
  useEffect(() => {
    if (!terminal) return;
    const timer = setTimeout(leaveScreen, END_SCREEN_MS);
    return () => clearTimeout(timer);
  }, [terminal]);

  // Leaving the screen any other way (back gesture, navigation) must not leave the call active.
  useEffect(() => () => {
    const current = callRef.current;
    if (!current || isTerminalCall(current.status)) return;
    const action: CallAction = current.status === 'accepted' ? 'end' : current.caller_id === user?.id ? 'cancel' : 'reject';
    void transitionCall(current.id, action).catch(() => {});
  }, [user?.id]);

  const act = useCallback(async (action: CallAction) => {
    const current = callRef.current;
    if (!current) return;
    setBusy(true);
    try {
      applyCall(await transitionCall(current.id, action));
    } catch (e) {
      // The other side may have changed the state first; refresh instead of erroring.
      const latest = await getCall(current.id).catch(() => null);
      if (latest) applyCall(latest);
      else Alert.alert('Call update failed', errorMessage(e, 'Please try again.'));
    } finally {
      setBusy(false);
    }
  }, [applyCall]);

  // Ask for mic/camera while the call is still ringing, so a refusal never drops a connected call.
  const accept = useCallback(async () => {
    const current = callRef.current;
    if (!current) return;
    setBusy(true);
    const allowed = await ensureCallPermissions(current.call_type);
    setBusy(false);
    if (allowed) await act('accept');
  }, [act]);

  const hangUp = useCallback(() => { void act('end'); }, [act]);
  const onMediaError = useCallback((message: string) => {
    Alert.alert('Call problem', message);
    void act('end');
  }, [act]);

  if (loading) return <View style={styles.center}><ActivityIndicator size="large" color="#fff" /></View>;
  if (!call) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Call not found</Text>
        <Pressable onPress={leaveScreen}><Text style={styles.link}>Go back</Text></Pressable>
      </View>
    );
  }

  const kind = call.call_type === 'video' ? 'video' : 'audio';
  const displayName = peerName || 'LandConnect user';

  if (call.status === 'accepted' && credentials) {
    return (
      <CallRoom
        serverUrl={credentials.serverUrl}
        token={credentials.token}
        callType={call.call_type}
        peerName={displayName}
        onHangUp={hangUp}
        onPeerLeft={hangUp}
        onError={onMediaError}
      />
    );
  }

  let subtitle: string;
  if (terminal) subtitle = describeEndedCall(call, user?.id, timedOut);
  else if (call.status === 'accepted') subtitle = 'Connecting…';
  else if (isCaller) subtitle = `Calling… (${kind} call)`;
  else subtitle = `Incoming ${kind} call`;

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <View style={styles.avatar}><Text style={styles.avatarText}>{initialsFor(peerName)}</Text></View>
        <Text style={styles.title} numberOfLines={1}>{displayName}</Text>
        <Text style={styles.status}>{subtitle}</Text>
        <Text style={styles.secure}>🔒 In-app call · phone numbers stay private</Text>
      </View>

      {!terminal && (
        <View style={styles.actions}>
          {call.status === 'ringing' && !isCaller && (
            <>
              <RoundButton label="Decline" color="#e0403a" glyph="✕" onPress={() => void act('reject')} disabled={busy} />
              <RoundButton label="Accept" color="#25a35a" glyph={kind === 'video' ? '🎥' : '📞'} onPress={() => void accept()} disabled={busy} />
            </>
          )}
          {call.status === 'ringing' && isCaller && (
            <RoundButton label="Cancel" color="#e0403a" glyph="✕" onPress={() => void act('cancel')} disabled={busy} />
          )}
          {call.status === 'accepted' && (
            <RoundButton label="End" color="#e0403a" glyph="✕" onPress={hangUp} disabled={busy} />
          )}
        </View>
      )}
    </View>
  );
}

function RoundButton({ label, color, glyph, onPress, disabled }: { label: string; color: string; glyph: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled} style={[styles.round, disabled && styles.disabled]}>
      <View style={[styles.roundCircle, { backgroundColor: color }]}><Text style={styles.roundGlyph}>{glyph}</Text></View>
      <Text style={styles.roundLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0b1f17', justifyContent: 'space-between', paddingTop: 96, paddingBottom: 64 },
  center: { flex: 1, backgroundColor: '#0b1f17', alignItems: 'center', justifyContent: 'center', gap: 12 },
  header: { alignItems: 'center', paddingHorizontal: 24 },
  avatar: { width: 128, height: 128, borderRadius: 64, backgroundColor: '#2f6b52', alignItems: 'center', justifyContent: 'center', marginBottom: 20 },
  avatarText: { color: '#fff', fontSize: 44, fontWeight: '800' },
  title: { color: '#fff', fontSize: 26, fontWeight: '800' },
  status: { color: '#d6e6dc', fontSize: 17, marginTop: 8 },
  secure: { color: '#a9c4b6', fontSize: 12, marginTop: 10 },
  actions: { flexDirection: 'row', justifyContent: 'space-evenly' },
  round: { alignItems: 'center', width: 96 },
  disabled: { opacity: 0.5 },
  roundCircle: { width: 70, height: 70, borderRadius: 35, alignItems: 'center', justifyContent: 'center' },
  roundGlyph: { color: '#fff', fontSize: 28 },
  roundLabel: { color: '#e8f1ec', marginTop: 8, fontWeight: '600' },
  link: { color: '#b9d9c8', fontWeight: '700' },
});
