import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '../../src/features/auth/AuthProvider';
import { signOut } from '../../src/features/auth/authService';
import { canSell, roleLabel } from '../../src/features/auth/permissions';
import Screen from '../../src/components/screen';

export default function ProfileScreen() {
  const { user, profile, loading } = useAuth();
  const [busy, setBusy] = useState(false);
  async function logout() {
    if (busy) return;
    setBusy(true);
    try { await signOut(); router.replace('/(auth)/login'); }
    catch (error) { Alert.alert('Logout failed', error instanceof Error ? error.message : 'Unable to log out'); }
    finally { setBusy(false); }
  }
  if (loading) return <View style={styles.center}><ActivityIndicator size="large" /></View>;
  return <Screen><ScrollView contentContainerStyle={styles.screen}>
    <Pressable onPress={() => router.back()}><Text style={styles.back}>‹ Discover</Text></Pressable>
    <View style={styles.avatar}><Text style={styles.avatarText}>{(profile?.full_name?.trim()?.[0] || user?.email?.[0] || 'U').toUpperCase()}</Text></View>
    <Text style={styles.name}>{profile?.full_name || 'LandConnect user'}</Text>
    <Text style={styles.email}>{user?.email || 'No email available'}</Text>
    <View style={styles.card}><Text style={styles.label}>Account role</Text><Text style={styles.value}>{profile ? roleLabel(profile.role) : 'Not available'}</Text><Text style={styles.label}>User ID</Text><Text selectable style={styles.value}>{user?.id || '—'}</Text></View>
    {canSell(profile?.role) && <Pressable onPress={() => router.push('/(app)/my-listings')} style={styles.action}><Text style={styles.actionText}>My listings</Text></Pressable>}
    <Pressable onPress={() => router.push('/(app)/messages')} style={styles.action}><Text style={styles.actionText}>Messages</Text></Pressable>
    <Pressable onPress={logout} disabled={busy} style={styles.logout}><Text style={styles.logoutText}>{busy ? 'Logging out…' : 'Log out'}</Text></Pressable>
  </ScrollView></Screen>;
}
const styles = StyleSheet.create({ screen: { flexGrow: 1, backgroundColor: '#f6f8f7', padding: 20, paddingBottom: 32, alignItems: 'center' }, center: { flex: 1, justifyContent: 'center', alignItems: 'center' }, back: { alignSelf: 'flex-start', color: '#205c43', fontWeight: '700' }, avatar: { width: 90, height: 90, borderRadius: 45, backgroundColor: '#dcebe3', alignItems: 'center', justifyContent: 'center', marginTop: 38 }, avatarText: { fontSize: 32, fontWeight: '800', color: '#205744' }, name: { marginTop: 16, fontSize: 22, fontWeight: '800', color: '#1d3328' }, email: { color: '#738079', marginTop: 5 }, card: { width: '100%', padding: 18, backgroundColor: '#fff', borderRadius: 14, marginTop: 28, gap: 8 }, label: { color: '#7a8780', fontSize: 12, marginTop: 6 }, value: { color: '#25382d', fontWeight: '700' }, action: { width: '100%', backgroundColor: '#fff', padding: 16, borderRadius: 10, marginTop: 12 }, actionText: { color: '#205744', fontWeight: '700' }, logout: { width: '100%', padding: 16, borderRadius: 10, backgroundColor: '#fff0ef', marginTop: 24, alignItems: 'center' }, logoutText: { color: '#b42318', fontWeight: '800' } });
