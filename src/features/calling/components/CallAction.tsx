import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { router } from 'expo-router';
import { startCall } from '../services/callService';
import type { CallType } from '../types/call';
import { errorMessage } from '../../../lib/errors';
import { ensureCallPermissions } from '../callPermissions';

export default function CallAction({ conversationId, receiverId, callType }: { conversationId: string; receiverId: string; callType: CallType }) {
  const [busy, setBusy] = useState(false);
  async function start() {
    if (busy) return;
    setBusy(true);
    try {
      if (!(await ensureCallPermissions(callType))) return;
      const call = await startCall(conversationId, receiverId, callType);
      router.push({ pathname: '/(app)/calling/[callId]', params: { callId: call.id } });
    } catch (error) {
      Alert.alert('Call could not start', errorMessage(error, 'Please try again.'));
    } finally {
      setBusy(false);
    }
  }
  return <Pressable accessibilityRole="button" accessibilityLabel={callType === 'audio' ? 'Start audio call' : 'Start video call'} disabled={busy} onPress={start} style={styles.button}>{busy ? <ActivityIndicator size="small" color={ICON_COLOR} /> : <SymbolView name={callType === 'audio' ? { ios: 'phone.fill', android: 'call', web: 'call' } : { ios: 'video.fill', android: 'videocam', web: 'videocam' }} size={24} tintColor={ICON_COLOR} />}</Pressable>;
}
const ICON_COLOR = '#205744';
const styles = StyleSheet.create({ button: { paddingHorizontal: 8, paddingVertical: 8, minWidth: 40, alignItems: 'center', justifyContent: 'center' } });
