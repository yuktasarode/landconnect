import { Stack, Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../src/features/auth/AuthProvider';
import IncomingCallListener from '../../src/features/calling/components/IncomingCallListener';

export default function AppLayout() {
  const { session, loading } = useAuth();
  const insets = useSafeAreaInsets();

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (!session) {
    return <Redirect href="/(auth)/welcome" />;
  }

  return (
    <>
      <IncomingCallListener />
      <Stack
        screenOptions={{
          headerShown: false,
          // Keep every screen clear of the status bar / notch and home indicator.
          contentStyle: { backgroundColor: '#f6f8f7', paddingTop: insets.top, paddingBottom: insets.bottom },
        }}
      >
        {/* The call screen is full-bleed and handles its own spacing. */}
        <Stack.Screen name="calling/[callId]" options={{ contentStyle: { backgroundColor: '#0b1f17' } }} />
      </Stack>
    </>
  );
}
