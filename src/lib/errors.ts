/**
 * Readable message from anything thrown. Supabase errors (PostgrestError) are plain
 * objects with a `message`, not `Error` instances, so `instanceof Error` misses them.
 */
export function errorMessage(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string' && error.message) {
    return error.message;
  }
  return fallback;
}
