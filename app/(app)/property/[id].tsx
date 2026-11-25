import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, ScrollView, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useAuth } from '../../../src/features/auth/AuthProvider';
import { canContactOwner, canManageListing } from '../../../src/features/auth/permissions';
import { errorMessage } from '../../../src/lib/errors';
import { startConversation } from '../../../src/features/messaging/services/conversationService';
import { getProperty } from '../../../src/features/marketplace/services/propertyService';
import type { PropertyListing } from '../../../src/features/marketplace/types';
import PropertyLocationPreview from '../../../src/features/propertyLocation/components/PropertyLocationPreview';
import Screen from '../../../src/components/screen';
import ListedByBadge from '../../../src/features/marketplace/components/ListedByBadge';
export default function PropertyDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>(); const { user } = useAuth();
  const [property, setProperty] = useState<PropertyListing | null>(null); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [contacting, setContacting] = useState(false);
  useEffect(() => { if (!id) return; getProperty(id).then(setProperty).catch(e => setError(e instanceof Error ? e.message : 'Unable to load property')).finally(() => setLoading(false)); }, [id]);
  if (loading) return <View style={styles.center}><ActivityIndicator size="large"/></View>;
  if (error || !property) return <View style={styles.center}><Text>{error || 'Property not found'}</Text><Pressable onPress={() => router.back()}><Text style={styles.link}>Go back</Text></Pressable></View>;
  const isOwner = canManageListing(user?.id, property.owner_id);
  const canContact = canContactOwner(user?.id, property);
  async function contactOwner() {
    if (!property || !canContact || contacting) return;
    setContacting(true);
    try { const conversationId = await startConversation(property.owner_id, property.id); router.push({ pathname: '/(app)/messages/[conversationId]', params: { conversationId } }); }
    catch (e) { Alert.alert('Unable to start conversation', errorMessage(e, 'Please try again.')); }
    finally { setContacting(false); }
  }
  const images = property.property_images?.slice().sort((a,b) => a.sort_order - b.sort_order) ?? [];
  return <Screen backgroundColor="#fff"><ScrollView style={styles.screen}>
    <Pressable onPress={() => router.back()} style={styles.back}><Text style={styles.link}>‹ Back to Discover</Text></Pressable>
    {images.length ? <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false}>{images.map(image => <Image key={image.id} source={{ uri: image.public_url }} style={styles.heroImage}/>)}</ScrollView> : <View style={styles.heroPlaceholder}><Text style={styles.placeholder}>LandConnect</Text></View>}
    <View style={styles.content}><Text style={styles.price}>₹ {property.price.toLocaleString('en-IN')}</Text><Text style={styles.title}>{property.title}</Text><Text style={styles.location}>⌖ {property.location}</Text><ListedByBadge listedBy={property.listed_by} style={{ marginTop: 10 }} />
      <View style={styles.stats}><View><Text style={styles.statValue}>{property.area.toLocaleString('en-IN')} {property.area_unit}</Text><Text style={styles.statLabel}>Area</Text></View><View><Text style={styles.statValue}>{property.property_type}</Text><Text style={styles.statLabel}>Type</Text></View><View><Text style={styles.statValue}>{property.status}</Text><Text style={styles.statLabel}>Status</Text></View></View>
      <PropertyLocationPreview coordinates={{ latitude: property.latitude, longitude: property.longitude }} address={property.location} propertyId={property.id} title={property.title} /><Text style={styles.sectionTitle}>About this property</Text><Text style={styles.description}>{property.description}</Text>
      {isOwner && <Pressable onPress={() => router.push({ pathname: '/(app)/edit-listing/[id]', params: { id: property.id } })} style={styles.editButton}><Text style={styles.editText}>Edit listing</Text></Pressable>}
      {isOwner && property.status === 'active' && <Pressable onPress={() => router.push({ pathname: '/(app)/meetings/new', params: { propertyId: property.id, title: property.title } })} style={styles.meetingButton}><Text style={styles.meetingTitle}>📹 Start meeting room</Text><Text style={styles.meetingText}>Group video call with people who messaged you about this property</Text></Pressable>}
      {!isOwner && !canContact && <Text style={styles.unavailable}>{"This listing is no longer available, so the owner can't be contacted."}</Text>}
      {canContact && <Pressable disabled={contacting} onPress={contactOwner} style={styles.contactButton}><Text style={styles.contactTitle}>{contacting ? 'Opening conversation…' : 'Contact owner'}</Text><Text style={styles.contactText}>Ask a question about this property</Text></Pressable>}
    </View>
  </ScrollView></Screen>;
}
const styles = StyleSheet.create({ unavailable: { marginTop: 20, color: '#66737b', textAlign: 'center' }, screen: { flex: 1, backgroundColor: '#fff' }, center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }, back: { padding: 16 }, link: { color: '#205c43', fontWeight: '700' }, heroImage: { width: 360, height: 260, backgroundColor: '#e6ece9' }, heroPlaceholder: { height: 240, backgroundColor: '#e6ece9', alignItems: 'center', justifyContent: 'center' }, placeholder: { color: '#82908a', fontSize: 22 }, content: { padding: 20 }, price: { fontSize: 26, fontWeight: '900', color: '#1c5540' }, title: { fontSize: 22, fontWeight: '800', color: '#1d2930', marginTop: 8 }, location: { color: '#66737b', marginTop: 8 }, stats: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 18, backgroundColor: '#f4f8f5', borderRadius: 12, marginTop: 18 }, statValue: { fontWeight: '700', color: '#2b4538', textAlign: 'center' }, statLabel: { fontSize: 11, color: '#78847d', marginTop: 5, textAlign: 'center' }, sectionTitle: { fontSize: 18, fontWeight: '800', marginTop: 22, marginBottom: 8 }, description: { lineHeight: 22, color: '#4d5961' }, editButton: { marginTop: 24, backgroundColor: '#1e5a43', borderRadius: 10, padding: 14, alignItems: 'center' }, editText: { color: '#fff', fontWeight: '800' }, meetingButton: { marginTop: 12, borderWidth: 1, borderColor: '#1e5a43', borderRadius: 10, padding: 14 }, meetingTitle: { color: '#1e5a43', fontWeight: '800' }, meetingText: { color: '#55625b', marginTop: 4, fontSize: 12 }, contactNote: { marginTop: 24, backgroundColor: '#f3f6f5', borderRadius: 10, padding: 14 }, contactButton: { marginTop: 24, backgroundColor: '#1e5a43', borderRadius: 10, padding: 15 }, contactTitle: { fontWeight: '700', color: '#fff' }, contactText: { color: '#d8e7de', marginTop: 5, lineHeight: 20 } });
