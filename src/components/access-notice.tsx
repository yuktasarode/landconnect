import { Pressable, StyleSheet, Text, View } from 'react-native';

type Action = { label: string; onPress: () => void };

/** Full-screen message for "you can't do this with your account" and load failures. */
export default function AccessNotice({ title, message, actions }: { title: string; message?: string; actions: Action[] }) {
  return (
    <View style={styles.center}>
      <Text style={styles.title}>{title}</Text>
      {message ? <Text style={styles.message}>{message}</Text> : null}
      {actions.map((action) => (
        <Pressable key={action.label} onPress={action.onPress} accessibilityRole="button" style={styles.action}>
          <Text style={styles.actionText}>{action.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 12 },
  title: { fontSize: 20, fontWeight: '800', color: '#174b3c', textAlign: 'center' },
  message: { color: '#66737b', textAlign: 'center', lineHeight: 20 },
  action: { paddingVertical: 8, paddingHorizontal: 12 },
  actionText: { color: '#205c43', fontWeight: '700' },
});
