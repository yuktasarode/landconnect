import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { PropertyListing } from '../types';
import ListedByBadge from './ListedByBadge';

export default function PropertyCard({ property, onPress }: { property: PropertyListing; onPress: () => void }) {
  const cover = property.property_images?.slice().sort((a, b) => a.sort_order - b.sort_order)[0]?.public_url;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.card}>
      {cover ? <Image source={{ uri: cover }} style={styles.image} /> : <View style={[styles.image, styles.placeholder]}><Text style={styles.placeholderText}>LandConnect</Text></View>}
      <View style={styles.content}>
        <Text style={styles.price}>₹ {property.price.toLocaleString('en-IN')}</Text>
        <Text style={styles.title} numberOfLines={2}>{property.title}</Text>
        <Text style={styles.meta}>{property.area.toLocaleString('en-IN')} {property.area_unit} · {property.location}</Text>
        <View style={styles.footer}>
          <Text style={styles.type}>{property.property_type.replace('_', ' ').toUpperCase()}</Text>
          <ListedByBadge listedBy={property.listed_by} />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: '#e4e7eb', overflow: 'hidden', marginBottom: 14 },
  image: { width: '100%', height: 190, backgroundColor: '#e8eef2' },
  placeholder: { alignItems: 'center', justifyContent: 'center' },
  placeholderText: { color: '#82909c', fontSize: 18, fontWeight: '600' },
  content: { padding: 14, gap: 6 },
  price: { color: '#173e35', fontWeight: '800', fontSize: 21 },
  title: { fontSize: 17, fontWeight: '700', color: '#18212b' },
  meta: { color: '#687582', fontSize: 13 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 },
  type: { color: '#386b59', fontSize: 11, fontWeight: '700' },
});
