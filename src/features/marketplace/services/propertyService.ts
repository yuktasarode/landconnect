import { supabase } from '../../../lib/supabase';
import type { PropertyDraft, PropertyListing } from '../types';


export type ListingFilters = { search?: string; propertyType?: string };

/** Strip characters interpreted as PostgREST filter syntax from user search text. */
export function normalizePropertySearch(search: string): string {
  return search.replace(/[^\p{L}\p{N}\s-]/gu, ' ').replace(/\s+/g, ' ').trim();
}


export function validatePropertyDraft(draft: Partial<PropertyDraft>): string[] {
  const errors: string[] = [];
  if (!draft.title?.trim()) errors.push('Title is required');
  if (!draft.location?.trim()) errors.push('Location is required');
  if (!draft.description?.trim()) errors.push('Description is required');
  if (typeof draft.price !== 'number' || !Number.isFinite(draft.price) || draft.price <= 0) errors.push('Price must be greater than zero');
  if (typeof draft.area !== 'number' || !Number.isFinite(draft.area) || draft.area <= 0) errors.push('Area must be greater than zero');
  if (draft.area_unit !== undefined && !['sqft', 'sqm', 'acre'].includes(draft.area_unit)) errors.push('Area unit is invalid');
  if (draft.property_type !== undefined && !['land', 'residential', 'commercial', 'agricultural', 'other'].includes(draft.property_type)) errors.push('Property type is invalid');
  const hasLatitude = draft.latitude !== null && draft.latitude !== undefined;
  const hasLongitude = draft.longitude !== null && draft.longitude !== undefined;
  if (hasLatitude !== hasLongitude) errors.push('Latitude and longitude must be provided together');
  if (hasLatitude && (typeof draft.latitude !== 'number' || !Number.isFinite(draft.latitude) || draft.latitude < -90 || draft.latitude > 90)) errors.push('Latitude must be between -90 and 90');
  if (hasLongitude && (typeof draft.longitude !== 'number' || !Number.isFinite(draft.longitude) || draft.longitude < -180 || draft.longitude > 180)) errors.push('Longitude must be between -180 and 180');
  return errors;
}


export async function listProperties(filters: ListingFilters = {}) {
  let query = supabase.from('properties').select('*, property_images(*)').eq('status', 'active').order('created_at', { ascending: false });
  const search = filters.search ? normalizePropertySearch(filters.search) : '';
  if (search) query = query.or(`title.ilike.%${search}%,location.ilike.%${search}%`);
  if (filters.propertyType && filters.propertyType !== 'all') query = query.eq('property_type', filters.propertyType);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as PropertyListing[];
}


export async function getProperty(propertyId: string) {
  const { data, error } = await supabase.from('properties').select('*, property_images(*)').eq('id', propertyId).single();
  if (error) throw error;
  return data as PropertyListing;
}


export async function listMyProperties(ownerId: string) {
  const { data, error } = await supabase.from('properties').select('*, property_images(*)').eq('owner_id', ownerId).order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as PropertyListing[];
}


export async function createProperty(draft: PropertyDraft, ownerId: string) {
  const validationErrors = validatePropertyDraft(draft);
  if (validationErrors.length) throw new Error(validationErrors.join('\n'));
  const { data, error } = await supabase.from('properties').insert({ ...draft, owner_id: ownerId }).select().single();
  if (error) throw error;
  return data as PropertyListing;
}


export async function updateProperty(propertyId: string, draft: PropertyDraft) {
  const validationErrors = validatePropertyDraft(draft);
  if (validationErrors.length) throw new Error(validationErrors.join('\n'));
  const { data, error } = await supabase.from('properties').update(draft).eq('id', propertyId).select().single();
  if (error) throw error;
  return data as PropertyListing;
}


export async function setPropertyStatus(propertyId: string, status: PropertyListing['status']) {
  if (!propertyId) throw new Error('Property ID is required');
  if (!['active', 'sold', 'inactive'].includes(status)) throw new Error('Invalid property status');
  const { data, error } = await supabase.from('properties').update({ status }).eq('id', propertyId).select().single();
  if (error) throw error;
  return data as PropertyListing;
}


export async function uploadPropertyImage(propertyId: string, ownerId: string, uri: string, mimeType = 'image/jpeg') {
  if (!propertyId || !ownerId || !uri) throw new Error('Property, owner, and image URI are required');
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) throw new Error('Unsupported image type');
  const response = await fetch(uri);
  if (response.ok === false) throw new Error('Unable to read selected image');
  const body = await response.arrayBuffer();
  if (body.byteLength === 0) throw new Error('Selected image is empty');
  const extension = mimeType.split('/')[1]?.replace('jpeg', 'jpg') ?? 'jpg';
  const storagePath = `${ownerId}/${propertyId}/${Date.now()}.${extension}`;
  const { error: uploadError } = await supabase.storage.from('landconnect-property-images').upload(storagePath, body, { contentType: mimeType, upsert: false });
  if (uploadError) throw uploadError;
  const { data: urlData } = supabase.storage.from('landconnect-property-images').getPublicUrl(storagePath);
  const { data, error } = await supabase.from('property_images').insert({ property_id: propertyId, storage_path: storagePath, public_url: urlData.publicUrl }).select().single();
  if (error) {
    await supabase.storage.from('landconnect-property-images').remove([storagePath]);
    throw error;
  }
  return data;
}


export async function deletePropertyImage(imageId: string, storagePath: string) {
  if (!imageId || !storagePath) throw new Error('Image ID and storage path are required');
  const { error: rowError } = await supabase.from('property_images').delete().eq('id', imageId);
  if (rowError) throw rowError;
  const { error: storageError } = await supabase.storage.from('landconnect-property-images').remove([storagePath]);
  if (storageError) throw storageError;
}
