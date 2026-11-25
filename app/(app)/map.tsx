import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Screen from '../../src/components/screen';
import { listProperties } from '../../src/features/marketplace/services/propertyService';
import type { PropertyListing } from '../../src/features/marketplace/types';
import PropertyMap from '../../src/features/propertyLocation/components/PropertyMap';
import { toMapMarkers } from '../../src/features/propertyLocation/mapHtml';
import { errorMessage } from '../../src/lib/errors';

/** Browse active listings geographically. `?focus=<propertyId>` opens centred on one listing. */
export default function MapScreen() {
  const { focus } = useLocalSearchParams<{ focus?: string }>();
  const [properties, setProperties] = useState<PropertyListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(focus ?? null);

  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    listProperties()
      .then((data) => { if (alive) { setError(''); setProperties(data); } })
      .catch((e) => { if (alive) setError(errorMessage(e, 'Could not load listings.')); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [attempt]);
  const retry = () => { setLoading(true); setAttempt((n) => n + 1); };

  const markers = useMemo(() => toMapMarkers(properties), [properties]);
  const focused = useMemo(() => markers.find((m) => m.id === focus) ?? null, [markers, focus]);
  const center = useMemo(() => (focused ? { latitude: focused.latitude, longitude: focused.longitude } : null), [focused]);
  const selected = properties.find((p) => p.id === selectedId) ?? null;
  const unmapped = properties.length - markers.length;
  const cover = selected?.property_images?.slice().sort((a, b) => a.sort_order - b.sort_order)[0];

  return (
    <Screen backgroundColor="#fff">
      <View style={styles.screen}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Back" hitSlop={8}><Text style={styles.back}>‹</Text></Pressable>
          <View style={styles.headText}>
            <Text style={styles.title}>Map</Text>
            <Text style={styles.subtitle} numberOfLines={1}>
              {loading ? 'Loading listings…' : `${markers.length} on map${unmapped > 0 ? ` · ${unmapped} without location` : ''}`}
            </Text>
          </View>
        </View>

        {loading ? (
          <View style={styles.center}><ActivityIndicator size="large" /></View>
        ) : error ? (
          <View style={styles.center}>
            <Text style={styles.error}>{error}</Text>
            <Pressable onPress={retry}><Text style={styles.link}>Try again</Text></Pressable>
          </View>
        ) : (
          <View style={styles.mapWrap}>
            <PropertyMap
              style={StyleSheet.absoluteFill}
              markers={markers}
              center={center}
              zoom={center ? 14 : undefined}
              fitMarkers={!center}
              selectedId={selectedId}
              onMarkerPress={setSelectedId}
              testID="listings-map"
            />
            {!markers.length && (
              <View style={styles.notice} pointerEvents="none"><Text style={styles.noticeText}>No listings have a map location yet.</Text></View>
            )}
            {selected && (
              <Pressable
                style={styles.card}
                accessibilityRole="button"
                onPress={() => router.push({ pathname: '/(app)/property/[id]', params: { id: selected.id } })}
              >
                {cover ? <Image source={{ uri: cover.public_url }} style={styles.thumb} /> : <View style={[styles.thumb, styles.thumbEmpty]} />}
                <View style={styles.cardBody}>
                  <Text style={styles.price}>₹ {selected.price.toLocaleString('en-IN')}</Text>
                  <Text style={styles.cardTitle} numberOfLines={1}>{selected.title}</Text>
                  <Text style={styles.cardMeta} numberOfLines={1}>{selected.location} · {selected.area.toLocaleString('en-IN')} {selected.area_unit}</Text>
                  <Text style={styles.link}>View details ›</Text>
                </View>
                <Pressable onPress={() => setSelectedId(null)} accessibilityRole="button" accessibilityLabel="Close" hitSlop={10} style={styles.close}><Text style={styles.closeText}>✕</Text></Pressable>
              </Pressable>
            )}
          </View>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderColor: '#edf0ef' },
  back: { fontSize: 30, color: '#205744' },
  headText: { flex: 1 },
  title: { fontSize: 18, fontWeight: '800', color: '#174b3d' },
  subtitle: { fontSize: 12, color: '#6c7882', marginTop: 2 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  error: { color: '#b42318', textAlign: 'center', paddingHorizontal: 20 },
  link: { color: '#1f5d46', fontWeight: '700', marginTop: 4 },
  mapWrap: { flex: 1 },
  notice: { position: 'absolute', top: 16, left: 16, right: 16, backgroundColor: 'rgba(255,255,255,0.95)', borderRadius: 10, padding: 12 },
  noticeText: { color: '#4d5b54', textAlign: 'center' },
  card: { position: 'absolute', left: 12, right: 12, bottom: 16, flexDirection: 'row', backgroundColor: '#fff', borderRadius: 14, padding: 10, gap: 12, elevation: 6, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  thumb: { width: 84, height: 84, borderRadius: 10, backgroundColor: '#e6ece9' },
  thumbEmpty: { backgroundColor: '#dfe8e3' },
  cardBody: { flex: 1, justifyContent: 'center' },
  price: { fontSize: 17, fontWeight: '900', color: '#1c5540' },
  cardTitle: { fontSize: 15, fontWeight: '700', color: '#1d2930', marginTop: 2 },
  cardMeta: { fontSize: 12, color: '#66737b', marginTop: 2 },
  close: { position: 'absolute', top: 6, right: 8, padding: 4 },
  closeText: { color: '#7a8680', fontSize: 14 },
});
