import { StyleSheet, Text, View } from 'react-native';
import type { Message } from '../types/messaging';
export default function MessageBubble({ message, isOwn }: { message: Message; isOwn: boolean }) {
  return <View style={[styles.row, isOwn ? styles.ownRow : styles.otherRow]}><View style={[styles.bubble, isOwn ? styles.own : styles.other]}><Text style={[styles.content, isOwn && styles.ownContent]}>{message.content}</Text><Text style={[styles.time, isOwn && styles.ownTime]}>{new Date(message.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text></View></View>;
}
const styles = StyleSheet.create({ row: { flexDirection: 'row', marginVertical: 5, paddingHorizontal: 12 }, ownRow: { justifyContent: 'flex-end' }, otherRow: { justifyContent: 'flex-start' }, bubble: { maxWidth: '82%', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 15 }, own: { backgroundColor: '#205744', borderBottomRightRadius: 4 }, other: { backgroundColor: '#edf2ef', borderBottomLeftRadius: 4 }, content: { fontSize: 15, color: '#26352d' }, ownContent: { color: '#fff' }, time: { marginTop: 4, fontSize: 10, color: '#79847e', textAlign: 'right' }, ownTime: { color: '#c8ded2' } });
