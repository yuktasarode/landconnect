import { Stack, Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '../../src/features/auth/AuthProvider';
import IncomingCallListener from '../../src/features/calling/components/IncomingCallListener';
import MeetingRingListener from '../../src/features/meetings/components/MeetingRingListener';

export default function AppLayout() {
  const { session, loading } = useAuth();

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
      <MeetingRingListener />
      <Stack
        screenOptions={{
          headerShown: false,
          // Safe-area + keyboard handling is done per screen by src/components/screen.tsx.
          contentStyle: { backgroundColor: '#f6f8f7' },
        }}
      >
        {/* The call screen is full-bleed and handles its own spacing. */}
        <Stack.Screen name="calling/[callId]" options={{ contentStyle: { backgroundColor: '#0b1f17' } }} />
        <Stack.Screen name="meetings/[meetingId]" options={{ contentStyle: { backgroundColor: '#0b1f17' } }} />
      </Stack>
    </>
  );
}
