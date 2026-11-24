import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import type { PropertyCoordinates } from '../locationUtils';
import { buildMapsUrl, formatCoordinates } from '../locationUtils';

export default function PropertyLocationPreview({ coordinates, address }: { coordinates: PropertyCoordinates; address: string }) {
  const coords = formatCoordinates(coordinates);
  const url = buildMapsUrl(coordinates);
  return <View style={styles.card}>
    <Text style={styles.title}>Location</Text>
    <Text style={styles.address}>{address || 'Location not provided'}</Text>
    {coords ? <Text style={styles.coords}>Coordinates: {coords}</Text> : <Text style={styles.fallback}>Map coordinates are unavailable for this listing.</Text>}
    {url && <Pressable style={styles.button} onPress={() => Linking.openURL(url)}><Text style={styles.buttonText}>Open in Maps</Text></Pressable>}
  </View>;
}
const styles = StyleSheet.create({ card: { marginTop: 20, backgroundColor: '#f3f7f4', borderRadius: 12, padding: 14 }, title: { fontSize: 16, fontWeight: '800', color: '#244c39', marginBottom: 8 }, address: { color: '#4d5b54', lineHeight: 20 }, coords: { color: '#728078', marginTop: 6, fontSize: 12 }, fallback: { color: '#728078', marginTop: 6, fontSize: 12 }, button: { alignSelf: 'flex-start', marginTop: 12, backgroundColor: '#205744', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 8 }, buttonText: { color: '#fff', fontWeight: '700' } });
