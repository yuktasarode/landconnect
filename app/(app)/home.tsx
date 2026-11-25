import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { Href } from 'expo-router';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../src/features/auth/AuthProvider';
import { canSell, roleLabel } from '../../src/features/auth/permissions';
import { errorMessage } from '../../src/lib/errors';
import { signOut } from '../../src/features/auth/authService';
import PropertyCard from '../../src/features/marketplace/components/PropertyCard';
import { listProperties } from '../../src/features/marketplace/services/propertyService';
import type { PropertyListing } from '../../src/features/marketplace/types';
import Screen from '../../src/components/screen';
import { SymbolView } from 'expo-symbols';


export default function DiscoverScreen() {
  const { profile } = useAuth();
  const [properties, setProperties] = useState<PropertyListing[]>([]);
  const [search, setSearch] = useState('');
  const [type, setType] = useState('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const load = useCallback(async () => {
    try { setError(''); setProperties(await listProperties({ search, propertyType: type })); }
    catch (e) { setError(errorMessage(e, 'Could not load listings.')); }
    finally { setLoading(false); setRefreshing(false); }
  }, [search, type]);
  useEffect(() => { load(); }, [load]);
  function go(href: Href) {
    setMenuOpen(false);
    router.push(href);
  }
  async function logout() {
    setMenuOpen(false);
    try { await signOut(); router.replace('/(auth)/login'); }
    catch (e) { Alert.alert('Logout failed', e instanceof Error ? e.message : 'Unable to log out'); }
  }
  return (
    <Screen>
    <View style={styles.screen}>
      <View style={styles.header}>
        <View style={styles.headerText}><Text style={styles.brand}>LandConnect</Text><Text style={styles.greeting} numberOfLines={1}>Hello, {profile?.full_name?.split(' ')[0] ?? 'there'}{profile ? ` · ${roleLabel(profile.role)}` : ''}</Text></View>
        <Pressable onPress={() => router.push('/(app)/map')} style={[styles.menuButton, styles.mapButton]} accessibilityRole="button" accessibilityLabel="Open map" hitSlop={8}>
          <SymbolView name={{ ios: 'map.fill', android: 'map', web: 'map' }} size={22} tintColor="#205744" />
        </Pressable>
        <Pressable onPress={() => setMenuOpen(true)} style={styles.menuButton} accessibilityRole="button" accessibilityLabel="Open menu" hitSlop={8}>
          <View style={styles.menuBar} /><View style={styles.menuBar} /><View style={styles.menuBar} />
        </Pressable>
      </View>
      <Modal visible={menuOpen} transparent statusBarTranslucent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <Pressable style={[styles.backdrop, { paddingTop: insets.top + 64 }]} onPress={() => setMenuOpen(false)} accessibilityLabel="Close menu">
          <View style={styles.menu}>
            <Pressable onPress={() => go('/(app)/messages')} style={styles.menuItem}><Text style={styles.menuItemText}>Messages</Text></Pressable>
            <Pressable onPress={() => go('/(app)/map')} style={styles.menuItem}><Text style={styles.menuItemText}>Map view</Text></Pressable>
            <Pressable onPress={() => go('/(app)/meetings')} style={styles.menuItem}><Text style={styles.menuItemText}>Meeting rooms</Text></Pressable>
            {canSell(profile?.role) && <Pressable onPress={() => go('/(app)/my-listings')} style={styles.menuItem}><Text style={styles.menuItemText}>My listings</Text></Pressable>}
            <Pressable onPress={() => go('/(app)/profile')} style={styles.menuItem}><Text style={styles.menuItemText}>Profile</Text></Pressable>
            <View style={styles.menuDivider} />
            <Pressable onPress={logout} style={styles.menuItem}><Text style={[styles.menuItemText, styles.logoutText]}>Log out</Text></Pressable>
          </View>
        </Pressable>
      </Modal>
      <TextInput value={search} onChangeText={setSearch} placeholder="Search by title or location" placeholderTextColor="#8a949c" style={styles.search} returnKeyType="search" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filtersScroll} contentContainerStyle={styles.filters}>
        {['all', 'land', 'residential', 'commercial', 'agricultural'].map((item) => (
          <Pressable key={item} onPress={() => setType(item)} style={[styles.filter, type === item && styles.filterActive]}><Text style={[styles.filterText, type === item && styles.filterTextActive]}>{item === 'all' ? 'All' : item[0].toUpperCase() + item.slice(1)}</Text></Pressable>
        ))}
      </ScrollView>
      {loading ? <View style={styles.center}><ActivityIndicator size="large" /><Text style={styles.muted}>Loading properties…</Text></View> : error ? <View style={styles.center}><Text style={styles.error}>{error}</Text><Pressable onPress={load}><Text style={styles.retry}>Try again</Text></Pressable></View> :
        <FlatList data={properties} keyExtractor={(item) => item.id} renderItem={({ item }) => <PropertyCard property={item} onPress={() => router.push({ pathname: '/(app)/property/[id]', params: { id: item.id } })} />} contentContainerStyle={properties.length ? styles.list : styles.emptyList} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />} ListEmptyComponent={<View style={styles.center}><Text style={styles.emptyTitle}>No properties found</Text><Text style={styles.muted}>Try a different search or filter.</Text></View>} />}
      {canSell(profile?.role) && (
        <Pressable onPress={() => router.push('/(app)/create-listing')} style={styles.addButton} accessibilityRole="button"><Text style={styles.addButtonText}>＋ Sell property</Text></Pressable>
      )}
    </View>
    </Screen>
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f6f8f7', paddingTop: 12 }, header: { paddingHorizontal: 18, paddingBottom: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, brand: { fontSize: 24, fontWeight: '800', color: '#174b3d' }, greeting: { marginTop: 3, color: '#6c7882' }, headerText: { flex: 1, marginRight: 12 }, menuButton: { width: 44, height: 44, borderRadius: 10, backgroundColor: '#e8f2ed', alignItems: 'center', justifyContent: 'center', gap: 4 }, mapButton: { marginRight: 8 }, menuBar: { width: 20, height: 2, borderRadius: 1, backgroundColor: '#205744' }, backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.25)', alignItems: 'flex-end', paddingTop: 64, paddingRight: 16 }, menu: { minWidth: 200, backgroundColor: '#fff', borderRadius: 12, paddingVertical: 6, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 6 }, menuItem: { paddingVertical: 14, paddingHorizontal: 18 }, menuItemText: { fontSize: 16, color: '#1f2a24', fontWeight: '600' }, logoutText: { color: '#b42318' }, menuDivider: { height: 1, backgroundColor: '#e5ebe7', marginVertical: 4 }, search: { marginHorizontal: 16, padding: 13, color: '#1f2a24', backgroundColor: '#fff', borderWidth: 1, borderColor: '#e0e5e8', borderRadius: 10, marginBottom: 10 }, filtersScroll: { flexGrow: 0, flexShrink: 0 }, filters: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingBottom: 12 }, filter: { minHeight: 36, justifyContent: 'center', borderRadius: 18, borderWidth: 1, borderColor: '#d6dedb', paddingHorizontal: 14, paddingVertical: 8, backgroundColor: '#fff' }, filterActive: { backgroundColor: '#1f5d46', borderColor: '#1f5d46' }, filterText: { color: '#50605b', fontSize: 13, lineHeight: 18 }, filterTextActive: { color: '#fff', fontWeight: '700' }, list: { paddingHorizontal: 16, paddingBottom: 110 }, emptyList: { flexGrow: 1, paddingHorizontal: 16, paddingBottom: 110 }, center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 }, muted: { color: '#75818b' }, error: { color: '#b42318', textAlign: 'center', paddingHorizontal: 20 }, retry: { color: '#1f5d46', fontWeight: '700' }, emptyTitle: { fontWeight: '700', fontSize: 18, color: '#29343c' }, addButton: { position: 'absolute', right: 16, bottom: 16, backgroundColor: '#1f5d46', paddingVertical: 14, paddingHorizontal: 18, borderRadius: 28, elevation: 4, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 6, shadowOffset: { width: 0, height: 3 } }, addButtonText: { color: '#fff', fontWeight: '700', fontSize: 14 },
});
