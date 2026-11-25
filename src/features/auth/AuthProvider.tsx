import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
  useCallback,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../../lib/supabase';

type Profile = {
  id: string;
  full_name: string | null;
  role: 'buyer' | 'seller' | 'broker';
};

type AuthContextType = {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  /** Set when the signed-in user's profile (and therefore role) could not be loaded. */
  profileError: string | null;
  refreshProfile: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType>({
  session: null,
  user: null,
  profile: null,
  loading: true,
  profileError: null,
  refreshProfile: async () => {},
});

export function AuthProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);
  const profileRequestId = useRef(0);
  const fetchProfileRef = useRef<(userId: string) => Promise<void>>(async () => {});

  useEffect(() => {
    let mounted = true;

    async function fetchProfile(userId: string) {
      const requestId = ++profileRequestId.current;
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, role')
        .eq('id', userId)
        .single();

      if (!mounted || requestId !== profileRequestId.current) return;

      if (error) {
        console.error('Profile fetch error:', error.message);
        setProfile(null);
        setProfileError(error.message || 'Could not load your account');
        return;
      }

      setProfileError(null);
      setProfile(data);
    }
    fetchProfileRef.current = fetchProfile;

    async function initialize() {
      const requestIdAtStart = profileRequestId.current;
      const { data, error } = await supabase.auth.getSession();

      if (!mounted) return;

      if (error) {
        console.error('Session error:', error.message);
        setLoading(false);
        return;
      }

      if (requestIdAtStart === profileRequestId.current) {
        setSession(data.session);
        if (data.session?.user) await fetchProfile(data.session.user.id);
        else setProfile(null);
      }

      if (mounted) setLoading(false);
    }

    initialize();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, newSession) => {
      if (!mounted) return;

      setSession(newSession);
      profileRequestId.current += 1;

      if (!newSession) {
        setProfile(null);
        setProfileError(null);
        return;
      }

      // Schedule profile fetch outside the auth callback.
      Promise.resolve().then(() => {
        if (mounted) {
          fetchProfile(newSession.user.id);
        }
      });
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const userId = session?.user?.id;
  const refreshProfile = useCallback(async () => {
    if (userId) await fetchProfileRef.current(userId);
  }, [userId]);

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        profile,
        loading,
        profileError,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
