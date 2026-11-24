import type { PropertyDraft, PropertyListing } from '../../features/marketplace/types';

export const propertyDraft: PropertyDraft = {
  title: 'Test property', description: 'Deterministic test description', price: 100000,
  area: 1000, area_unit: 'sqft', location: 'Test City', latitude: null, longitude: null,
  property_type: 'land',
};
export const property: PropertyListing = {
  ...propertyDraft, id: 'property-test-001', owner_id: 'seller-test-001', status: 'active',
  created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z',
};
