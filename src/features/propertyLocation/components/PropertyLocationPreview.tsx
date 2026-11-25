import { useMemo } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import type { PropertyCoordinates } from '../locationUtils';
import { buildMapsUrl, formatCoordinates, hasValidCoordinates } from '../locationUtils';
import PropertyMap from './PropertyMap';

type Props = { coordinates: PropertyCoordinates; address: string; propertyId?: string; title?: string };

/** Location section of a property: an embedded map pin when coordinates exist, otherwise a text fallback. */
export default function PropertyLocationPreview({ coordinates, address, propertyId, title }: Props) {
  const coords = formatCoordinates(coordinates);
  const url = buildMapsUrl(coordinates);
  const { latitude, longitude } = coordinates;
  const point = useMemo(() => {
    const location = { latitude, longitude };
    return hasValidCoordinates(location) ? location : null;
  }, [latitude, longitude]);
  const markers = useMemo(
    () => (point ? [{ id: propertyId ?? 'property', label: title || 'Property', ...point }] : []),
    [point, propertyId, title],
  );

  return <View style={styles.card}>
    <Text style={styles.title}>Location</Text>
    <Text style={styles.address}>{address || 'Location not provided'}</Text>
    {point ? (
      <>
        <PropertyMap style={styles.map} markers={markers} center={point} zoom={14} interactive={false} testID="property-location-map" />
        <Text style={styles.coords}>Coordinates: {coords}</Text>
      </>
    ) : <Text style={styles.fallback}>Map coordinates are unavailable for this listing.</Text>}
    {point && (
      <View style={styles.row}>
        {propertyId && <Pressable style={styles.button} onPress={() => router.push({ pathname: '/(app)/map', params: { focus: propertyId } })}><Text style={styles.buttonText}>View on map</Text></Pressable>}
        {url && <Pressable style={styles.secondary} onPress={() => Linking.openURL(url)}><Text style={styles.secondaryText}>Directions</Text></Pressable>}
      </View>
    )}
  </View>;
}
const styles = StyleSheet.create({
  card: { marginTop: 20, backgroundColor: '#f3f7f4', borderRadius: 12, padding: 14 },
  title: { fontSize: 16, fontWeight: '800', color: '#244c39', marginBottom: 8 },
  address: { color: '#4d5b54', lineHeight: 20 },
  map: { height: 180, borderRadius: 10, marginTop: 10 },
  coords: { color: '#728078', marginTop: 6, fontSize: 12 },
  fallback: { color: '#728078', marginTop: 6, fontSize: 12 },
  row: { flexDirection: 'row', gap: 10, marginTop: 12 },
  button: { backgroundColor: '#205744', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 8 },
  buttonText: { color: '#fff', fontWeight: '700' },
  secondary: { borderWidth: 1, borderColor: '#205744', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 8 },
  secondaryText: { color: '#205744', fontWeight: '700' },
});
