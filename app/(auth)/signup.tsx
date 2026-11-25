import { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Button,
  Alert,
  StyleSheet,
  Pressable,
} from 'react-native';
import { Link, router } from 'expo-router';
import { signUp, type AppRole } from '../../src/features/auth/authService';

export default function SignupScreen() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<AppRole>('buyer');
  const [loading, setLoading] = useState(false);

  async function handleSignup() {
    try {
      setLoading(true);

      const result = await signUp(
        email.trim(),
        password,
        name.trim(),
        role
      );

      if (!result.session) {
        Alert.alert(
          'Verify your email',
          'Your account has been created. Please verify your email before logging in.'
        );

        router.replace('/(auth)/login');
        return;
      }

      router.replace('/(app)/home');
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to sign up';

      Alert.alert('Signup failed', message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Create account</Text>
      <Text style={styles.subtitle}>Join LandConnect</Text>

      <TextInput
        placeholder="Full name"
        value={name}
        onChangeText={setName}
        style={styles.input}
      />

      <TextInput
        placeholder="Email"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
        style={styles.input}
      />

      <TextInput
        placeholder="Password (minimum 8 characters)"
        secureTextEntry
        value={password}
        onChangeText={setPassword}
        style={styles.input}
      />

      <Text style={styles.roleLabel}>Account type</Text>
      <View style={styles.roleOptions}>
        {(['buyer', 'seller', 'broker'] as const).map((option) => (
          <Pressable
            key={option}
            accessibilityRole="button"
            accessibilityState={{ selected: role === option }}
            onPress={() => setRole(option)}
            style={[styles.roleOption, role === option && styles.roleOptionSelected]}
          >
            <Text style={role === option ? styles.roleOptionSelectedText : styles.roleOptionText}>
              {option.charAt(0).toUpperCase() + option.slice(1)}
            </Text>
          </Pressable>
        ))}
      </View>


      <Button
        title={loading ? 'Creating account...' : 'Sign up'}
        disabled={
          loading ||
          !name.trim() ||
          !email.trim() ||
          password.length < 8
        }
        onPress={handleSignup}
      />

      <Link href="/(auth)/login" style={styles.link}>
        Already have an account? Login
      </Link>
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
  },
  roleLabel: { fontSize: 14, fontWeight: '700', marginBottom: 8, color: '#33453a' },
  roleOptions: { flexDirection: 'row', gap: 8, marginBottom: 18 },
  roleOption: { borderWidth: 1, borderColor: '#cccccc', borderRadius: 18, paddingVertical: 8, paddingHorizontal: 14 },
  roleOptionSelected: { backgroundColor: '#205744', borderColor: '#205744' },
  roleOptionText: { color: '#35443b', textTransform: 'capitalize' },
  roleOptionSelectedText: { color: '#ffffff', fontWeight: '700', textTransform: 'capitalize' },
  link: {
    marginTop: 24,
    textAlign: 'center',
  },
});
