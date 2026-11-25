import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Link, router } from 'expo-router';
import { ROLE_OPTIONS } from '../../src/features/auth/roleOptions';
import Screen from '../../src/components/screen';

export default function WelcomeScreen() {
  return (
    <Screen backgroundColor="#ffffff">
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.brand}>
        <Text style={styles.logo}>LandConnect</Text>
        <Text style={styles.tagline}>Buy, sell and broker land — all in one place.</Text>
      </View>

      <Text style={styles.prompt}>How would you like to use LandConnect?</Text>

      {ROLE_OPTIONS.map((option) => (
        <Pressable
          key={option.role}
          accessibilityRole="button"
          accessibilityLabel={option.cta}
          onPress={() => router.push({ pathname: '/(auth)/signup', params: { role: option.role } })}
          style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
        >
          <Text style={styles.icon}>{option.icon}</Text>
          <View style={styles.cardBody}>
            <Text style={styles.cardTitle}>{option.cta}</Text>
            <Text style={styles.cardText}>{option.summary}</Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </Pressable>
      ))}

      <View style={styles.divider} />
      <Text style={styles.muted}>Already have an account?</Text>
      <Link href="/(auth)/login" style={styles.signIn}>Sign in</Link>
    </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, justifyContent: 'center', padding: 24, backgroundColor: '#ffffff' },
  brand: { alignItems: 'center', marginBottom: 32 },
  logo: { fontSize: 32, fontWeight: '900', color: '#205744' },
  tagline: { marginTop: 8, fontSize: 15, color: '#5d6b63', textAlign: 'center' },
  prompt: { fontSize: 17, fontWeight: '700', color: '#1d2930', marginBottom: 14 },
  card: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#d7e3dc', borderRadius: 14, padding: 16, marginBottom: 12, backgroundColor: '#f6faf7' },
  cardPressed: { backgroundColor: '#e3efe8' },
  icon: { fontSize: 28, marginRight: 14 },
  cardBody: { flex: 1 },
  cardTitle: { fontSize: 16, fontWeight: '800', color: '#205744' },
  cardText: { marginTop: 4, color: '#5d6b63', lineHeight: 19 },
  chevron: { fontSize: 26, color: '#8aa597', marginLeft: 8 },
  divider: { height: 1, backgroundColor: '#e5ebe7', marginVertical: 24 },
  muted: { textAlign: 'center', color: '#66737b' },
  signIn: { marginTop: 8, textAlign: 'center', fontWeight: '800', color: '#205744', fontSize: 16 },
});
