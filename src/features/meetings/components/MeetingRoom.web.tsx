import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { MeetingRoomProps } from './MeetingRoom';

/** Native WebRTC is not bundled for web; meeting rooms run in the iOS/Android app. */
export default function MeetingRoom({ title, onLeave }: MeetingRoomProps) {
  return (
    <View style={styles.screen}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.note}>Meeting rooms are available in the LandConnect mobile app.</Text>
      <Pressable accessibilityRole="button" onPress={onLeave} style={styles.button}><Text style={styles.buttonText}>Leave</Text></Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0b1f17', alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 },
  title: { color: '#fff', fontSize: 22, fontWeight: '800', textAlign: 'center' },
  note: { color: '#d2ded8', textAlign: 'center' },
  button: { backgroundColor: '#e0403a', borderRadius: 12, paddingVertical: 14, paddingHorizontal: 28 },
  buttonText: { color: '#fff', fontWeight: '800' },
});
