import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { getCall, requestCallToken, transitionCall } from '../../../src/features/calling/services/callService';
import { useAuth } from '../../../src/features/auth/AuthProvider';
import type { CallRecord } from '../../../src/features/calling/types/call';

export default function CallingScreen() {
  const { callId } = useLocalSearchParams<{ callId: string }>();
  const { user } = useAuth();
  const [call, setCall] = useState<CallRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [credentialsReady, setCredentialsReady] = useState(false);
  useEffect(() => {
    if (!callId) return;
    getCall(callId).then(setCall).catch(e => Alert.alert('Call unavailable', e instanceof Error ? e.message : 'Unable to load call')).finally(() => setLoading(false));
  }, [callId]);
  async function accept() {
    if (!call || joining) return;
    setJoining(true);
    try {
      const accepted = await transitionCall(call.id, 'accept');
      setCall(accepted);
      await requestCallToken(call.id);
      setCredentialsReady(true);
      Alert.alert('Calling setup', 'Call lifecycle and access token are ready. Complete the LiveKit native media connection after installing the compatible SDK and rebuilding the development client.');
    } catch (e) { Alert.alert('Unable to join', e instanceof Error ? e.message : 'Call failed'); }
    finally { setJoining(false); }
  }
  async function finish(action: 'cancel' | 'reject' | 'end') {
    if (!call) return;
    try { await transitionCall(call.id, action); router.back(); }
    catch (e) { Alert.alert('Unable to end call', e instanceof Error ? e.message : 'Please try again'); }
  }
  if (loading) return <View style={styles.center}><ActivityIndicator size="large" /></View>;
  if (!call) return <View style={styles.center}><Text>Call not found.</Text><Pressable onPress={() => router.back()}><Text style={styles.link}>Back</Text></Pressable></View>;
  const isReceiver = user?.id === call.receiver_id;
  return <View style={styles.screen}><Text style={styles.title}>{call.call_type === 'video' ? 'Video call' : 'Audio call'}</Text><Text style={styles.status}>{call.status}</Text><Text style={styles.note}>Call lifecycle is connected to Supabase. Live media rendering is not included in this patch and requires the LiveKit native SDK/development build.</Text>
    {isReceiver && call.status === 'ringing' && <Pressable style={styles.primary} onPress={accept} disabled={joining}><Text style={styles.primaryText}>{joining ? 'Joining…' : 'Accept'}</Text></Pressable>}
    {user?.id === call.caller_id && call.status === 'ringing' && <Pressable style={styles.secondary} onPress={() => finish('cancel')}><Text style={styles.secondaryText}>Cancel call</Text></Pressable>}
    {call.status === 'accepted' && <Pressable style={styles.primary} onPress={() => finish('end')}><Text style={styles.primaryText}>Hang up</Text></Pressable>}
    {!credentialsReady && call.status === 'ringing' && !isReceiver && <Text style={styles.note}>Waiting for the other participant to answer.</Text>}
    <Pressable onPress={() => router.back()}><Text style={styles.link}>Return</Text></Pressable>
  </View>;
}
const styles = StyleSheet.create({ screen: { flex: 1, backgroundColor: '#10251d', alignItems: 'center', justifyContent: 'center', padding: 24, gap: 18 }, center: { flex: 1, alignItems: 'center', justifyContent: 'center' }, title: { color: '#fff', fontSize: 26, fontWeight: '800' }, status: { color: '#d6e6dc', fontSize: 17, textTransform: 'capitalize' }, note: { color: '#d2ded8', textAlign: 'center', lineHeight: 22 }, primary: { backgroundColor: '#4b9d78', borderRadius: 12, padding: 16, minWidth: 180, alignItems: 'center' }, primaryText: { color: '#fff', fontWeight: '800' }, secondary: { backgroundColor: '#fff', borderRadius: 12, padding: 16, minWidth: 180, alignItems: 'center' }, secondaryText: { color: '#1c3529', fontWeight: '800' }, link: { color: '#b9d9c8', marginTop: 8 } });
