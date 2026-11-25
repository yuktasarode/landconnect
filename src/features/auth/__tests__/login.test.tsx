import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';

const mockReplace = jest.fn();
const mockLinks: any[] = [];
jest.mock('expo-router', () => ({
  Link: ({ children, href }: any) => {
    mockLinks.push(href);
    return require('react').createElement(require('react-native').Text, null, children);
  },
  router: { replace: (...args: any[]) => mockReplace(...args), push: jest.fn() },
}));
jest.mock('../authService', () => ({ signIn: jest.fn() }));

import LoginScreen from '../../../../app/(auth)/login';
import { signIn } from '../authService';

const mockSignIn = signIn as jest.Mock;

describe('LoginScreen', () => {
  beforeEach(() => { jest.clearAllMocks(); mockLinks.length = 0; });

  it('offers role-specific signup entry points', async () => {
    const screen = await render(<LoginScreen />);
    expect(screen.getByText('Create a buyer account')).toBeTruthy();
    expect(screen.getByText('Sell on LandConnect')).toBeTruthy();
    expect(screen.getByText('Register as a broker')).toBeTruthy();
    expect(mockLinks).toEqual(expect.arrayContaining([
      { pathname: '/(auth)/signup', params: { role: 'buyer' } },
      { pathname: '/(auth)/signup', params: { role: 'seller' } },
      { pathname: '/(auth)/signup', params: { role: 'broker' } },
    ]));
  });

  it('signs in and goes home', async () => {
    mockSignIn.mockResolvedValue({});
    const screen = await render(<LoginScreen />);
    await fireEvent.changeText(screen.getByPlaceholderText('you@example.com'), ' a@b.com ');
    await fireEvent.changeText(screen.getByPlaceholderText('Enter your password'), 'password123');
    await fireEvent.press(screen.getByRole('button', { name: 'Login' }));
    await waitFor(() => expect(mockSignIn).toHaveBeenCalledWith('a@b.com', 'password123'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/(app)/home'));
  });
});
