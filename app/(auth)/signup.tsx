import { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Button,
  Alert,
  StyleSheet,
  ScrollView,
  Pressable,
} from 'react-native';
import { Link, router, useLocalSearchParams } from 'expo-router';
import { signUp, type AppRole } from '../../src/features/auth/authService';
import { getRoleOption, parseRole, ROLE_OPTIONS } from '../../src/features/auth/roleOptions';
import Screen from '../../src/components/screen';

export default function SignupScreen() {
  const params = useLocalSearchParams<{ role?: string }>();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<AppRole>(() => parseRole(params.role));
  const [loading, setLoading] = useState(false);
  const roleOption = getRoleOption(role);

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
    <Screen backgroundColor="#ffffff">
    <ScrollView style={styles.scroll} contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>Create account</Text>
      <Text style={styles.subtitle}>{roleOption.heading}</Text>

      <Text style={styles.roleLabel}>I want to join as</Text>
      <View style={styles.roleOptions}>
        {ROLE_OPTIONS.map((option) => (
          <Pressable
            key={option.role}
            accessibilityRole="button"
            accessibilityLabel={option.label}
            accessibilityState={{ selected: role === option.role }}
            onPress={() => setRole(option.role)}
            style={[styles.roleOption, role === option.role && styles.roleOptionSelected]}
          >
            <Text style={role === option.role ? styles.roleOptionSelectedText : styles.roleOptionText}>
              {option.label}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.perks}>
        {roleOption.perks.map((perk) => (
          <Text key={perk} style={styles.perk}>✓ {perk}</Text>
        ))}
      </View>

      <Text style={styles.label}>Full name</Text>
      <TextInput
        placeholder="e.g. Priya Sharma"
        placeholderTextColor="#8a949c"
        autoComplete="name"
        textContentType="name"
        value={name}
        onChangeText={setName}
        style={styles.input}
      />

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
        placeholder="Create a password"
        placeholderTextColor="#8a949c"
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        value={password}
        onChangeText={setPassword}
        style={styles.input}
      />
      <Text style={[styles.hint, password.length > 0 && password.length < 8 && styles.hintError]}>
        Minimum 8 characters{password.length > 0 && password.length < 8 ? ` (${8 - password.length} more)` : ''}
      </Text>

      <Button
        title={loading ? 'Creating account...' : 'Sign up'}
        accessibilityLabel="Sign up"
        disabled={
          loading ||
          !name.trim() ||
          !email.trim() ||
          password.length < 8
        }
        onPress={handleSignup}
      />

      <Text style={styles.link}>
        Already have an account?{' '}
        <Link href="/(auth)/login" style={styles.loginLink}>Login</Link>
      </Text>
      <Link href="/(auth)/welcome" style={styles.backLink}>
        ‹ Choose a different account type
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
  hint: { marginTop: -8, marginBottom: 16, fontSize: 12, color: '#66737b' },
  hintError: { color: '#b42318' },
  loginLink: { color: '#1a73e8', fontWeight: '700' },
  roleLabel: { fontSize: 14, fontWeight: '700', marginBottom: 8, color: '#33453a' },
  roleOptions: { flexDirection: 'row', borderWidth: 1, borderColor: '#205744', borderRadius: 10, overflow: 'hidden', marginBottom: 12 },
  roleOption: { flex: 1, alignItems: 'center', paddingVertical: 10 },
  perks: { backgroundColor: '#f3f8f5', borderRadius: 10, padding: 12, marginBottom: 18, gap: 4 },
  perk: { color: '#2f4c3e', lineHeight: 20 },
  backLink: { marginTop: 12, textAlign: 'center', color: '#66737b' },
  roleOptionSelected: { backgroundColor: '#205744', borderColor: '#205744' },
  roleOptionText: { color: '#35443b', textTransform: 'capitalize' },
  roleOptionSelectedText: { color: '#ffffff', fontWeight: '700', textTransform: 'capitalize' },
  link: {
    marginTop: 24,
    textAlign: 'center',
    color: '#33453a',
  },
});
