import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockUseAuth = jest.fn();
const mockListProperties = jest.fn();

jest.mock('expo-router', () => ({ router: { push: (...args: any[]) => mockPush(...args), replace: (...args: any[]) => mockReplace(...args) } }));
jest.mock('../../auth/AuthProvider', () => ({ useAuth: () => mockUseAuth() }));
jest.mock('../../auth/authService', () => ({ signOut: jest.fn() }));
jest.mock('../../marketplace/services/propertyService', () => ({ listProperties: (...args: any[]) => mockListProperties(...args) }));
import DiscoverScreen from '../../../../app/(app)/home';

describe('DiscoverScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseAuth.mockReturnValue({ user: { email: 'test@example.com', id: 'user-1' }, profile: { full_name: 'Test User', role: 'seller' } });
    mockListProperties.mockResolvedValue([]);
  });
  it('renders LandConnect and discover controls', async () => {
    const { getByText, getByPlaceholderText } = await render(
  <DiscoverScreen />
);
    expect(getByText('LandConnect')).toBeTruthy();
    expect(getByPlaceholderText('Search by title or location')).toBeTruthy();
    expect(getByText(/Sell property/)).toBeTruthy();
    await waitFor(() => expect(mockListProperties).toHaveBeenCalled());
  });
  it('shows an empty state when no properties match', async () => {
    const { getByText } = await render(<DiscoverScreen />);
    await waitFor(() => expect(getByText('No properties found')).toBeTruthy());
  });
  it('opens my listings from the header', async () => {
    const { getAllByText } = await render(<DiscoverScreen />);
    fireEvent.press(getAllByText('My listings')[0]);
    expect(mockPush).toHaveBeenCalledWith('/(app)/my-listings');
  });
});
