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
const ids = { buyer: 'buyer-test-001', seller: 'seller-test-001', broker: 'broker-test-001' } as const;
/** Someone else's listing: the seller's for buyer/broker, the broker's for the seller. */
const otherOwner = (role: Role) => (role === 'seller' ? ids.broker : ids.seller);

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

function listing(ownerId: string, status = 'active') {
  mockParams = { id: baseProperty.id };
  mockGetProperty.mockResolvedValue({ ...baseProperty, owner_id: ownerId, status, property_images: [] });
}

// ── Screen matrix ───────────────────────────────────────────────────────────
// For each screen: how to open it for a role, then what that role must see / must not see.
type Text = string | RegExp;
type Screen = { open: (role: Role) => React.ReactElement; afterRender?: (s: any) => Promise<void>; waitFor?: Text };

const SCREENS: Record<string, Screen> = {
  'Discover + menu': {
    open: () => <DiscoverScreen />,
    afterRender: async (s) => { await fireEvent.press(s.getByLabelText('Open menu')); },
  },
  Profile: { open: () => <ProfileScreen /> },
  'Create listing': { open: () => <CreateListingScreen /> },
  'My listings': { open: () => <MyListingsScreen /> },
  "Someone else's active listing": { open: (r) => { listing(otherOwner(r)); return <PropertyDetailScreen />; }, waitFor: /About this property/ },
  "Someone else's sold listing": { open: (r) => { listing(otherOwner(r), 'sold'); return <PropertyDetailScreen />; }, waitFor: /About this property/ },
  'Own listing': { open: (r) => { listing(ids[r]); return <PropertyDetailScreen />; }, waitFor: /About this property/ },
  "Edit someone else's listing": { open: (r) => { listing(otherOwner(r)); return <EditListingScreen />; }, waitFor: /You can only edit/ },
  'Edit own listing': { open: (r) => { listing(ids[r]); return <EditListingScreen />; }, waitFor: /Save changes|You can only edit/ },
};

type Expectation = { shows: Text[]; hides: Text[] };
const seller: Record<string, Expectation> = {
  'Discover + menu':               { shows: ['Messages', 'Profile', 'Log out', 'My listings', /Sell property/], hides: [] },
  Profile:                         { shows: ['My listings', 'Messages', 'Log out'], hides: [] },
  'Create listing':                { shows: ['Publish listing', 'Listing title *'], hides: [/not enabled/] },
  'My listings':                   { shows: ['＋ Create'], hides: [/Listings are for sellers/] },
  "Someone else's active listing": { shows: ['Contact owner'], hides: ['Edit listing'] },
  "Someone else's sold listing":   { shows: [/no longer available/], hides: ['Contact owner', 'Edit listing'] },
  'Own listing':                   { shows: ['Edit listing'], hides: ['Contact owner'] },
  "Edit someone else's listing":   { shows: ['You can only edit your own listings'], hides: ['Save changes'] },
  'Edit own listing':              { shows: ['Save changes'], hides: [/You can only edit/] },
};

const UI_MATRIX: Record<Role, Record<string, Expectation>> = {
  buyer: {
    'Discover + menu':               { shows: ['Messages', 'Profile', 'Log out', 'Hello, Test · Buyer'], hides: ['My listings', /Sell property/] },
    Profile:                         { shows: ['Buyer', 'Messages', 'Log out'], hides: ['My listings'] },
    'Create listing':                { shows: ['Selling is not enabled for buyer accounts.'], hides: ['Publish listing'] },
    'My listings':                   { shows: ['Listings are for sellers and brokers'], hides: ['＋ Create'] },
    "Someone else's active listing": { shows: ['Contact owner'], hides: ['Edit listing'] },
    "Someone else's sold listing":   { shows: [/no longer available/], hides: ['Contact owner', 'Edit listing'] },
    // A buyer can never own a listing (the database refuses), but if one existed the UI still treats them as owner.
    'Own listing':                   { shows: ['Edit listing'], hides: ['Contact owner'] },
    "Edit someone else's listing":   { shows: ['You can only edit your own listings'], hides: ['Save changes'] },
    'Edit own listing':              { shows: ['Save changes'], hides: [] },
  },
  seller: {
    ...seller,
    'Discover + menu': { ...seller['Discover + menu'], shows: [...seller['Discover + menu'].shows, 'Hello, Test · Seller'] },
    Profile: { ...seller.Profile, shows: [...seller.Profile.shows, 'Seller'] },
  },
  broker: {
    ...seller,
    'Discover + menu': { ...seller['Discover + menu'], shows: [...seller['Discover + menu'].shows, 'Hello, Test · Broker'] },
    Profile: { ...seller.Profile, shows: [...seller.Profile.shows, 'Broker'] },
  },
};

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mockListProperties.mockResolvedValue([]);
  mockListMyProperties.mockResolvedValue([]);
  mockStartConversation.mockResolvedValue('conv-1');
  mockUpdateProperty.mockResolvedValue({});
});

const cases = (Object.keys(UI_MATRIX) as Role[]).flatMap((role) =>
  Object.entries(UI_MATRIX[role]).map(([screen, expected]) => [role, screen, expected] as const));

describe('UI matrix: role × screen → what is shown / hidden', () => {
  it.each(cases)('%s · %s', async (role, screenName, expected) => {
    signInAs(role);
    const screen = SCREENS[screenName];
    const s = await render(screen.open(role));
    if (screen.waitFor) await waitFor(() => expect(s.getByText(screen.waitFor!)).toBeTruthy());
    if (screen.afterRender) await screen.afterRender(s);
    for (const text of expected.shows) expect(s.queryByText(text)).not.toBeNull();
    for (const text of expected.hides) expect(s.queryByText(text)).toBeNull();
  });
});

// ── Data-access matrix ──────────────────────────────────────────────────────
// What each role's screens actually ask the backend for.
describe.each<Role>(['buyer', 'seller', 'broker'])('data access matrix: %s', (role) => {
  const sells = role !== 'buyer';

  it(`My listings ${sells ? 'loads only their own listings' : 'fetches nothing'}`, async () => {
    signInAs(role);
    await render(<MyListingsScreen />);
    if (sells) await waitFor(() => expect(mockListMyProperties).toHaveBeenCalledWith(ids[role]));
    else expect(mockListMyProperties).not.toHaveBeenCalled();
  });

  it('Contact owner opens a chat with that listing\'s owner', async () => {
    signInAs(role);
    listing(otherOwner(role));
    const s = await render(<PropertyDetailScreen />);
    await waitFor(() => expect(s.getByText('Contact owner')).toBeTruthy());
    await fireEvent.press(s.getByText('Contact owner'));
    await waitFor(() => expect(mockStartConversation).toHaveBeenCalledWith(otherOwner(role), baseProperty.id));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/(app)/messages/[conversationId]', params: { conversationId: 'conv-1' } });
  });

  it('can never save edits to someone else\'s listing', async () => {
    signInAs(role);
    listing(otherOwner(role));
    const s = await render(<EditListingScreen />);
    await waitFor(() => expect(s.getByText('You can only edit your own listings')).toBeTruthy());
    expect(mockUpdateProperty).not.toHaveBeenCalled();
  });

  if (sells) {
    it('saves edits to their own listing', async () => {
      signInAs(role);
      listing(ids[role]);
      const s = await render(<EditListingScreen />);
      await waitFor(() => expect(s.getByText('Save changes')).toBeTruthy());
      await fireEvent.press(s.getByText('Save changes'));
      await waitFor(() => expect(mockUpdateProperty).toHaveBeenCalledWith(baseProperty.id, expect.objectContaining({ title: baseProperty.title })));
    });
  }
});

// ── Edge cases ──────────────────────────────────────────────────────────────
describe('edge case 1: deep links past the UI', () => {
  it('buyer opening My listings directly is sent back to Discover', async () => {
    signInAs('buyer');
    const s = await render(<MyListingsScreen />);
    await fireEvent.press(s.getByText('Back to Discover'));
    expect(mockReplace).toHaveBeenCalledWith('/(app)/home');
  });
});

describe('edge case 2: role could not be loaded after login', () => {
  it('create listing shows the error with a retry instead of spinning forever', async () => {
    signInAs('seller');
    mockAuth = { ...mockAuth, profile: null, profileError: 'permission denied for table profiles' };
    const s = await render(<CreateListingScreen />);
    expect(s.getByText("We couldn't load your account")).toBeTruthy();
    expect(s.getByText('permission denied for table profiles')).toBeTruthy();
    await fireEvent.press(s.getByText('Try again'));
    expect(mockAuth.refreshProfile).toHaveBeenCalled();
  });

  it('Discover hides selling and My listings until the role is known', async () => {
    signInAs('seller');
    mockAuth = { ...mockAuth, profile: null };
    const s = await render(<DiscoverScreen />);
    expect(s.queryByText(/Sell property/)).toBeNull();
    await fireEvent.press(s.getByLabelText('Open menu'));
    expect(s.queryByText('My listings')).toBeNull();
  });
});

describe('login / signup screens', () => {
  it.each<Role>(['buyer', 'seller', 'broker'])('redirect a signed-in %s to the app', async (role) => {
    signInAs(role);
    const s = await render(<AuthLayout />);
    expect(s.getByText('REDIRECT /(app)/home')).toBeTruthy();
  });

  it('stay available when signed out', async () => {
    mockAuth = { session: null, loading: false };
    const s = await render(<AuthLayout />);
    expect(s.getByText('AUTH STACK')).toBeTruthy();
  });
});
