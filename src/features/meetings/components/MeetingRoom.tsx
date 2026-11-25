import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import {
  AudioSession,
  LiveKitRoom,
  VideoTrack,
  isTrackReference,
  useConnectionState,
  useIsSpeaking,
  useLocalParticipant,
  useParticipants,
  useTracks,
} from '@livekit/react-native';
import { ConnectionState, Track, type LocalVideoTrack, type Participant } from 'livekit-client';
import { audioOutputFor, initialsFor } from '../../calling/callUi';
import { permissionMessage, requestCallPermissions } from '../../calling/callPermissions';

type TrackReference = NonNullable<Parameters<typeof VideoTrack>[0]['trackRef']>;

export type MeetingRoomProps = {
  serverUrl: string;
  token: string;
  title: string;
  isHost: boolean;
  onLeave: () => void;
  onEndForAll: () => void;
  onInvite?: () => void;
  /** Host only: ring every invited guest's phone again. */
  onRing?: () => void;
  onError: (message: string) => void;
};

/** Group audio/video room for a property meeting. Everyone joins with mic on and camera on. */
export default function MeetingRoom(props: MeetingRoomProps) {
  const { onError } = props;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      const result = await requestCallPermissions('video');
      if (!active) return;
      if (result !== 'granted') { onError(permissionMessage('video')); return; }
      await AudioSession.startAudioSession().catch(() => {});
      if (active) setReady(true);
    })();
    return () => {
      active = false;
      void AudioSession.stopAudioSession().catch(() => {});
    };
  }, [onError]);

  return (
    <LiveKitRoom
      serverUrl={props.serverUrl}
      token={props.token}
      connect={ready}
      audio
      video
      options={{ adaptiveStream: { pixelDensity: 'screen' } }}
      onError={(error) => onError(error.message)}
      onMediaDeviceFailure={() => onError('Camera or microphone is unavailable. Check the app permissions.')}
    >
      <RoomView {...props} ready={ready} />
    </LiveKitRoom>
  );
}

function RoomView({ title, isHost, onLeave, onEndForAll, onInvite, onRing, ready }: MeetingRoomProps & { ready: boolean }) {
  const connectionState = useConnectionState();
  const participants = useParticipants();
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled, cameraTrack } = useLocalParticipant();
  const cameraTracks = useTracks([Track.Source.Camera], { onlySubscribed: false }).filter(isTrackReference);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [facing, setFacing] = useState<'user' | 'environment'>('user');
  const { width } = useWindowDimensions();
  const connected = connectionState === ConnectionState.Connected;

  useEffect(() => {
    if (!connected) return;
    void AudioSession.selectAudioOutput(audioOutputFor(Platform.OS, speakerOn)).catch(() => {});
  }, [connected, speakerOn]);

  async function flipCamera() {
    const next = facing === 'user' ? 'environment' : 'user';
    const track = cameraTrack?.track as LocalVideoTrack | undefined;
    try { await track?.restartTrack({ facingMode: next }); setFacing(next); } catch { /* single camera */ }
  }

  let status: string;
  if (!ready || connectionState === ConnectionState.Connecting) status = 'Connecting…';
  else if (connectionState === ConnectionState.Reconnecting || connectionState === ConnectionState.SignalReconnecting) status = 'Reconnecting…';
  else if (connectionState === ConnectionState.Disconnected) status = 'Disconnected';
  else status = participants.length === 1 ? 'Waiting for others to join…' : `${participants.length} in meeting`;

  const columns = participants.length <= 1 ? 1 : 2;
  const tileWidth = (width - 12 * (columns + 1)) / columns;
  const tileHeight = columns === 1 ? tileWidth * 1.2 : tileWidth * 1.3;

  return (
    <View style={styles.screen}>
      <View style={styles.topBar}>
        <Text style={styles.title} numberOfLines={1}>{title}</Text>
        <Text style={styles.status}>{status}</Text>
        <Text style={styles.secure}>🔒 Private meeting room · phone numbers stay private</Text>
      </View>

      <ScrollView contentContainerStyle={styles.grid}>
        {participants.map((participant) => {
          const trackRef = cameraTracks.find((t) => t.participant.identity === participant.identity && !t.publication.isMuted);
          return (
            <ParticipantTile
              key={participant.identity}
              participant={participant}
              trackRef={trackRef}
              mirror={participant.isLocal && facing === 'user'}
              style={{ width: tileWidth, height: tileHeight }}
            />
          );
        })}
      </ScrollView>

      <View style={styles.controls}>
        <ControlButton label={isMicrophoneEnabled ? 'Mute' : 'Unmute'} glyph={isMicrophoneEnabled ? '🎤' : '🔇'} active={!isMicrophoneEnabled} onPress={() => void localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled)} />
        <ControlButton label={isCameraEnabled ? 'Camera off' : 'Camera on'} glyph={isCameraEnabled ? '📷' : '🚫'} active={!isCameraEnabled} onPress={() => void localParticipant.setCameraEnabled(!isCameraEnabled)} />
        <ControlButton label="Flip" glyph="🔄" onPress={flipCamera} disabled={!isCameraEnabled} />
        <ControlButton label={speakerOn ? 'Speaker' : 'Earpiece'} glyph={speakerOn ? '🔊' : '🔈'} active={speakerOn} onPress={() => setSpeakerOn((v) => !v)} />
        <ControlButton label="Leave" glyph="📞" danger onPress={onLeave} />
      </View>
      {isHost && (
        <View style={styles.hostRow}>
          {onInvite && <Pressable accessibilityRole="button" onPress={onInvite} style={styles.hostButton}><Text style={styles.hostText}>＋ Invite</Text></Pressable>}
          {onRing && <Pressable accessibilityRole="button" onPress={onRing} style={styles.hostButton}><Text style={styles.hostText}>🔔 Ring again</Text></Pressable>}
          <Pressable accessibilityRole="button" onPress={onEndForAll} style={[styles.hostButton, styles.endAll]}><Text style={styles.hostText}>End for everyone</Text></Pressable>
        </View>
      )}
    </View>
  );
}

function ParticipantTile({ participant, trackRef, mirror, style }: { participant: Participant; trackRef?: TrackReference; mirror: boolean; style: { width: number; height: number } }) {
  const speaking = useIsSpeaking(participant);
  const name = participant.isLocal ? 'You' : participant.name || 'Guest';
  return (
    <View style={[styles.tile, style, speaking && styles.tileSpeaking]}>
      {trackRef ? (
        <VideoTrack trackRef={trackRef} style={StyleSheet.absoluteFill} objectFit="cover" mirror={mirror} />
      ) : (
        <View style={styles.tileAvatar}><Text style={styles.tileInitials}>{initialsFor(participant.name || '')}</Text></View>
      )}
      <View style={styles.nameTag}>
        <Text style={styles.nameText} numberOfLines={1}>{participant.isMicrophoneEnabled ? '' : '🔇 '}{name}</Text>
      </View>
    </View>
  );
}

function ControlButton({ label, glyph, onPress, active, danger, disabled }: { label: string; glyph: string; onPress: () => void; active?: boolean; danger?: boolean; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled} style={[styles.control, disabled && styles.controlDisabled]}>
      <View style={[styles.controlCircle, active && styles.controlActive, danger && styles.controlDanger]}><Text style={styles.controlGlyph}>{glyph}</Text></View>
      <Text style={styles.controlLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0b1f17', paddingTop: 48 },
  topBar: { alignItems: 'center', paddingHorizontal: 20, paddingBottom: 10 },
  title: { color: '#fff', fontSize: 20, fontWeight: '800' },
  status: { color: '#d6e6dc', fontSize: 14, marginTop: 4 },
  secure: { color: '#a9c4b6', fontSize: 11, marginTop: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, padding: 12 },
  tile: { borderRadius: 14, overflow: 'hidden', backgroundColor: '#1d3a2e', borderWidth: 2, borderColor: 'transparent' },
  tileSpeaking: { borderColor: '#4ade80' },
  tileAvatar: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tileInitials: { color: '#fff', fontSize: 34, fontWeight: '800' },
  nameTag: { position: 'absolute', left: 8, bottom: 8, right: 8, flexDirection: 'row' },
  nameText: { color: '#fff', fontSize: 12, fontWeight: '700', backgroundColor: 'rgba(0,0,0,0.45)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, overflow: 'hidden' },
  controls: { flexDirection: 'row', justifyContent: 'space-evenly', paddingHorizontal: 8, paddingTop: 10 },
  control: { alignItems: 'center', width: 68 },
  controlDisabled: { opacity: 0.4 },
  controlCircle: { width: 54, height: 54, borderRadius: 27, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  controlActive: { backgroundColor: 'rgba(255,255,255,0.45)' },
  controlDanger: { backgroundColor: '#e0403a' },
  controlGlyph: { fontSize: 22 },
  controlLabel: { color: '#e8f1ec', fontSize: 12, marginTop: 6 },
  hostRow: { flexDirection: 'row', justifyContent: 'center', gap: 12, paddingVertical: 14 },
  hostButton: { backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 20, paddingVertical: 10, paddingHorizontal: 16 },
  endAll: { backgroundColor: '#b42318' },
  hostText: { color: '#fff', fontWeight: '700' },
});
