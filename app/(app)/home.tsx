import { View, Text, Button, Alert, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '../../src/features/auth/AuthProvider';
import { signOut } from '../../src/features/auth/authService';

export default function HomeScreen() {
  const { user, profile } = useAuth();

  async function handleLogout() {
    try {
      await signOut();
      router.replace('/(auth)/login');
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to log out';

      Alert.alert('Logout failed', message);
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>LandConnect</Text>
      <Text style={styles.welcome}>
        Welcome, {profile?.full_name ?? 'User'}
      </Text>

      <Text style={styles.info}>Email: {user?.email}</Text>
      <Text style={styles.info}>Role: {profile?.role ?? 'Loading...'}</Text>

      <View style={styles.button}>
        <Button title="Logout" onPress={handleLogout} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
    backgroundColor: '#ffffff',
  },
  title: {
    fontSize: 30,
    fontWeight: 'bold',
  },
  welcome: {
    marginTop: 24,
    fontSize: 20,
  },
  info: {
    marginTop: 12,
    fontSize: 16,
  },
  button: {
    marginTop: 32,
  },
});
