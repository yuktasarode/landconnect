import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  Link: ({ children }: any) => require('react').createElement(require('react-native').Text, null, children),
  router: { push: (...args: any[]) => mockPush(...args), replace: jest.fn() },
}));

import WelcomeScreen from '../../../../app/(auth)/welcome';

describe('WelcomeScreen', () => {
  beforeEach(() => jest.clearAllMocks());

  it.each([
    ['Buy land', 'buyer'],
    ['Sell your land', 'seller'],
    ['Join as a broker', 'broker'],
  ])('"%s" opens signup with role=%s', async (label, role) => {
    const screen = await render(<WelcomeScreen />);
    await fireEvent.press(screen.getByRole('button', { name: label }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/(auth)/signup', params: { role } });
  });

  it('offers a sign-in link for existing users', async () => {
    const screen = await render(<WelcomeScreen />);
    expect(screen.getByText('Sign in')).toBeTruthy();
  });
});

describe('WelcomeScreen content', () => {
  it('shows every role card with its summary', async () => {
    const { ROLE_OPTIONS } = require('../roleOptions');
    const screen = await render(<WelcomeScreen />);
    for (const option of ROLE_OPTIONS) {
      expect(screen.getByText(option.cta)).toBeTruthy();
      expect(screen.getByText(option.summary)).toBeTruthy();
    }
  });
});
