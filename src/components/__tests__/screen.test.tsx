import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { render } from '@testing-library/react-native';

jest.mock('expo-router', () => {
  const { Text } = require('react-native');
  return { router: { replace: jest.fn(), push: jest.fn() }, Link: ({ children }: any) => <Text>{children}</Text>, useLocalSearchParams: () => ({}) };
});
jest.mock('../../features/auth/authService', () => ({ signIn: jest.fn(), signUp: jest.fn() }));

import Screen from '../screen';
import LoginScreen from '../../../app/(auth)/login';
import SignupScreen from '../../../app/(auth)/signup';

/** True when `node` has an ancestor with this testID. */
function insideTestId(node: any, testID: string) {
  for (let p = node.parent; p; p = p.parent) if (p.props?.testID === testID) return true;
  return false;
}

describe('Screen wrapper', () => {
  it('nests a padding-mode KeyboardAvoidingView inside the SafeAreaView', async () => {
    const s = await render(<Screen><Text>content</Text></Screen>);
    const avoider = s.getByTestId('screen-keyboard-avoider');
    // behavior="padding" is the only mode that adds a paddingBottom (0 until the keyboard opens).
    expect(StyleSheet.flatten(avoider.props.style)).toHaveProperty('paddingBottom', 0);
    expect(insideTestId(avoider, 'screen-safe-area')).toBe(true);
    expect(insideTestId(s.getByText('content'), 'screen-keyboard-avoider')).toBe(true);
  });

  it.each([
    ['login', LoginScreen, ['you@example.com', 'Enter your password']],
    ['signup', SignupScreen, ['e.g. Priya Sharma', 'you@example.com', 'Create a password']],
  ] as const)('%s inputs sit inside the keyboard-avoiding safe area', async (_name, Component, placeholders) => {
    const s = await render(<Component />);
    for (const placeholder of placeholders) {
      const input = s.getByPlaceholderText(placeholder);
      expect(insideTestId(input, 'screen-keyboard-avoider')).toBe(true);
      expect(insideTestId(input, 'screen-safe-area')).toBe(true);
    }
  });
});
