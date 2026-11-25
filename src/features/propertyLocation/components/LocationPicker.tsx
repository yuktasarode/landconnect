import { useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Location from 'expo-location';
import PropertyMap from './PropertyMap';
import type { LatLng } from '../mapHtml';
import { formatCoordinates } from '../locationUtils';

type Props = {
  value: LatLng | null;
  onChange: (value: LatLng | null) => void;
  /** Lets the parent ScrollView stop scrolling while the map is being dragged. */
  onTouchActive?: (active: boolean) => void;
};

/** Geotagging for listings: tap the map to drop a pin, or use the device's current location. */
export default function LocationPicker({ value, onChange, onTouchActive }: Props) {
  const [locating, setLocating] = useState(false);
  // Centre once on the initial value; later taps move the pin without re-centring the map.
  const [initialCenter] = useState(value);

  async function useCurrentLocation() {
    if (locating) return;
    setLocating(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          'Location permission needed',
          'Allow location access to tag this listing with where you are, or tap the map instead.',
          permission.canAskAgain ? undefined : [{ text: 'Not now', style: 'cancel' }, { text: 'Open Settings', onPress: () => { void Linking.openSettings(); } }],
        );
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      onChange({ latitude: round(position.coords.latitude), longitude: round(position.coords.longitude) });
    } catch {
      Alert.alert('Location unavailable', 'Could not get your current location. Make sure location services are on, or tap the map.');
    } finally {
      setLocating(false);
    }
  }

  const coords = value ? formatCoordinates(value) : null;
  return (
    <View>
      <PropertyMap
        style={styles.map}
        center={initialCenter}
        zoom={initialCenter ? 15 : undefined}
        picked={value}
        onPick={onChange}
        onTouchActive={onTouchActive}
        testID="location-picker-map"
      />
      <Text style={styles.hint}>{coords ? `Pinned at ${coords}` : 'Tap the map to pin the property location.'}</Text>
      <View style={styles.row}>
        <Pressable accessibilityRole="button" onPress={useCurrentLocation} disabled={locating} style={styles.button}>
          {locating ? <ActivityIndicator size="small" color="#1e5a43" /> : <Text style={styles.buttonText}>⌖ Use my current location</Text>}
        </Pressable>
        {value && (
          <Pressable accessibilityRole="button" onPress={() => onChange(null)} style={styles.clear}>
            <Text style={styles.clearText}>Clear pin</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

function round(n: number) { return Math.round(n * 1e6) / 1e6; }

const styles = StyleSheet.create({
  map: { height: 240, borderRadius: 12, borderWidth: 1, borderColor: '#dce3e2' },
  hint: { color: '#5d6d65', fontSize: 12, marginTop: 8 },
  row: { flexDirection: 'row', gap: 10, marginTop: 8, alignItems: 'center' },
  button: { flex: 1, minHeight: 42, borderWidth: 1, borderColor: '#8aa99b', borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f0f6f2' },
  buttonText: { color: '#235d43', fontWeight: '700' },
  clear: { paddingHorizontal: 12, paddingVertical: 10 },
  clearText: { color: '#b42318', fontWeight: '700' },
});
