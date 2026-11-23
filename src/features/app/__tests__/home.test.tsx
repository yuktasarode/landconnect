import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';

const mockReplace = jest.fn();
const mockSignOut = jest.fn();
const mockUseAuth = jest.fn();

jest.mock('expo-router', () => ({
  router: {
    replace: (...args: any[]) => mockReplace(...args),
  },
}));

jest.mock('../../auth/AuthProvider', () => ({
  useAuth: () => mockUseAuth(),
}));

jest.mock('../../auth/authService', () => ({
  signOut: (...args: any[]) => mockSignOut(...args),
}));

import HomeScreen from '../../../../app/(app)/home';

describe('HomeScreen', () => {
  beforeEach(async () => {
    jest.clearAllMocks();

    mockUseAuth.mockReturnValue({
      user: {
        email: 'test@example.com',
      },
      profile: {
        full_name: 'Test User',
        role: 'buyer',
      },
    });
  });

  it('renders user profile information', async () => {
    const { getByText } = await render(<HomeScreen />);

    expect(getByText('LandConnect')).toBeTruthy();
    expect(getByText('Welcome, Test User')).toBeTruthy();
    expect(getByText('Email: test@example.com')).toBeTruthy();
    expect(getByText('Role: buyer')).toBeTruthy();
  });

  it('shows fallback name and role when profile is missing', async () => {
    mockUseAuth.mockReturnValue({
      user: { email: 'test@example.com' },
      profile: null,
    });

    const { getByText } = await render(<HomeScreen />);

    expect(getByText('Welcome, User')).toBeTruthy();
    expect(getByText('Role: Loading...')).toBeTruthy();
  });

  it('logs out and navigates to login', async () => {
    mockSignOut.mockResolvedValue(undefined);

    const { getByText } = await render(<HomeScreen />);

    fireEvent.press(getByText('Logout'));

    await waitFor(async () => {
      expect(mockSignOut).toHaveBeenCalled();
      expect(mockReplace).toHaveBeenCalledWith('/(auth)/login');
    });
  });

  it('handles logout failure without navigating', async () => {
    mockSignOut.mockRejectedValue(new Error('Logout failed'));

    const { getByText } = await render(<HomeScreen />);

    fireEvent.press(getByText('Logout'));

    await waitFor(async () => {
      expect(mockSignOut).toHaveBeenCalled();
    });

    expect(mockReplace).not.toHaveBeenCalled();
  });
});
