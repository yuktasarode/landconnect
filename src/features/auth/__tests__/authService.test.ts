jest.mock('../../../lib/supabase', () => ({
  supabase: {
    auth: {
      signUp: jest.fn(),
      signInWithPassword: jest.fn(),
      signOut: jest.fn(),
      getUser: jest.fn(),
    },
    from: jest.fn(),
  },
}));

import { supabase } from '../../../lib/supabase';
import {
  signUp,
  signIn,
  signOut,
  getProfile,
  validateSignupInput,
} from '../authService';

const mockedSupabase = supabase as any;

describe('authService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('signUp', () => {
    it('validates signup inputs before calling Supabase', async () => {
      expect(validateSignupInput('bad-email', 'short', 'A')).toEqual([
        'Enter a valid email address',
        'Password must be at least 8 characters',
        'Full name must be at least 2 characters',
      ]);
      await expect(signUp('bad-email', 'short', 'A')).rejects.toThrow('Enter a valid email address');
      expect(mockedSupabase.auth.signUp).not.toHaveBeenCalled();
    });

    it('calls Supabase signup with email, password and full name', async () => {
      const expectedData = {
        user: { id: 'user-123', email: 'test@example.com' },
        session: { access_token: 'token' },
      };

      mockedSupabase.auth.signUp.mockResolvedValue({
        data: expectedData,
        error: null,
      });

      const result = await signUp(
        'test@example.com',
        'password123',
        'Test User'
      );

      expect(mockedSupabase.auth.signUp).toHaveBeenCalledWith({
        email: 'test@example.com',
        password: 'password123',
        options: {
          data: {
            full_name: 'Test User',
            role: 'buyer',
          },
        },
      });

      expect(result).toEqual(expectedData);
    });

    it('supports Seller and Broker role metadata', async () => {
      mockedSupabase.auth.signUp.mockResolvedValue({ data: { user: { id: 'user-2' }, session: null }, error: null });
      await signUp('seller@example.com', 'password123', 'Seller User', 'seller');
      expect(mockedSupabase.auth.signUp).toHaveBeenCalledWith(expect.objectContaining({ options: { data: { full_name: 'Seller User', role: 'seller' } } }));
    });

    it('throws when Supabase signup fails', async () => {
      mockedSupabase.auth.signUp.mockResolvedValue({
        data: { user: null, session: null },
        error: new Error('Signup failed'),
      });

      await expect(
        signUp('test@example.com', 'password123', 'Test User')
      ).rejects.toThrow('Signup failed');
    });
  });

  describe('signIn', () => {
    it('calls Supabase password authentication', async () => {
      const expectedData = {
        user: { id: 'user-123' },
        session: { access_token: 'token' },
      };

      mockedSupabase.auth.signInWithPassword.mockResolvedValue({
        data: expectedData,
        error: null,
      });

      const result = await signIn(
        'test@example.com',
        'password123'
      );

      expect(mockedSupabase.auth.signInWithPassword).toHaveBeenCalledWith({
        email: 'test@example.com',
        password: 'password123',
      });

      expect(result).toEqual(expectedData);
    });

    it('throws when login fails', async () => {
      mockedSupabase.auth.signInWithPassword.mockResolvedValue({
        data: { user: null, session: null },
        error: new Error('Invalid credentials'),
      });

      await expect(
        signIn('test@example.com', 'wrong-password')
      ).rejects.toThrow('Invalid credentials');
    });
  });

  describe('signOut', () => {
    it('successfully logs out', async () => {
      mockedSupabase.auth.signOut.mockResolvedValue({
        error: null,
      });

      await expect(signOut()).resolves.toBeUndefined();

      expect(mockedSupabase.auth.signOut).toHaveBeenCalled();
    });

    it('throws when logout fails', async () => {
      mockedSupabase.auth.signOut.mockResolvedValue({
        error: new Error('Logout error'),
      });

      await expect(signOut()).rejects.toThrow('Logout error');
    });
  });

  describe('getProfile', () => {
    it('throws if no authenticated user exists', async () => {
      mockedSupabase.auth.getUser.mockResolvedValue({
        data: { user: null },
        error: null,
      });

      await expect(getProfile()).rejects.toThrow(
        'No authenticated user'
      );
    });

    it('throws when getUser fails', async () => {
      mockedSupabase.auth.getUser.mockResolvedValue({
        data: { user: null },
        error: new Error('Session error'),
      });

      await expect(getProfile()).rejects.toThrow('Session error');
    });

    it('fetches profile for authenticated user', async () => {
      const expectedProfile = {
        id: 'user-123',
        full_name: 'Test User',
        role: 'buyer',
      };

      mockedSupabase.auth.getUser.mockResolvedValue({
        data: {
          user: { id: 'user-123' },
        },
        error: null,
      });

      const single = jest.fn().mockResolvedValue({
        data: expectedProfile,
        error: null,
      });

      const select = jest.fn().mockReturnValue({
        eq: jest.fn().mockReturnValue({
          single,
        }),
      });

      mockedSupabase.from.mockReturnValue({ select });

      const result = await getProfile();

      expect(mockedSupabase.from).toHaveBeenCalledWith('profiles');
      expect(select).toHaveBeenCalledWith('*');
      expect(result).toEqual(expectedProfile);
    });
  });
});
