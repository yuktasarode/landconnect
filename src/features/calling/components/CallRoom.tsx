import { useEffect, useRef, useState } from 'react';
import { PermissionsAndroid, Platform, Pressable, StyleSheet, Text, View, type Permission } from 'react-native';
import {
  AudioSession,
  LiveKitRoom,
  VideoTrack,
  isTrackReference,
  useConnectionState,
  useLocalParticipant,
  useRemoteParticipants,
  useTracks,
} from '@livekit/react-native';
import { ConnectionState, Track, type LocalVideoTrack } from 'livekit-client';
import type { CallType } from '../types/call';
import { audioOutputFor, formatDuration, initialsFor } from '../callUi';

export type CallRoomProps = {
  serverUrl: string;
  token: string;
  callType: CallType;
  peerName: string;
  onHangUp: () => void;
  /** The other participant left the media room (e.g. their app closed). */
  onPeerLeft: () => void;
  onError: (message: string) => void;
};

async function ensureAndroidPermissions(callType: CallType): Promise<boolean> {
  if (Platform.OS !== 'android') return true; // iOS prompts automatically using Info.plist strings.
  const wanted: Permission[] = [PermissionsAndroid.PERMISSIONS.RECORD_AUDIO];
  if (callType === 'video') wanted.push(PermissionsAndroid.PERMISSIONS.CAMERA);
  const result = await PermissionsAndroid.requestMultiple(wanted);
  return wanted.every((p) => result[p] === PermissionsAndroid.RESULTS.GRANTED);
}

/** Joins the LiveKit room for an accepted call and renders the in-call UI. */
export default function CallRoom(props: CallRoomProps) {
  const { callType, onError } = props;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      const granted = await ensureAndroidPermissions(callType).catch(() => false);
      if (!granted) {
        onError(callType === 'video' ? 'Camera and microphone permission are required for video calls.' : 'Microphone permission is required for calls.');
        return;
      }
      await AudioSession.startAudioSession().catch(() => {});
      if (active) setReady(true);
    })();
    return () => {
      active = false;
      void AudioSession.stopAudioSession().catch(() => {});
    };
  }, [callType, onError]);

  return (
    <LiveKitRoom
      serverUrl={props.serverUrl}
      token={props.token}
      connect={ready}
      audio
      video={callType === 'video'}
      options={{ adaptiveStream: { pixelDensity: 'screen' } }}
      onError={(error) => onError(error.message)}
      onMediaDeviceFailure={() => onError('Camera or microphone is unavailable. Check the app permissions.')}
    >
      <RoomView {...props} ready={ready} />
    </LiveKitRoom>
  );
}

function RoomView({ callType, peerName, onHangUp, onPeerLeft, ready }: CallRoomProps & { ready: boolean }) {
  const connectionState = useConnectionState();
  const remoteParticipants = useRemoteParticipants();
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled, cameraTrack } = useLocalParticipant();
  const cameraTracks = useTracks([Track.Source.Camera], { onlySubscribed: false }).filter(isTrackReference);
  const remoteVideo = cameraTracks.find((t) => !t.participant.isLocal && !t.publication.isMuted);
  const localVideo = cameraTracks.find((t) => t.participant.isLocal && !t.publication.isMuted);

  const [speakerOn, setSpeakerOn] = useState(callType === 'video');
  const [facing, setFacing] = useState<'user' | 'environment'>('user');
  const [elapsed, setElapsed] = useState(0);
  const peerSeen = useRef(false);

  const connected = connectionState === ConnectionState.Connected;
  const peerPresent = remoteParticipants.length > 0;

  // Route audio to speaker/earpiece once connected and whenever the user toggles it.
  useEffect(() => {
    if (!connected) return;
    void AudioSession.selectAudioOutput(audioOutputFor(Platform.OS, speakerOn)).catch(() => {});
  }, [connected, speakerOn]);

  // If the other side drops out of the room after having joined, end the call.
  useEffect(() => {
    if (peerPresent) peerSeen.current = true;
    else if (peerSeen.current) onPeerLeft();
  }, [peerPresent, onPeerLeft]);

  // Call timer runs while both participants are connected.
  useEffect(() => {
    if (!connected || !peerPresent) return;
    const timer = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [connected, peerPresent]);

  async function flipCamera() {
    const next = facing === 'user' ? 'environment' : 'user';
    const track = cameraTrack?.track as LocalVideoTrack | undefined;
    try {
      await track?.restartTrack({ facingMode: next });
      setFacing(next);
    } catch {
      // Device may have a single camera; keep the current one.
    }
  }

  let status: string;
  if (!ready || connectionState === ConnectionState.Connecting) status = 'Connecting…';
  else if (connectionState === ConnectionState.Reconnecting || connectionState === ConnectionState.SignalReconnecting) status = 'Reconnecting…';
  else if (connectionState === ConnectionState.Disconnected) status = 'Disconnected';
  else if (!peerPresent) status = `Waiting for ${peerName || 'the other participant'}…`;
  else status = formatDuration(elapsed);

  const showRemoteVideo = callType === 'video' && remoteVideo;

  return (
    <View style={styles.screen}>
      {showRemoteVideo ? (
        <VideoTrack trackRef={remoteVideo} style={StyleSheet.absoluteFill} objectFit="cover" />
      ) : (
        <View style={styles.avatarWrap}>
          <View style={styles.avatar}><Text style={styles.avatarText}>{initialsFor(peerName)}</Text></View>
        </View>
      )}

      <View style={styles.topBar} pointerEvents="none">
        <Text style={styles.peerName} numberOfLines={1}>{peerName || 'LandConnect user'}</Text>
        <Text style={styles.status}>{status}</Text>
        <Text style={styles.secure}>🔒 In-app call · phone numbers stay private</Text>
      </View>

      {callType === 'video' && localVideo && isCameraEnabled && (
        <View style={styles.selfView}>
          <VideoTrack trackRef={localVideo} style={StyleSheet.absoluteFill} objectFit="cover" mirror={facing === 'user'} zOrder={1} />
        </View>
      )}

      <View style={styles.controls}>
        <ControlButton
          label={isMicrophoneEnabled ? 'Mute' : 'Unmute'}
          glyph={isMicrophoneEnabled ? '🎤' : '🔇'}
          active={!isMicrophoneEnabled}
          onPress={() => void localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled)}
        />
        {callType === 'video' && (
          <ControlButton
            label={isCameraEnabled ? 'Camera off' : 'Camera on'}
            glyph={isCameraEnabled ? '📷' : '🚫'}
            active={!isCameraEnabled}
            onPress={() => void localParticipant.setCameraEnabled(!isCameraEnabled)}
          />
        )}
        {callType === 'video' && <ControlButton label="Flip" glyph="🔄" onPress={flipCamera} disabled={!isCameraEnabled} />}
        <ControlButton label={speakerOn ? 'Speaker' : 'Earpiece'} glyph={speakerOn ? '🔊' : '🔈'} active={speakerOn} onPress={() => setSpeakerOn((v) => !v)} />
        <ControlButton label="End" glyph="📞" danger onPress={onHangUp} />
      </View>
    </View>
  );
}

function ControlButton({ label, glyph, onPress, active, danger, disabled }: { label: string; glyph: string; onPress: () => void; active?: boolean; danger?: boolean; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled} style={[styles.control, disabled && styles.controlDisabled]}>
      <View style={[styles.controlCircle, active && styles.controlActive, danger && styles.controlDanger]}>
        <Text style={styles.controlGlyph}>{glyph}</Text>
      </View>
      <Text style={styles.controlLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0b1f17' },
  avatarWrap: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 128, height: 128, borderRadius: 64, backgroundColor: '#2f6b52', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#fff', fontSize: 44, fontWeight: '800' },
  topBar: { position: 'absolute', top: 56, left: 20, right: 20, alignItems: 'center' },
  peerName: { color: '#fff', fontSize: 24, fontWeight: '800', textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 6 },
  status: { color: '#d6e6dc', fontSize: 16, marginTop: 6, textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 6 },
  secure: { color: '#a9c4b6', fontSize: 12, marginTop: 6 },
  selfView: { position: 'absolute', top: 140, right: 16, width: 108, height: 160, borderRadius: 12, overflow: 'hidden', backgroundColor: '#1d3a2e', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)' },
  controls: { position: 'absolute', bottom: 40, left: 0, right: 0, flexDirection: 'row', justifyContent: 'space-evenly', paddingHorizontal: 8 },
  control: { alignItems: 'center', width: 68 },
  controlDisabled: { opacity: 0.4 },
  controlCircle: { width: 58, height: 58, borderRadius: 29, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  controlActive: { backgroundColor: 'rgba(255,255,255,0.45)' },
  controlDanger: { backgroundColor: '#e0403a' },
  controlGlyph: { fontSize: 24 },
  controlLabel: { color: '#e8f1ec', fontSize: 12, marginTop: 6 },
});
