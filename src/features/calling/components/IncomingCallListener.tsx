import { useEffect, useRef } from 'react';
import { router } from 'expo-router';
import { useAuth } from '../../auth/AuthProvider';
import { reconcileActiveCalls, subscribeToIncomingCalls } from '../services/callService';
import type { CallRecord } from '../types/call';

/**
 * Listens for calls addressed to the signed-in user and opens the full-screen
 * incoming-call screen (Accept / Decline live there, WhatsApp-style).
 */
export default function IncomingCallListener() {
  const { user } = useAuth();
  const handled = useRef(new Set<string>());

  useEffect(() => {
    if (!user?.id) return;
    let alive = true;
    const show = (call: CallRecord) => {
      if (!alive || handled.current.has(call.id) || call.status !== 'ringing') return;
      handled.current.add(call.id);
      router.push({ pathname: '/(app)/calling/[callId]', params: { callId: call.id } });
    };
    const unsubscribe = subscribeToIncomingCalls(user.id, show);
    // Close calls left over from a previous session and surface a call that is ringing right now.
    void reconcileActiveCalls(user.id).then((incoming) => incoming.forEach(show));
    return () => { alive = false; unsubscribe(); };
  }, [user?.id]);

  return null;
}
