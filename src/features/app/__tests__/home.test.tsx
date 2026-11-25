import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockUseAuth = jest.fn();
const mockListProperties = jest.fn();

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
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
  it('opens my listings from the header menu', async () => {
    const { getByLabelText, getByText } = await render(<DiscoverScreen />);
    await fireEvent.press(getByLabelText('Open menu'));
    await fireEvent.press(getByText('My listings'));
    expect(mockPush).toHaveBeenCalledWith('/(app)/my-listings');
  });
});

// Additional UI integration checks: search/filter controls, role-dependent entry points,
// error recovery, and navigation actions are exercised on the real screen component.
describe('DiscoverScreen workflow edges', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseAuth.mockReturnValue({ user: { id: 'buyer-1' }, profile: { full_name: 'Buyer Person', role: 'buyer' } });
    mockListProperties.mockResolvedValue([]);
  });
  it('updates search and filter arguments when controls change', async () => {
    const screen = await render(<DiscoverScreen />);
    await fireEvent.changeText(screen.getByPlaceholderText('Search by title or location'), 'Pune');
    await fireEvent.press(screen.getByText('Residential'));
    await waitFor(() => expect(mockListProperties).toHaveBeenLastCalledWith({ search: 'Pune', propertyType: 'residential' }));
  });
  it('does not expose seller creation action to a buyer', async () => {
    const screen = await render(<DiscoverScreen />);
    await waitFor(() => expect(mockListProperties).toHaveBeenCalled());
    expect(screen.queryByText(/Sell property/)).toBeNull();
  });
  it('renders service errors and retries through the retry control', async () => {
    mockListProperties.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([]);
    const screen = await render(<DiscoverScreen />);
    await waitFor(() => expect(screen.getByText('offline')).toBeTruthy());
    await fireEvent.press(screen.getByText('Try again'));
    await waitFor(() => expect(screen.getByText('No properties found')).toBeTruthy());
  });
  it('navigates to profile from header menu', async () => {
    const screen = await render(<DiscoverScreen />);
    await fireEvent.press(screen.getByLabelText('Open menu'));
    await fireEvent.press(screen.getByText('Profile'));
    expect(mockPush).toHaveBeenCalledWith('/(app)/profile');
  });
});
