import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '../../src/features/auth/AuthProvider';
import { canSell } from '../../src/features/auth/permissions';
import AccessNotice from '../../src/components/access-notice';
import PropertyCard from '../../src/features/marketplace/components/PropertyCard';
import {
  listMyProperties,
  setPropertyStatus,
} from '../../src/features/marketplace/services/propertyService';
import type { PropertyListing } from '../../src/features/marketplace/types';
import Screen from '../../src/components/screen';


export default function MyListingsScreen() {
  const { user, profile } = useAuth();
  const isBuyer = profile?.role === 'buyer';
  const [items, setItems] = useState<PropertyListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');


  const load = useCallback(async () => {
    if (!user || isBuyer) return;
    try {
      setError('');
      setItems(await listMyProperties(user.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load your listings');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user, isBuyer]);
  useEffect(() => { load(); }, [load]);


  function changeStatus(item: PropertyListing) {
    const next = item.status === 'active' ? 'inactive' : 'active';
    Alert.alert(
      `${next === 'active' ? 'Reactivate' : 'Pause'} listing?`,
      `This listing will be ${next === 'active' ? 'visible' : 'hidden'} in Discover.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm',
          onPress: async () => {
            try {
              await setPropertyStatus(item.id, next);
              await load();
            } catch (e) {
              Alert.alert('Update failed', e instanceof Error ? e.message : 'Please try again');
            }
          },
        },
      ],
    );
  }


  if (profile && !canSell(profile.role)) {
    return <AccessNotice title="Listings are for sellers and brokers" message="Your buyer account can browse Discover and contact owners." actions={[{ label: 'Back to Discover', onPress: () => router.replace('/(app)/home') }]} />;
  }

  return (
    <Screen>
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()}><Text style={styles.link}>‹ Discover</Text></Pressable>
        <Text style={styles.title}>My listings</Text>
        <Pressable onPress={() => router.push('/(app)/create-listing')} style={styles.add}><Text style={styles.addText}>＋ Create</Text></Pressable>
      </View>
      {loading ? (
        <View style={styles.center}><ActivityIndicator size="large" /></View>
      ) : error ? (
        <View style={styles.center}><Text style={styles.error}>{error}</Text><Pressable onPress={load}><Text style={styles.link}>Try again</Text></Pressable></View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={items.length ? styles.list : styles.empty}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={styles.emptyTitle}>You haven't listed a property yet</Text>
              <Text style={styles.muted}>Create your first listing to reach buyers.</Text>
              <Pressable onPress={() => router.push('/(app)/create-listing')} style={styles.create}><Text style={styles.addText}>Create listing</Text></Pressable>
            </View>
          }
          renderItem={({ item }) => (
            <View>
              <PropertyCard property={item} onPress={() => router.push({ pathname: '/(app)/property/[id]', params: { id: item.id } })} />
              <View style={styles.row}>
                <Text style={styles.status}>Status: {item.status}</Text>
                {item.status !== 'sold' && <Pressable onPress={() => changeStatus(item)} style={styles.statusButton}><Text style={styles.statusButtonText}>{item.status === 'active' ? 'Pause' : 'Activate'}</Text></Pressable>}
                <Pressable onPress={() => router.push({ pathname: '/(app)/edit-listing/[id]', params: { id: item.id } })} style={styles.statusButton}><Text style={styles.statusButtonText}>Edit</Text></Pressable>
              </View>
            </View>
          )}
        />
      )}
    </View>
    </Screen>
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f6f8f7' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16 },
  title: { fontSize: 21, fontWeight: '800', color: '#174b3d' },
  link: { color: '#205c43', fontWeight: '700' },
  add: { backgroundColor: '#1e5a43', borderRadius: 8, padding: 10 },
  addText: { color: '#fff', fontWeight: '700' },
  list: { padding: 16, paddingBottom: 30 },
  empty: { flexGrow: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 20 },
  emptyTitle: { fontWeight: '800', fontSize: 18, textAlign: 'center', color: '#2c393f' },
  muted: { color: '#718089', textAlign: 'center' },
  create: { backgroundColor: '#1e5a43', borderRadius: 8, padding: 12, marginTop: 10 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: -8, marginBottom: 14 },
  status: { fontSize: 12, color: '#65727b' },
  statusButton: { borderColor: '#cbd7d0', borderWidth: 1, borderRadius: 7, paddingHorizontal: 12, paddingVertical: 7, backgroundColor: '#fff' },
  statusButtonText: { color: '#27563f', fontWeight: '700', fontSize: 12 },
  error: { color: '#b42318' },
});
