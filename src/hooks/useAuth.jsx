import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { getSafeErrorCode } from '../lib/authHelpers';

const ONE_HOUR_MS = 60 * 60 * 1000;

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [profileError, setProfileError] = useState(null);
  const [circles, setCircles] = useState([]);
  const [circlesLoaded, setCirclesLoaded] = useState(false);
  const [circlesError, setCirclesError] = useState(null);
  const [birthday, setBirthday] = useState(null);
  const [birthdayLoaded, setBirthdayLoaded] = useState(false);
  const [isBlocked, setIsBlocked] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);
  const lastSeenAttemptRef = useRef(0);
  const loadedUserIdRef = useRef(null);

  const maybeTouchLastSeen = useCallback(async (loadedProfile) => {
    if (!supabase || !loadedProfile?.id || loadedProfile?.is_blocked) return;

    const now = Date.now();
    if (now - lastSeenAttemptRef.current < ONE_HOUR_MS) return;

    const storageKey = `ksl_last_seen_${loadedProfile.id}`;
    let storedTs = 0;
    try {
      storedTs = Number(localStorage.getItem(storageKey) || 0);
    } catch {
      storedTs = 0;
    }

    const dbTs = loadedProfile.last_seen_at
      ? new Date(loadedProfile.last_seen_at).getTime()
      : 0;
    const latestTs = Math.max(dbTs || 0, storedTs || 0);

    if (latestTs && now - latestTs < ONE_HOUR_MS) {
      lastSeenAttemptRef.current = latestTs;
      return;
    }

    lastSeenAttemptRef.current = now;
    try {
      localStorage.setItem(storageKey, String(now));
    } catch {
      // Ignore storage errors in private mode
    }

    const isoNow = new Date(now).toISOString();
    const { error } = await supabase
      .from('profiles')
      .update({ last_seen_at: isoNow })
      .eq('id', loadedProfile.id);

    if (!error) {
      setProfile((prev) =>
        prev && prev.id === loadedProfile.id
          ? { ...prev, last_seen_at: isoNow }
          : prev
      );
    }
  }, []);

  const loadUserCircles = useCallback(async (loadedProfile) => {
    if (
      !supabase ||
      !loadedProfile?.id ||
      loadedProfile.is_blocked ||
      !['member', 'admin'].includes(loadedProfile.role)
    ) {
      setCircles([]);
      setCirclesError(null);
      setCirclesLoaded(false);
      return [];
    }

    try {
      const { data, error } = await supabase.rpc('get_my_circles');
      if (error) {
        if (
          error.code === 'PGRST202' ||
          error.status === 404 ||
          String(error.message || '').includes('Could not find the function')
        ) {
          setCircles([]);
          setCirclesError(null);
          setCirclesLoaded(true);
          return [];
        }
        setCircles([]);
        setCirclesError(getSafeErrorCode(error, 'CIRCLES_LOAD'));
        setCirclesLoaded(false);
        return [];
      }
      const list = Array.isArray(data) ? data : [];
      setCircles(list);
      setCirclesError(null);
      setCirclesLoaded(true);
      return list;
    } catch (err) {
      setCircles([]);
      setCirclesError(getSafeErrorCode(err, 'CIRCLES_LOAD'));
      setCirclesLoaded(false);
      return [];
    }
  }, []);

  const loadUserBirthday = useCallback(async (loadedProfile) => {
    if (
      !supabase ||
      !loadedProfile?.id ||
      loadedProfile.is_blocked ||
      !['member', 'admin'].includes(loadedProfile.role)
    ) {
      setBirthday(null);
      setBirthdayLoaded(false);
      return null;
    }

    try {
      const { data, error } = await supabase.rpc('get_my_birthday');
      if (error) {
        setBirthday(null);
        setBirthdayLoaded(true);
        return null;
      }
      if (Array.isArray(data) && data.length > 0) {
        setBirthday(data[0]);
      } else {
        setBirthday(null);
      }
      setBirthdayLoaded(true);
      return data?.[0] ?? null;
    } catch {
      setBirthday(null);
      setBirthdayLoaded(true);
      return null;
    }
  }, []);

  const setMyBirthday = useCallback(async ({ day, month, year = null }) => {
    if (!supabase) return { error: 'Database not connected.' };
    try {
      const { error } = await supabase.rpc('set_my_birthday', {
        day: Number(day),
        month: Number(month),
        year: year ? Number(year) : null,
      });
      if (error) {
        return { error: error.message || 'Could not save birthday.' };
      }
      const updated = {
        day: Number(day),
        month: Number(month),
        year: year ? Number(year) : null,
      };
      setBirthday(updated);
      setBirthdayLoaded(true);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('ksl:birthday-updated'));
      }
      return { error: null };
    } catch (err) {
      return { error: err.message || 'Could not save birthday.' };
    }
  }, []);

  const refreshBirthday = useCallback(async () => {
    if (profile) {
      return await loadUserBirthday(profile);
    }
    return null;
  }, [profile, loadUserBirthday]);

  const fetchProfile = useCallback(
    async (userId) => {
      if (!supabase || !userId) {
        loadedUserIdRef.current = null;
        setProfile(null);
        setProfileError(null);
        setCircles([]);
        setCirclesError(null);
        setCirclesLoaded(false);
        setBirthday(null);
        setBirthdayLoaded(false);
        setProfileLoading(false);
        return null;
      }

      setProfileLoading(true);
      setProfileError(null);
      try {
        const query = () =>
          supabase
            .from('profiles')
            .select(
              'id, email, display_name, avatar_url, bio, role, is_blocked, created_at, last_seen_at'
            )
            .eq('id', userId)
            .maybeSingle();

        let { data, error } = await query();

        if (!error && !data) {
          // Check if the user is blocked (RLS hides blocked profiles)
          const { data: blockedFlag } = await supabase.rpc('is_me_blocked');
          if (blockedFlag === true) {
            loadedUserIdRef.current = null;
            setProfile(null);
            setProfileError(null);
            setCircles([]);
            setCirclesError(null);
            setCirclesLoaded(false);
            setSession(null);
            setIsBlocked(true);
            await supabase.auth.signOut();
            return null;
          }

          await new Promise((r) => setTimeout(r, 350));
          const retry = await query();
          data = retry.data;
          error = retry.error;

          if (!error && !data) {
            const { data: retryBlocked } = await supabase.rpc('is_me_blocked');
            if (retryBlocked === true) {
              loadedUserIdRef.current = null;
              setProfile(null);
              setProfileError(null);
              setCircles([]);
              setCirclesError(null);
              setCirclesLoaded(false);
              setSession(null);
              setIsBlocked(true);
              await supabase.auth.signOut();
              return null;
            }
          }
        }

        if (data?.is_blocked) {
          loadedUserIdRef.current = null;
          setProfile(null);
          setProfileError(null);
          setCircles([]);
          setCirclesError(null);
          setCirclesLoaded(false);
          setSession(null);
          setIsBlocked(true);
          await supabase.auth.signOut();
          return null;
        }

        if (error) {
          loadedUserIdRef.current = null;
          setProfile(null);
          setCircles([]);
          setCirclesError(null);
          setCirclesLoaded(false);
          setProfileError(getSafeErrorCode(error, 'ACCOUNT_LOAD'));
          return null;
        }

        if (!data) {
          loadedUserIdRef.current = null;
          setProfile(null);
          setCircles([]);
          setCirclesError(null);
          setCirclesLoaded(false);
          setProfileError('NO_PROFILE');
          return null;
        }

        setIsBlocked(false);
        setProfileError(null);
        loadedUserIdRef.current = userId;
        setProfile(data);
        await Promise.all([loadUserCircles(data), loadUserBirthday(data)]);
        if (data) {
          maybeTouchLastSeen(data);
        }
        return data;
      } catch (err) {
        loadedUserIdRef.current = null;
        setProfile(null);
        setCircles([]);
        setCirclesError(null);
        setCirclesLoaded(false);
        setBirthday(null);
        setBirthdayLoaded(false);
        setBirthday(null);
        setBirthdayLoaded(false);
        setProfileError(getSafeErrorCode(err, 'ACCOUNT_LOAD'));
        return null;
      } finally {
        setProfileLoading(false);
      }
    },
    [maybeTouchLastSeen, loadUserCircles, loadUserBirthday]
  );

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setAuthLoading(false);
      setProfileLoading(false);
      return;
    }

    let active = true;

    async function initAuth() {
      try {
        const {
          data: { session: initialSession },
        } = await supabase.auth.getSession();

        if (!active) return;
        setSession(initialSession);

        if (initialSession?.user?.id) {
          await fetchProfile(initialSession.user.id);
        } else {
          loadedUserIdRef.current = null;
          setProfile(null);
        }
      } finally {
        if (active) setAuthLoading(false);
      }
    }

    initAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);

      const nextUserId = nextSession?.user?.id || null;
      if (nextUserId) {
        setIsBlocked(false);
        if (loadedUserIdRef.current !== nextUserId) {
          setProfileLoading(true);
        }
        setTimeout(() => {
          if (active) {
            fetchProfile(nextUserId).finally(() => {
              if (active) setAuthLoading(false);
            });
          }
        }, 0);
      } else {
        loadedUserIdRef.current = null;
        setProfile(null);
        setCircles([]);
        setCirclesError(null);
        setCirclesLoaded(false);
        setBirthday(null);
        setBirthdayLoaded(false);
        setProfileLoading(false);
        setAuthLoading(false);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [fetchProfile]);

  const refreshProfile = useCallback(async () => {
    if (!session?.user?.id) return null;
    return fetchProfile(session.user.id);
  }, [fetchProfile, session]);

  const refreshCircles = useCallback(async () => {
    if (!profile) return [];
    return loadUserCircles(profile);
  }, [loadUserCircles, profile]);

  const updateDisplayName = useCallback(
    async (rawName) => {
      if (!supabase || !session?.user?.id) {
        return { error: 'You must be logged in to update your name.' };
      }

      const cleaned = rawName.trim();
      if (cleaned.length < 2) {
        return { error: 'Please enter at least 2 characters.' };
      }
      if (cleaned.length > 40) {
        return { error: 'Please keep your name under 40 characters.' };
      }

      const { data, error } = await supabase
        .from('profiles')
        .update({ display_name: cleaned })
        .eq('id', session.user.id)
        .select(
          'id, email, display_name, avatar_url, bio, role, is_blocked, created_at, last_seen_at'
        )
        .single();

      if (error) {
        return {
          error: 'Could not save your name right now. Please try again.',
        };
      }

      setProfile(data);
      return { error: null, data };
    },
    [session]
  );

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    loadedUserIdRef.current = null;
    setSession(null);
    setProfile(null);
    setProfileError(null);
    setCircles([]);
    setCirclesError(null);
    setCirclesLoaded(false);
    setBirthday(null);
    setBirthdayLoaded(false);
  }, []);

  const clearBlockedState = useCallback(() => {
    setIsBlocked(false);
  }, []);

  const role = profile?.role ?? null;
  const loading = authLoading || profileLoading;
  const profileLoadFailed =
    Boolean(session) && !loading && !isBlocked && !profile;

  const value = useMemo(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      role,
      circles,
      circlesLoaded,
      circlesError,
      birthday,
      birthdayLoaded,
      setMyBirthday,
      refreshBirthday,
      isBlocked,
      loading,
      profileError,
      profileLoadFailed,
      refreshProfile,
      refreshCircles,
      retryProfile: refreshProfile,
      updateDisplayName,
      signOut,
      clearBlockedState,
    }),
    [
      session,
      profile,
      role,
      circles,
      circlesLoaded,
      circlesError,
      birthday,
      birthdayLoaded,
      setMyBirthday,
      refreshBirthday,
      isBlocked,
      loading,
      profileError,
      profileLoadFailed,
      refreshProfile,
      refreshCircles,
      updateDisplayName,
      signOut,
      clearBlockedState,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
