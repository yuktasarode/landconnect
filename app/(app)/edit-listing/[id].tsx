import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator, Alert, Image, Pressable, ScrollView, StyleSheet, Text,
  TextInput, View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useAuth } from '../../../src/features/auth/AuthProvider';
import { canManageListing } from '../../../src/features/auth/permissions';
import AccessNotice from '../../../src/components/access-notice';
import { getProperty, updateProperty, uploadPropertyImage } from '../../../src/features/marketplace/services/propertyService';
import type { PropertyDraft, PropertyType } from '../../../src/features/marketplace/types';
import Screen from '../../../src/components/screen';
import LocationPicker from '../../../src/features/propertyLocation/components/LocationPicker';
import { hasValidCoordinates } from '../../../src/features/propertyLocation/locationUtils';

const propertyTypes: PropertyType[] = ['land', 'residential', 'commercial', 'agricultural', 'other'];
type ExistingImage = { id: string; storage_path: string; public_url: string };


export default function EditListingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const [draft, setDraft] = useState<PropertyDraft | null>(null);
  const [existingImages, setExistingImages] = useState<ExistingImage[]>([]);
  const [newImages, setNewImages] = useState<ImagePicker.ImagePickerAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [ownerId, setOwnerId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [mapTouched, setMapTouched] = useState(false);
  const latitude = draft?.latitude ?? null;
  const longitude = draft?.longitude ?? null;
  const pin = useMemo(() => {
    const location = { latitude, longitude };
    return hasValidCoordinates(location) ? location : null;
  }, [latitude, longitude]);

  useEffect(() => {
    if (!id) return;
    getProperty(id)
      .then((property) => {
        setOwnerId(property.owner_id);
        setDraft({
          title: property.title,
          description: property.description,
          price: property.price,
          area: property.area,
          area_unit: property.area_unit,
          location: property.location,
          latitude: property.latitude,
          longitude: property.longitude,
          property_type: property.property_type,
        });
        setExistingImages((property.property_images ?? []).map((image) => ({
          id: image.id,
          storage_path: image.storage_path,
          public_url: image.public_url,
        })));
      })
      .catch((error) => Alert.alert('Load failed', error instanceof Error ? error.message : 'Unable to load'))
      .finally(() => setLoading(false));
  }, [id]);


  async function chooseImages() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission required', 'Allow photo library access to add listing images.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, quality: 0.8 });
    if (!result.canceled) setNewImages((previous) => [...previous, ...result.assets].slice(0, Math.max(0, 8 - existingImages.length)));
  }

  async function save() {
    if (!draft || !id || !user || !canManageListing(user.id, ownerId)) return;
    try {
      setSaving(true);
      await updateProperty(id, draft);
      for (const image of newImages) await uploadPropertyImage(id, user.id, image.uri, image.mimeType ?? 'image/jpeg');
      Alert.alert('Saved', 'Your listing has been updated.');
      router.replace({ pathname: '/(app)/property/[id]', params: { id } });
    } catch (error) {
      Alert.alert('Update failed', error instanceof Error ? error.message : 'Please try again');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <View style={styles.center}><ActivityIndicator /></View>;
  if (!draft) return <View style={styles.center}><Text>Listing could not be loaded.</Text></View>;
  if (!canManageListing(user?.id, ownerId)) return <AccessNotice title="You can only edit your own listings" actions={[{ label: 'View listing', onPress: () => router.replace({ pathname: '/(app)/property/[id]', params: { id: id! } }) }]} />;
  const change = <K extends keyof PropertyDraft>(key: K, value: PropertyDraft[K]) => setDraft((previous) => previous ? { ...previous, [key]: value } : previous);

  return (
    <Screen>
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled" scrollEnabled={!mapTouched}>
      <Text style={styles.title}>Edit listing</Text>
      <Text style={styles.label}>Title</Text><TextInput placeholderTextColor="#8a949c" value={draft.title} onChangeText={(value) => change('title', value)} style={styles.input}/>
      <Text style={styles.label}>Description</Text><TextInput placeholderTextColor="#8a949c" value={draft.description} onChangeText={(value) => change('description', value)} multiline style={[styles.input, styles.multiline]}/>
      <Text style={styles.label}>Price (INR)</Text><TextInput placeholderTextColor="#8a949c" value={String(draft.price)} onChangeText={(value) => change('price', Number(value))} keyboardType="numeric" style={styles.input}/>
      <Text style={styles.label}>Area</Text><View style={styles.row}><TextInput placeholderTextColor="#8a949c" value={String(draft.area)} onChangeText={(value) => change('area', Number(value))} keyboardType="numeric" style={[styles.input, { flex: 1 }]}/>{(['sqft', 'sqm', 'acre'] as const).map((unit) => <Pressable key={unit} onPress={() => change('area_unit', unit)} style={[styles.pill, draft.area_unit === unit && styles.selected]}><Text style={draft.area_unit === unit ? styles.selectedText : styles.pillText}>{unit}</Text></Pressable>)}</View>
      <Text style={styles.label}>Location</Text><TextInput placeholderTextColor="#8a949c" value={draft.location} onChangeText={(value) => change('location', value)} style={styles.input}/>
      <Text style={styles.label}>Map location (optional)</Text><LocationPicker value={pin} onChange={(next) => setDraft((previous) => previous ? { ...previous, latitude: next?.latitude ?? null, longitude: next?.longitude ?? null } : previous)} onTouchActive={setMapTouched} />
      <Text style={styles.label}>Coordinates</Text><View style={styles.row}><TextInput placeholderTextColor="#8a949c" value={draft.latitude == null ? '' : String(draft.latitude)} onChangeText={(value) => change('latitude', value.trim() ? Number(value) : null)} placeholder="Latitude" keyboardType="numbers-and-punctuation" style={[styles.input, { flex: 1 }]}/><TextInput placeholderTextColor="#8a949c" value={draft.longitude == null ? '' : String(draft.longitude)} onChangeText={(value) => change('longitude', value.trim() ? Number(value) : null)} placeholder="Longitude" keyboardType="numbers-and-punctuation" style={[styles.input, { flex: 1 }]}/></View><Text style={styles.locationHint}>Filled in from the map pin. You can also type them, or leave both blank.</Text>
      <Text style={styles.label}>Photos</Text><Pressable onPress={chooseImages} style={styles.photoButton}><Text style={styles.photoButtonText}>＋ Add photos</Text></Pressable>
      <ScrollView horizontal>{existingImages.map((image) => <Image key={image.id} source={{ uri: image.public_url }} style={styles.thumb}/>)}{newImages.map((image, index) => <Image key={`${image.uri}-${index}`} source={{ uri: image.uri }} style={styles.thumb}/>)}</ScrollView>
      <Text style={styles.label}>Type</Text><View style={styles.wrap}>{propertyTypes.map((type) => <Pressable key={type} onPress={() => change('property_type', type)} style={[styles.pill, draft.property_type === type && styles.selected]}><Text style={draft.property_type === type ? styles.selectedText : styles.pillText}>{type}</Text></Pressable>)}</View>
      <Pressable onPress={save} disabled={saving} style={[styles.save, saving && styles.disabled]}><Text style={styles.saveText}>{saving ? 'Saving…' : 'Save changes'}</Text></Pressable>
    </ScrollView>
    </Screen>
  );
}
const styles = StyleSheet.create({
  locationHint: { color: '#718078', fontSize: 12, marginTop: -4 }, container: { padding: 20, backgroundColor: '#f7f9f8', paddingBottom: 40 }, center: { flex: 1, alignItems: 'center', justifyContent: 'center' }, title: { fontSize: 26, fontWeight: '800', color: '#174b3c' }, label: { fontWeight: '700', color: '#2e3b42', marginTop: 15, marginBottom: 7 }, input: { color: "#1f2a24", borderWidth: 1, borderColor: '#dce3e2', backgroundColor: '#fff', borderRadius: 9, padding: 13, marginBottom: 8 }, multiline: { minHeight: 100 }, row: { flexDirection: 'row', gap: 8, alignItems: 'center' }, wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, pill: { borderWidth: 1, borderColor: '#d5dfda', backgroundColor: '#fff', borderRadius: 18, paddingVertical: 8, paddingHorizontal: 12 }, selected: { backgroundColor: '#1e5a43', borderColor: '#1e5a43' }, pillText: { color: '#52645c' }, selectedText: { color: '#fff', fontWeight: '700' }, photoButton: { borderWidth: 1, borderStyle: 'dashed', borderColor: '#8aa99b', borderRadius: 10, padding: 15, alignItems: 'center', backgroundColor: '#f0f6f2' }, photoButtonText: { color: '#235d43', fontWeight: '700' }, thumb: { width: 92, height: 92, borderRadius: 9, marginRight: 8, marginTop: 10 }, save: { backgroundColor: '#1e5a43', borderRadius: 10, padding: 15, alignItems: 'center', marginTop: 24 }, saveText: { color: '#fff', fontWeight: '800' }, disabled: { opacity: 0.6 },
});
