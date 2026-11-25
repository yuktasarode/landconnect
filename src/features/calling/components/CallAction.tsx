import { useState } from 'react';
import { Alert, Pressable, Text, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { startCall } from '../services/callService';
import type { CallType } from '../types/call';
import { errorMessage } from '../../../lib/errors';

export default function CallAction({ conversationId, receiverId, callType }: { conversationId: string; receiverId: string; callType: CallType }) {
  const [busy, setBusy] = useState(false);
  async function start() {
    if (busy) return;
    setBusy(true);
    try {
      const call = await startCall(conversationId, receiverId, callType);
      router.push({ pathname: '/(app)/calling/[callId]', params: { callId: call.id } });
    } catch (error) {
      Alert.alert('Call could not start', errorMessage(error, 'Please try again.'));
    } finally {
      setBusy(false);
    }
  }
  return <Pressable accessibilityRole="button" accessibilityLabel={callType === 'audio' ? 'Start audio call' : 'Start video call'} disabled={busy} onPress={start} style={styles.button}><Text style={styles.text}>{busy ? 'Starting…' : callType === 'audio' ? '☎' : '▣'}</Text></Pressable>;
}
const styles = StyleSheet.create({ button: { paddingHorizontal: 5, paddingVertical: 8 }, text: { color: '#205744', fontSize: 20, fontWeight: '700' } });
