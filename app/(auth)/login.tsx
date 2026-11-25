import { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Button,
  Alert,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { Link, router } from 'expo-router';
import { signIn } from '../../src/features/auth/authService';
import Screen from '../../src/components/screen';

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleLogin() {
    try {
      setLoading(true);
      await signIn(email.trim(), password);
      router.replace('/(app)/home');
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to log in';

      Alert.alert('Login failed', message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen backgroundColor="#ffffff">
    <ScrollView style={styles.scroll} contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>Welcome back</Text>
      <Text style={styles.subtitle}>Login to LandConnect</Text>

      <Text style={styles.label}>Email</Text>
      <TextInput
        placeholder="you@example.com"
        placeholderTextColor="#8a949c"
        autoComplete="email"
        textContentType="emailAddress"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
        style={styles.input}
      />

      <Text style={styles.label}>Password</Text>
      <TextInput
        placeholder="Enter your password"
        placeholderTextColor="#8a949c"
        secureTextEntry
        autoComplete="password"
        textContentType="password"
        value={password}
        onChangeText={setPassword}
        style={styles.input}
      />

      <Button
        title={loading ? 'Logging in...' : 'Login'}
        disabled={loading || !email.trim() || !password}
        onPress={handleLogin}
      />

      <View style={styles.divider} />
      <Text style={styles.newHere}>New to LandConnect?</Text>
      <Link href={{ pathname: '/(auth)/signup', params: { role: 'buyer' } }} style={styles.link}>
        Create a buyer account
      </Link>
      <Link href={{ pathname: '/(auth)/signup', params: { role: 'seller' } }} style={styles.sellLink}>
        Sell on LandConnect
      </Link>
      <Link href={{ pathname: '/(auth)/signup', params: { role: 'broker' } }} style={styles.sellLink}>
        Register as a broker
      </Link>
    </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: '#ffffff' },
  container: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 24,
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
  },
  title: {
    fontSize: 30,
    fontWeight: 'bold',
  },
  subtitle: {
    marginTop: 8,
    marginBottom: 24,
    fontSize: 16,
    color: '#666666',
  },
  input: {
    borderWidth: 1,
    borderColor: '#cccccc',
    borderRadius: 8,
    padding: 14,
    marginBottom: 14,
    color: '#1f2a24',
    backgroundColor: '#ffffff',
  },
  label: { fontSize: 14, fontWeight: '600', color: '#33453a', marginBottom: 6 },
  link: {
    marginTop: 12,
    textAlign: 'center',
    fontWeight: '700',
    color: '#205744',
  },
  divider: { height: 1, backgroundColor: '#e5ebe7', marginTop: 28 },
  newHere: { marginTop: 18, textAlign: 'center', color: '#66737b' },
  sellLink: { marginTop: 12, textAlign: 'center', color: '#205744' },
});
