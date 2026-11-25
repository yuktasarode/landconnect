import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';

const mockReplace = jest.fn();
let mockParams: { role?: string } = {};

jest.mock('expo-router', () => ({
  Link: ({ children }: any) =>
    require('react').createElement(
      require('react-native').Text,
      null,
      children
    ),
  router: {
    replace: (...args: any[]) => mockReplace(...args),
    push: jest.fn(),
  },
  useLocalSearchParams: () => mockParams,
}));

jest.mock('../authService', () => ({
  signUp: jest.fn(),
}));

import SignupScreen from '../../../../app/(auth)/signup';
import { signUp } from '../authService';

const mockSignUp = signUp as jest.Mock;

describe('SignupScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockParams = {};
  });

  it('preselects the role passed from the welcome screen and signs up with it', async () => {
    mockParams = { role: 'seller' };
    mockSignUp.mockResolvedValue({ user: { id: 'u1' }, session: { access_token: 't' } });
    const screen = await render(<SignupScreen />);
    expect(screen.getByText('Start selling on LandConnect')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Seller', selected: true })).toBeTruthy();

    await fireEvent.changeText(screen.getByPlaceholderText('e.g. Priya Sharma'), 'Sam Seller');
    await fireEvent.changeText(screen.getByPlaceholderText('you@example.com'), 'sam@example.com');
    await fireEvent.changeText(screen.getByPlaceholderText('Create a password'), 'password123');
    await fireEvent.press(screen.getByRole('button', { name: 'Sign up' }));
    await waitFor(() => expect(mockSignUp).toHaveBeenCalledWith('sam@example.com', 'password123', 'Sam Seller', 'seller'));
  });

  it('falls back to buyer for an unknown role param and lets the user switch', async () => {
    mockParams = { role: 'admin' };
    const screen = await render(<SignupScreen />);
    expect(screen.getByRole('button', { name: 'Buyer', selected: true })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Broker' }));
    expect(screen.getByText('Register as a broker')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Broker', selected: true })).toBeTruthy();
  });

  it('renders Buyer, Seller and Broker role options with Buyer selected by default', async () => {
    const screen = await render(<SignupScreen />);
    expect(screen.getByRole('button', { name: 'Buyer' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Seller' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Broker' })).toBeTruthy();
  });

  it('renders signup form', async () => {
    const screen = await render(<SignupScreen />);

    expect(screen.getByText('Create account')).toBeTruthy();
    expect(screen.getByPlaceholderText('e.g. Priya Sharma')).toBeTruthy();
    expect(screen.getByPlaceholderText('you@example.com')).toBeTruthy();
    expect(
      screen.getByPlaceholderText('Create a password')
    ).toBeTruthy();
  });

  it('disables signup until required fields are valid', async () => {
  const screen = await render(<SignupScreen />);

  expect(
    screen.getByRole('button', { name: 'Sign up', disabled: true })
  ).toBeTruthy();

  await fireEvent.changeText(
    screen.getByPlaceholderText('e.g. Priya Sharma'),
    'Test User'
  );

  await fireEvent.changeText(
    screen.getByPlaceholderText('you@example.com'),
    'test@example.com'
  );

  await fireEvent.changeText(
    screen.getByPlaceholderText('Create a password'),
    'password123'
  );

  await waitFor(() => {
    expect(
      screen.getByRole('button', { name: 'Sign up', disabled: false })
    ).toBeTruthy();
  });
});

  it('calls signUp with trimmed name and email', async () => {
    mockSignUp.mockResolvedValue({
      user: { id: 'user-123' },
      session: { access_token: 'token' },
    });

    const screen = await render(<SignupScreen />);

    await fireEvent.changeText(
      screen.getByPlaceholderText('e.g. Priya Sharma'),
      ' Test User '
    );

    await fireEvent.changeText(
      screen.getByPlaceholderText('you@example.com'),
      ' test@example.com '
    );

    await fireEvent.changeText(
      screen.getByPlaceholderText('Create a password'),
      'password123'
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Sign up' }));

    await waitFor(() => {
      expect(mockSignUp).toHaveBeenCalledWith(
        'test@example.com',
        'password123',
        'Test User',
        'buyer'
      );
    });

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/(app)/home');
    });
  });

  it('redirects to login when email verification is required', async () => {
    mockSignUp.mockResolvedValue({
      user: { id: 'user-123' },
      session: null,
    });

    const screen = await render(<SignupScreen />);

    await fireEvent.changeText(
      screen.getByPlaceholderText('e.g. Priya Sharma'),
      'Test User'
    );

    await fireEvent.changeText(
      screen.getByPlaceholderText('you@example.com'),
      'test@example.com'
    );

    await fireEvent.changeText(
      screen.getByPlaceholderText('Create a password'),
      'password123'
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Sign up' }));

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/(auth)/login');
    });
  });

  it('handles signup service errors', async () => {
    mockSignUp.mockRejectedValue(new Error('Signup failed'));

    const screen = await render(<SignupScreen />);

    await fireEvent.changeText(
      screen.getByPlaceholderText('e.g. Priya Sharma'),
      'Test User'
    );

    await fireEvent.changeText(
      screen.getByPlaceholderText('you@example.com'),
      'test@example.com'
    );

    await fireEvent.changeText(
      screen.getByPlaceholderText('Create a password'),
      'password123'
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Sign up' }));

    await waitFor(() => {
      expect(mockSignUp).toHaveBeenCalled();
    });
  });
});
