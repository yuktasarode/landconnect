// Must be first: installs WebRTC globals before any LiveKit code runs (no-op on web).
import '../src/features/calling/registerCallGlobals';
import { Stack } from 'expo-router';
import { AuthProvider } from '../src/features/auth/AuthProvider';

export default function RootLayout() {
  return (
    <AuthProvider>
      <Stack screenOptions={{ headerShown: false }} />
    </AuthProvider>
  );
}
