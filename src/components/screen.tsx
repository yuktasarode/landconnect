import type { ReactNode } from 'react';
import { KeyboardAvoidingView, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

type Props = {
  children: ReactNode;
  backgroundColor?: string;
  /** Which edges get safe-area padding (notch / status bar / home indicator). */
  edges?: Edge[];
  style?: StyleProp<ViewStyle>;
};

/**
 * Root wrapper for every screen:
 *  - SafeAreaView keeps content clear of the status bar, notch and home indicator.
 *  - KeyboardAvoidingView (inside the safe area, so the bottom inset isn't counted twice)
 *    shrinks the screen when the keyboard opens, keeping inputs and the chat composer
 *    above it. `padding` is used on both platforms because Expo apps are edge-to-edge on
 *    Android, where the window no longer resizes for the keyboard on its own.
 */
export default function Screen({ children, backgroundColor = '#f6f8f7', edges = ['top', 'bottom', 'left', 'right'], style }: Props) {
  return (
    <SafeAreaView testID="screen-safe-area" edges={edges} style={[styles.fill, { backgroundColor }, style]}>
      <KeyboardAvoidingView testID="screen-keyboard-avoider" behavior="padding" style={styles.fill}>
        {children}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
