import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { CallRoomProps } from './CallRoom';

/** Native WebRTC is not bundled for web; calls are supported in the iOS/Android app. */
export default function CallRoom({ peerName, onHangUp }: CallRoomProps) {
  return (
    <View style={styles.screen}>
      <Text style={styles.title}>{peerName || 'Call'}</Text>
      <Text style={styles.note}>Audio and video calls are available in the LandConnect mobile app.</Text>
      <Pressable accessibilityRole="button" onPress={onHangUp} style={styles.button}><Text style={styles.buttonText}>End call</Text></Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0b1f17', alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 },
  title: { color: '#fff', fontSize: 24, fontWeight: '800' },
  note: { color: '#d2ded8', textAlign: 'center' },
  button: { backgroundColor: '#e0403a', borderRadius: 12, paddingVertical: 14, paddingHorizontal: 28 },
  buttonText: { color: '#fff', fontWeight: '800' },
});
