jest.mock('../../../lib/supabase', () => ({ supabase: { from: jest.fn(), storage: { from: jest.fn() } } }));
import { validatePropertyDraft, normalizePropertySearch } from '../services/propertyService';
import type { PropertyDraft } from '../types';
const valid: PropertyDraft = { title: 'Plot near Pune', description: 'Open plot suitable for development.', price: 2500000, area: 1200, area_unit: 'sqft', location: 'Pune, Maharashtra', latitude: null, longitude: null, property_type: 'land' };
describe('validatePropertyDraft', () => {
  it('accepts a complete valid listing', () => { expect(validatePropertyDraft(valid)).toEqual([]); });
  it('requires title, location, and description', () => { expect(validatePropertyDraft({ ...valid, title: ' ', location: '', description: '' })).toEqual(['Title is required', 'Location is required', 'Description is required']); });
  it('rejects non-positive or invalid prices', () => { expect(validatePropertyDraft({ ...valid, price: 0 })).toContain('Price must be greater than zero'); expect(validatePropertyDraft({ ...valid, price: Number.NaN })).toContain('Price must be greater than zero'); });
  it('rejects non-positive areas', () => { expect(validatePropertyDraft({ ...valid, area: -2 })).toContain('Area must be greater than zero'); });
  it('requires coordinates as a valid pair', () => { expect(validatePropertyDraft({ ...valid, latitude: 18.5, longitude: null })).toContain('Latitude and longitude must be provided together'); });
  it('rejects coordinates outside their geographic ranges', () => { expect(validatePropertyDraft({ ...valid, latitude: 91, longitude: 20 })).toContain('Latitude must be between -90 and 90'); expect(validatePropertyDraft({ ...valid, latitude: 10, longitude: 181 })).toContain('Longitude must be between -180 and 180'); });
  it('normalizes search text to avoid filter grammar characters', () => { expect(normalizePropertySearch('Pune, (west)%_\\')).toBe('Pune west'); });
});
