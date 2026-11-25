import { Redirect, Stack } from 'expo-router';
import { useAuth } from '../../src/features/auth/AuthProvider';

export default function AuthLayout() {
  const { session, loading } = useAuth();

  // Already signed in (e.g. back button or deep link to /login): go to the app.
  if (!loading && session) return <Redirect href="/(app)/home" />;

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: '#ffffff' },
      }}
    />
  );
}
