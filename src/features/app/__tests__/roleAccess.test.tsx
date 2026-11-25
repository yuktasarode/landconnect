import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { property as baseProperty } from '../../../test/fixtures/properties';

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();
let mockParams: Record<string, string> = {};
let mockAuth: any = {};

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-router', () => {
  const { Text } = require('react-native');
  return {
    router: { push: (...a: any[]) => mockPush(...a), replace: (...a: any[]) => mockReplace(...a), back: () => mockBack() },
    useLocalSearchParams: () => mockParams,
    Redirect: ({ href }: { href: string }) => <Text>{`REDIRECT ${href}`}</Text>,
    Stack: () => <Text>AUTH STACK</Text>,
  };
});
jest.mock('expo-image-picker', () => ({ requestMediaLibraryPermissionsAsync: jest.fn(), launchImageLibraryAsync: jest.fn() }));
jest.mock('../../auth/AuthProvider', () => ({ useAuth: () => mockAuth }));
jest.mock('../../auth/authService', () => ({ signOut: jest.fn() }));
jest.mock('../../propertyLocation/components/PropertyLocationPreview', () => () => null);

const mockListProperties = jest.fn();
const mockListMyProperties = jest.fn();
const mockGetProperty = jest.fn();
const mockUpdateProperty = jest.fn();
const mockCreateProperty = jest.fn();
jest.mock('../../marketplace/services/propertyService', () => ({
  listProperties: (...a: any[]) => mockListProperties(...a),
  listMyProperties: (...a: any[]) => mockListMyProperties(...a),
  getProperty: (...a: any[]) => mockGetProperty(...a),
  updateProperty: (...a: any[]) => mockUpdateProperty(...a),
  createProperty: (...a: any[]) => mockCreateProperty(...a),
  uploadPropertyImage: jest.fn(),
  setPropertyStatus: jest.fn(),
  validatePropertyDraft: () => [],
}));
const mockStartConversation = jest.fn();
jest.mock('../../messaging/services/conversationService', () => ({ startConversation: (...a: any[]) => mockStartConversation(...a) }));

import DiscoverScreen from '../../../../app/(app)/home';
import ProfileScreen from '../../../../app/(app)/profile';
import CreateListingScreen from '../../../../app/(app)/create-listing';
import MyListingsScreen from '../../../../app/(app)/my-listings';
import EditListingScreen from '../../../../app/(app)/edit-listing/[id]';
import PropertyDetailScreen from '../../../../app/(app)/property/[id]';
import AuthLayout from '../../../../app/(auth)/_layout';

type Role = 'buyer' | 'seller' | 'broker';
const ids: Record<Role, string> = { buyer: 'buyer-test-001', seller: 'seller-test-001', broker: 'broker-test-001' };

function signInAs(role: Role) {
  mockAuth = {
    session: { user: { id: ids[role] } },
    user: { id: ids[role], email: `${role}@example.com` },
    profile: { id: ids[role], full_name: `Test ${role}`, role },
    loading: false,
    profileError: null,
    refreshProfile: jest.fn(),
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mockListProperties.mockResolvedValue([]);
  mockListMyProperties.mockResolvedValue([]);
});

describe.each<Role>(['buyer', 'seller', 'broker'])('%s home & profile', (role) => {
  const sells = role !== 'buyer';

  it(`${sells ? 'shows' : 'hides'} selling actions on Discover and labels the role`, async () => {
    signInAs(role);
    const screen = await render(<DiscoverScreen />);
    expect(screen.getByText(new RegExp(`Hello, Test · ${role}`, 'i'))).toBeTruthy();
    expect(!!screen.queryByText(/Sell property/)).toBe(sells);
    await fireEvent.press(screen.getByLabelText('Open menu'));
    expect(screen.getByText('Messages')).toBeTruthy();
    expect(screen.getByText('Profile')).toBeTruthy();
    expect(!!screen.queryByText('My listings')).toBe(sells);
  });

  it(`${sells ? 'shows' : 'hides'} My listings on the profile`, async () => {
    signInAs(role);
    const screen = await render(<ProfileScreen />);
    expect(screen.getByText(role[0].toUpperCase() + role.slice(1))).toBeTruthy();
    expect(!!screen.queryByText('My listings')).toBe(sells);
    expect(screen.getByText('Messages')).toBeTruthy();
  });

  it(`${sells ? 'can' : 'cannot'} open the create-listing form`, async () => {
    signInAs(role);
    const screen = await render(<CreateListingScreen />);
    expect(!!screen.queryByText('Publish listing')).toBe(sells);
    expect(!!screen.queryByText('Selling is not enabled for buyer accounts.')).toBe(!sells);
  });
});

describe('edge case 1: deep links past the UI', () => {
  it('buyer opening My listings directly is blocked and nothing is fetched', async () => {
    signInAs('buyer');
    const screen = await render(<MyListingsScreen />);
    expect(screen.getByText('Listings are for sellers and brokers')).toBeTruthy();
    expect(mockListMyProperties).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText('Back to Discover'));
    expect(mockReplace).toHaveBeenCalledWith('/(app)/home');
  });

  it('seller and broker load only their own listings', async () => {
    for (const role of ['seller', 'broker'] as const) {
      signInAs(role);
      await render(<MyListingsScreen />);
      await waitFor(() => expect(mockListMyProperties).toHaveBeenLastCalledWith(ids[role]));
    }
  });

  it("broker opening a seller's edit link cannot see or save the form", async () => {
    signInAs('broker');
    mockParams = { id: baseProperty.id };
    mockGetProperty.mockResolvedValue({ ...baseProperty, owner_id: ids.seller, property_images: [] });
    const screen = await render(<EditListingScreen />);
    await waitFor(() => expect(screen.getByText('You can only edit your own listings')).toBeTruthy());
    expect(screen.queryByText('Save changes')).toBeNull();
    expect(mockUpdateProperty).not.toHaveBeenCalled();
  });

  it('owner can open and save their own listing', async () => {
    signInAs('seller');
    mockParams = { id: baseProperty.id };
    mockGetProperty.mockResolvedValue({ ...baseProperty, owner_id: ids.seller, property_images: [] });
    mockUpdateProperty.mockResolvedValue({});
    const screen = await render(<EditListingScreen />);
    await waitFor(() => expect(screen.getByText('Save changes')).toBeTruthy());
    await fireEvent.press(screen.getByText('Save changes'));
    await waitFor(() => expect(mockUpdateProperty).toHaveBeenCalledWith(baseProperty.id, expect.objectContaining({ title: baseProperty.title })));
  });
});

describe('property detail duties', () => {
  it.each<Role>(['buyer', 'broker'])('%s can contact the owner of an active listing', async (role) => {
    signInAs(role);
    mockParams = { id: baseProperty.id };
    mockGetProperty.mockResolvedValue({ ...baseProperty, owner_id: ids.seller, property_images: [] });
    mockStartConversation.mockResolvedValue('conv-1');
    const screen = await render(<PropertyDetailScreen />);
    await waitFor(() => expect(screen.getByText('Contact owner')).toBeTruthy());
    expect(screen.queryByText('Edit listing')).toBeNull();
    await fireEvent.press(screen.getByText('Contact owner'));
    await waitFor(() => expect(mockStartConversation).toHaveBeenCalledWith(ids.seller, baseProperty.id));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/(app)/messages/[conversationId]', params: { conversationId: 'conv-1' } });
  });

  it('owner sees Edit listing instead of Contact owner', async () => {
    signInAs('seller');
    mockParams = { id: baseProperty.id };
    mockGetProperty.mockResolvedValue({ ...baseProperty, owner_id: ids.seller, property_images: [] });
    const screen = await render(<PropertyDetailScreen />);
    await waitFor(() => expect(screen.getByText('Edit listing')).toBeTruthy());
    expect(screen.queryByText('Contact owner')).toBeNull();
  });

  it('nobody is offered Contact owner on a sold listing', async () => {
    signInAs('buyer');
    mockParams = { id: baseProperty.id };
    mockGetProperty.mockResolvedValue({ ...baseProperty, owner_id: ids.seller, status: 'sold', property_images: [] });
    const screen = await render(<PropertyDetailScreen />);
    await waitFor(() => expect(screen.getByText(/no longer available/)).toBeTruthy());
    expect(screen.queryByText('Contact owner')).toBeNull();
  });
});

describe('edge case 2: role could not be loaded after login', () => {
  it('create listing shows the error with a retry instead of spinning forever', async () => {
    signInAs('seller');
    mockAuth = { ...mockAuth, profile: null, profileError: 'permission denied for table profiles' };
    const screen = await render(<CreateListingScreen />);
    expect(screen.getByText("We couldn't load your account")).toBeTruthy();
    expect(screen.getByText('permission denied for table profiles')).toBeTruthy();
    await fireEvent.press(screen.getByText('Try again'));
    expect(mockAuth.refreshProfile).toHaveBeenCalled();
  });

  it('Discover hides selling and My listings until the role is known', async () => {
    signInAs('seller');
    mockAuth = { ...mockAuth, profile: null };
    const screen = await render(<DiscoverScreen />);
    expect(screen.queryByText(/Sell property/)).toBeNull();
    await fireEvent.press(screen.getByLabelText('Open menu'));
    expect(screen.queryByText('My listings')).toBeNull();
  });
});

describe('login / signup screens', () => {
  it('redirect a signed-in user of any role to the app', async () => {
    for (const role of ['buyer', 'seller', 'broker'] as const) {
      signInAs(role);
      const screen = await render(<AuthLayout />);
      expect(screen.getByText('REDIRECT /(app)/home')).toBeTruthy();
    }
  });

  it('stay available when signed out', async () => {
    mockAuth = { session: null, loading: false };
    const screen = await render(<AuthLayout />);
    expect(screen.getByText('AUTH STACK')).toBeTruthy();
  });
});
