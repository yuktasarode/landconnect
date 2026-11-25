export type PropertyCoordinates = { latitude: number | null; longitude: number | null };
export function hasValidCoordinates(location: PropertyCoordinates): location is { latitude: number; longitude: number } {
  return typeof location.latitude === 'number' && Number.isFinite(location.latitude) &&
    typeof location.longitude === 'number' && Number.isFinite(location.longitude) &&
    location.latitude >= -90 && location.latitude <= 90 &&
    location.longitude >= -180 && location.longitude <= 180;
}
export function formatCoordinates(location: PropertyCoordinates): string | null {
  if (!hasValidCoordinates(location)) return null;
  return `${location.latitude.toFixed(5)}, ${location.longitude.toFixed(5)}`;
}
export function buildMapsUrl(location: PropertyCoordinates): string | null {
  if (!hasValidCoordinates(location)) return null;
  return `https://www.google.com/maps/search/?api=1&query=${location.latitude},${location.longitude}`;
}
/** Turns the two coordinate text fields into a map pin, or null when blank/invalid. */
export function parseCoordinateInputs(latitude: string, longitude: string): { latitude: number; longitude: number } | null {
  if (!latitude.trim() || !longitude.trim()) return null;
  const location = { latitude: Number(latitude), longitude: Number(longitude) };
  return hasValidCoordinates(location) ? location : null;
}
