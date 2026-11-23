import { View, Text, Button, StyleSheet } from 'react-native';
import { router } from 'expo-router';

export default function Index() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>LandConnect</Text>
      <Text>Routing diagnostic screen</Text>

      <Button
        title="Open Login"
        onPress={() => router.push('/(auth)/login')}
      />

      <View style={styles.spacer} />

      <Button
        title="Open Signup"
        onPress={() => router.push('/(auth)/signup')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    gap: 20,
    backgroundColor: '#fff',
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
  },
  spacer: {
    height: 8,
  },
});
