import { supabase } from '../../../lib/supabase';
import type { PropertyDraft, PropertyListing } from '../types';


export type ListingFilters = { search?: string; propertyType?: string };


export function validatePropertyDraft(draft: Partial<PropertyDraft>): string[] {
  const errors: string[] = [];
  if (!draft.title?.trim()) errors.push('Title is required');
  if (!draft.location?.trim()) errors.push('Location is required');
  if (!draft.description?.trim()) errors.push('Description is required');
  if (typeof draft.price !== 'number' || !Number.isFinite(draft.price) || draft.price <= 0) errors.push('Price must be greater than zero');
  if (typeof draft.area !== 'number' || !Number.isFinite(draft.area) || draft.area <= 0) errors.push('Area must be greater than zero');
  return errors;
}


export async function listProperties(filters: ListingFilters = {}) {
  let query = supabase.from('properties').select('*, property_images(*)').eq('status', 'active').order('created_at', { ascending: false });
  const search = filters.search?.trim().replace(/[(),.%_\"']/g, '');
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
  const { data, error } = await supabase.from('properties').update({ status }).eq('id', propertyId).select().single();
  if (error) throw error;
  return data as PropertyListing;
}


export async function uploadPropertyImage(propertyId: string, ownerId: string, uri: string, mimeType = 'image/jpeg') {
  const response = await fetch(uri);
  const body = await response.arrayBuffer();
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
  const { error: rowError } = await supabase.from('property_images').delete().eq('id', imageId);
  if (rowError) throw rowError;
  const { error } = await supabase.storage.from('landconnect-property-images').remove([storagePath]);
  if (error) throw error;
}
