import { useEffect, useRef } from 'react';
import { Alert } from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '../../auth/AuthProvider';
import { subscribeToIncomingCalls, transitionCall } from '../services/callService';
import type { CallRecord } from '../types/call';

export default function IncomingCallListener() {
  const { user } = useAuth();
  const handled = useRef(new Set<string>());
  useEffect(() => {
    if (!user?.id) return;
    return subscribeToIncomingCalls(user.id, (call: CallRecord) => {
      if (handled.current.has(call.id)) return;
      handled.current.add(call.id);
      Alert.alert(call.call_type === 'video' ? 'Incoming video call' : 'Incoming audio call', 'Someone is calling you.', [
        { text: 'Decline', style: 'cancel', onPress: () => { void transitionCall(call.id, 'reject').catch(() => {}); } },
        { text: 'Accept', onPress: () => { void transitionCall(call.id, 'accept').then(() => router.push({ pathname: '/(app)/calling/[callId]', params: { callId: call.id } })).catch(() => Alert.alert('Call unavailable', 'This call may have ended.')); } },
      ]);
    });
  }, [user?.id]);
  return null;
}
