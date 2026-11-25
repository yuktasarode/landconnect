import { StyleSheet, Text, View } from 'react-native';
import type { PropertyListing } from '../types';

/** "Listed by Owner" (seller) or "Listed by Broker", so buyers know who they are dealing with. */
export default function ListedByBadge({ listedBy, style }: { listedBy: PropertyListing['listed_by']; style?: object }) {
  if (listedBy !== 'seller' && listedBy !== 'broker') return null;
  const broker = listedBy === 'broker';
  return (
    <View style={[styles.badge, broker ? styles.broker : styles.owner, style]} accessibilityLabel={broker ? 'Listed by broker' : 'Listed by owner'}>
      <Text style={[styles.text, broker ? styles.brokerText : styles.ownerText]}>{broker ? '🤝 Listed by Broker' : '🏷️ Listed by Owner'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { alignSelf: 'flex-start', borderRadius: 12, paddingHorizontal: 9, paddingVertical: 3, borderWidth: 1 },
  owner: { backgroundColor: '#e8f5ec', borderColor: '#bfe0cb' },
  broker: { backgroundColor: '#eef1fb', borderColor: '#c9d2f0' },
  text: { fontSize: 11, fontWeight: '700' },
  ownerText: { color: '#1e5a43' },
  brokerText: { color: '#3a4f9a' },
});
