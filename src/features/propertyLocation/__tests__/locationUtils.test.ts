import { buildMapsUrl, formatCoordinates, hasValidCoordinates } from '../locationUtils';
describe('property location helpers', () => {
  it('accepts valid lat/lng including boundaries', () => { expect(hasValidCoordinates({ latitude: 90, longitude: -180 })).toBe(true); });
  it('rejects missing, non-finite, and out-of-range coordinates', () => {
    expect(hasValidCoordinates({ latitude: null, longitude: 4 })).toBe(false);
    expect(hasValidCoordinates({ latitude: NaN, longitude: 2 })).toBe(false);
    expect(hasValidCoordinates({ latitude: 91, longitude: 2 })).toBe(false);
  });
  it('formats valid coordinates and returns null for invalid', () => {
    expect(formatCoordinates({ latitude: 19.076, longitude: 72.8777 })).toBe('19.07600, 72.87770');
    expect(formatCoordinates({ latitude: null, longitude: null })).toBeNull();
  });
  it('creates maps URL only when coordinates are valid', () => {
    expect(buildMapsUrl({ latitude: 19, longitude: 72 })).toContain('query=19,72');
    expect(buildMapsUrl({ latitude: null, longitude: null })).toBeNull();
  });
});
