import { useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, Pressable, View, Image, ActivityIndicator } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useAuth } from '../../src/features/auth/AuthProvider';
import { canSell } from '../../src/features/auth/permissions';
import AccessNotice from '../../src/components/access-notice';
import { createProperty, uploadPropertyImage, validatePropertyDraft } from '../../src/features/marketplace/services/propertyService';
import type { PropertyDraft, PropertyType } from '../../src/features/marketplace/types';
import Screen from '../../src/components/screen';
import LocationPicker from '../../src/features/propertyLocation/components/LocationPicker';
import { parseCoordinateInputs } from '../../src/features/propertyLocation/locationUtils';
const types: PropertyType[] = ['land', 'residential', 'commercial', 'agricultural', 'other'];
export default function CreateListingScreen() {
  const { user, profile, profileError, refreshProfile } = useAuth();
  const [title, setTitle] = useState(''); const [description, setDescription] = useState(''); const [price, setPrice] = useState(''); const [area, setArea] = useState(''); const [areaUnit, setAreaUnit] = useState<PropertyDraft['area_unit']>('sqft'); const [location, setLocation] = useState(''); const [latitude, setLatitude] = useState(''); const [longitude, setLongitude] = useState(''); const [propertyType, setPropertyType] = useState<PropertyType>('land'); const [images, setImages] = useState<ImagePicker.ImagePickerAsset[]>([]); const [saving, setSaving] = useState(false); const [mapTouched, setMapTouched] = useState(false);
  const pin = useMemo(() => parseCoordinateInputs(latitude, longitude), [latitude, longitude]);
  if (!profile && profileError) return <AccessNotice title="We couldn't load your account" message={profileError} actions={[{ label: 'Try again', onPress: refreshProfile }, { label: 'Go back', onPress: () => router.back() }]} />;
  if (!profile) return <View style={styles.center}><ActivityIndicator size="large"/><Text style={styles.subtitle}>Loading account…</Text></View>;
  if (!canSell(profile.role)) return <AccessNotice title="Selling is not enabled for buyer accounts." message="Buyer accounts can browse, message and call owners. To list property, create a seller or broker account." actions={[{ label: 'Back to Discover', onPress: () => router.replace('/(app)/home') }]} />;
  async function chooseImages() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) { Alert.alert('Permission required', 'Allow photo library access to add listing images.'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, quality: 0.8 });
    if (!result.canceled) setImages((prev) => [...prev, ...result.assets].slice(0, 8));
  }
  async function submit() {
    const draft: PropertyDraft = { title: title.trim(), description: description.trim(), price: Number(price), area: Number(area), area_unit: areaUnit, location: location.trim(), latitude: latitude.trim() ? Number(latitude) : null, longitude: longitude.trim() ? Number(longitude) : null, property_type: propertyType };
    const validation = validatePropertyDraft(draft);
    if (!user) { Alert.alert('Sign in required'); return; }
    if (validation.length) { Alert.alert('Please check the form', validation.join('\n')); return; }
    let created: { id: string } | null = null;
    try {
      setSaving(true); created = await createProperty(draft, user.id);
      for (const image of images) await uploadPropertyImage(created.id, user.id, image.uri, image.mimeType ?? 'image/jpeg');
      Alert.alert('Listing published', 'Your property is now visible in Discover.'); router.replace('/(app)/home');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Please try again.';
      if (created) { Alert.alert('Listing created', `Your listing was saved, but photo upload failed: ${message}`, [{ text: 'View listing', onPress: () => router.replace({ pathname: '/(app)/property/[id]', params: { id: created!.id } }) }]); }
      else Alert.alert('Could not publish', message);
    }
    finally { setSaving(false); }
  }
  return <Screen><ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled" scrollEnabled={!mapTouched}>
    <Text style={styles.title}>Create a listing</Text><Text style={styles.subtitle}>Share property details with interested buyers.</Text>
    <Text style={styles.label}>Listing title *</Text><TextInput placeholderTextColor="#8a949c" value={title} onChangeText={setTitle} placeholder="e.g. 2-acre plot near Nashik" style={styles.input} maxLength={100}/>
    <Text style={styles.label}>Description *</Text><TextInput placeholderTextColor="#8a949c" value={description} onChangeText={setDescription} placeholder="Describe the property" style={[styles.input, styles.multiline]} multiline textAlignVertical="top"/>
    <Text style={styles.label}>Price (INR) *</Text><TextInput placeholderTextColor="#8a949c" value={price} onChangeText={setPrice} placeholder="Enter asking price" keyboardType="numeric" style={styles.input}/>
    <Text style={styles.label}>Area *</Text><View style={styles.row}><TextInput placeholderTextColor="#8a949c" value={area} onChangeText={setArea} placeholder="Area" keyboardType="numeric" style={[styles.input, { flex: 1 }]}/>{(['sqft','sqm','acre'] as const).map(unit => <Pressable key={unit} onPress={() => setAreaUnit(unit)} style={[styles.pill, areaUnit === unit && styles.pillActive]}><Text style={areaUnit === unit ? styles.pillActiveText : styles.pillText}>{unit}</Text></Pressable>)}</View>
    <Text style={styles.label}>Location *</Text><TextInput placeholderTextColor="#8a949c" value={location} onChangeText={setLocation} placeholder="Village, city, district, state" style={styles.input}/>
    <Text style={styles.label}>Map location (optional)</Text><LocationPicker value={pin} onChange={(next) => { setLatitude(next ? String(next.latitude) : ''); setLongitude(next ? String(next.longitude) : ''); }} onTouchActive={setMapTouched} />
    <Text style={styles.label}>Coordinates</Text><View style={styles.row}><TextInput placeholderTextColor="#8a949c" value={latitude} onChangeText={setLatitude} placeholder="Latitude" keyboardType="numbers-and-punctuation" style={[styles.input, { flex: 1 }]}/><TextInput placeholderTextColor="#8a949c" value={longitude} onChangeText={setLongitude} placeholder="Longitude" keyboardType="numbers-and-punctuation" style={[styles.input, { flex: 1 }]}/></View><Text style={styles.helper}>Filled in from the map pin. You can also type them. Leave both blank if unknown.</Text>
    <Text style={styles.label}>Property type</Text><View style={styles.rowWrap}>{types.map(item => <Pressable key={item} onPress={() => setPropertyType(item)} style={[styles.pill, propertyType === item && styles.pillActive]}><Text style={propertyType === item ? styles.pillActiveText : styles.pillText}>{item}</Text></Pressable>)}</View>
    <Text style={styles.label}>Photos (up to 8)</Text><Pressable onPress={chooseImages} style={styles.photoButton}><Text style={styles.photoButtonText}>＋ Add photos</Text></Pressable><ScrollView horizontal>{images.map((img, i) => <Image key={`${img.uri}-${i}`} source={{ uri: img.uri }} style={styles.thumb}/>)}</ScrollView>
    <Pressable disabled={saving} onPress={submit} style={[styles.submit, saving && styles.disabled]}>{saving ? <ActivityIndicator color="#fff"/> : <Text style={styles.submitText}>Publish listing</Text>}</Pressable>
  </ScrollView></Screen>;
}
const styles = StyleSheet.create({ helper: { color: '#718078', fontSize: 12, marginTop: -4, marginBottom: 8 }, container: { padding: 20, paddingBottom: 40, backgroundColor: '#f7f9f8' }, center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 }, title: { fontSize: 26, fontWeight: '800', color: '#174b3c' }, subtitle: { color: '#75818a', marginTop: 5, marginBottom: 20 }, label: { color: '#2d3a42', fontWeight: '700', marginBottom: 7, marginTop: 12 }, input: { color: "#1f2a24", backgroundColor: '#fff', borderWidth: 1, borderColor: '#dce3e2', borderRadius: 10, padding: 13, marginBottom: 8 }, multiline: { minHeight: 110 }, row: { flexDirection: 'row', alignItems: 'center', gap: 8 }, rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, pill: { borderWidth: 1, borderColor: '#d5dfda', backgroundColor: '#fff', borderRadius: 20, paddingVertical: 8, paddingHorizontal: 12 }, pillActive: { backgroundColor: '#1e5a43', borderColor: '#1e5a43' }, pillText: { color: '#52645c', fontSize: 12 }, pillActiveText: { color: '#fff', fontSize: 12, fontWeight: '700' }, photoButton: { borderWidth: 1, borderStyle: 'dashed', borderColor: '#8aa99b', borderRadius: 10, padding: 15, alignItems: 'center', backgroundColor: '#f0f6f2' }, photoButtonText: { color: '#235d43', fontWeight: '700' }, thumb: { width: 92, height: 92, borderRadius: 9, marginRight: 8, marginTop: 10 }, submit: { backgroundColor: '#1e5a43', borderRadius: 10, padding: 15, alignItems: 'center', marginTop: 24 }, submitText: { color: '#fff', fontWeight: '800' }, disabled: { opacity: 0.6 }, link: { color: '#1e5a43', marginTop: 12 } });
