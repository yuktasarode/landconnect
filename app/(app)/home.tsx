import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '../../src/features/auth/AuthProvider';
import { signOut } from '../../src/features/auth/authService';
import PropertyCard from '../../src/features/marketplace/components/PropertyCard';
import { listProperties } from '../../src/features/marketplace/services/propertyService';
import type { PropertyListing } from '../../src/features/marketplace/types';


export default function DiscoverScreen() {
  const { profile } = useAuth();
  const [properties, setProperties] = useState<PropertyListing[]>([]);
  const [search, setSearch] = useState('');
  const [type, setType] = useState('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try { setError(''); setProperties(await listProperties({ search, propertyType: type })); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not load listings.'); }
    finally { setLoading(false); setRefreshing(false); }
  }, [search, type]);
  useEffect(() => { load(); }, [load]);
  async function logout() {
    try { await signOut(); router.replace('/(auth)/login'); }
    catch (e) { Alert.alert('Logout failed', e instanceof Error ? e.message : 'Unable to log out'); }
  }
  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <View><Text style={styles.brand}>LandConnect</Text><Text style={styles.greeting}>Hello, {profile?.full_name?.split(' ')[0] ?? 'there'}</Text></View>
        <View style={{ flexDirection: 'row', gap: 8 }}><Pressable onPress={() => router.push('/(app)/messages')} style={styles.headerButton}><Text style={styles.headerButtonText}>Messages</Text></Pressable><Pressable onPress={() => router.push('/(app)/my-listings')} style={styles.headerButton}><Text style={styles.headerButtonText}>My listings</Text></Pressable><Pressable onPress={() => router.push('/(app)/profile')} style={styles.headerButton}><Text style={styles.headerButtonText}>Profile</Text></Pressable></View>
      </View>
      <TextInput value={search} onChangeText={setSearch} placeholder="Search by title or location" style={styles.search} returnKeyType="search" />
      <View style={styles.filters}>
        {['all', 'land', 'residential', 'commercial', 'agricultural'].map((item) => (
          <Pressable key={item} onPress={() => setType(item)} style={[styles.filter, type === item && styles.filterActive]}><Text style={[styles.filterText, type === item && styles.filterTextActive]}>{item === 'all' ? 'All' : item[0].toUpperCase() + item.slice(1)}</Text></Pressable>
        ))}
      </View>
      {loading ? <View style={styles.center}><ActivityIndicator size="large" /><Text style={styles.muted}>Loading properties…</Text></View> : error ? <View style={styles.center}><Text style={styles.error}>{error}</Text><Pressable onPress={load}><Text style={styles.retry}>Try again</Text></Pressable></View> :
        <FlatList data={properties} keyExtractor={(item) => item.id} renderItem={({ item }) => <PropertyCard property={item} onPress={() => router.push({ pathname: '/(app)/property/[id]', params: { id: item.id } })} />} contentContainerStyle={properties.length ? styles.list : styles.emptyList} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />} ListEmptyComponent={<View style={styles.center}><Text style={styles.emptyTitle}>No properties found</Text><Text style={styles.muted}>Try a different search or filter.</Text></View>} />}
      <View style={styles.bottomBar}>
        <Pressable onPress={() => router.replace('/(app)/home')} style={styles.bottomItem}><Text style={styles.bottomActive}>Discover</Text></Pressable>
        {(profile?.role === 'seller' || profile?.role === 'broker') && <Pressable onPress={() => router.push('/(app)/create-listing')} style={styles.addButton}><Text style={styles.addButtonText}>＋ Sell property</Text></Pressable>}
        <Pressable onPress={() => router.push('/(app)/my-listings')} style={styles.bottomItem}><Text style={styles.bottomText}>My listings</Text></Pressable>
        <Pressable onPress={() => router.push('/(app)/profile')} style={styles.bottomItem}><Text style={styles.bottomText}>Profile</Text></Pressable><Pressable onPress={logout} style={styles.bottomItem}><Text style={styles.bottomText}>Log out</Text></Pressable>
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f6f8f7', paddingTop: 10 }, header: { paddingHorizontal: 18, paddingBottom: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, brand: { fontSize: 24, fontWeight: '800', color: '#174b3d' }, greeting: { marginTop: 3, color: '#6c7882' }, headerButton: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 9, backgroundColor: '#e8f2ed' }, headerButtonText: { color: '#205744', fontWeight: '700' }, search: { marginHorizontal: 16, padding: 13, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e0e5e8', borderRadius: 10, marginBottom: 10 }, filters: { flexDirection: 'row', gap: 7, paddingHorizontal: 16, paddingBottom: 12 }, filter: { borderRadius: 18, borderWidth: 1, borderColor: '#d6dedb', paddingHorizontal: 10, paddingVertical: 7, backgroundColor: '#fff' }, filterActive: { backgroundColor: '#1f5d46', borderColor: '#1f5d46' }, filterText: { color: '#50605b', fontSize: 12 }, filterTextActive: { color: '#fff', fontWeight: '700' }, list: { paddingHorizontal: 16, paddingBottom: 110 }, emptyList: { flexGrow: 1, paddingHorizontal: 16, paddingBottom: 110 }, center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 }, muted: { color: '#75818b' }, error: { color: '#b42318', textAlign: 'center', paddingHorizontal: 20 }, retry: { color: '#1f5d46', fontWeight: '700' }, emptyTitle: { fontWeight: '700', fontSize: 18, color: '#29343c' }, bottomBar: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: '#fff', borderTopWidth: 1, borderColor: '#e4e8e9', paddingHorizontal: 8, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' }, bottomItem: { paddingVertical: 6, paddingHorizontal: 4 }, bottomText: { fontSize: 11, color: '#6a747d' }, bottomActive: { fontSize: 11, color: '#1f5d46', fontWeight: '800' }, addButton: { backgroundColor: '#1f5d46', paddingVertical: 10, paddingHorizontal: 13, borderRadius: 9 }, addButtonText: { color: '#fff', fontWeight: '700', fontSize: 12 },
});
