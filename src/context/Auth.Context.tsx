import type { User as FirebaseUser } from '@react-native-firebase/auth';
import { onAuthStateChanged } from '@react-native-firebase/auth';
import React, { createContext, useEffect, useMemo, useState } from 'react';
import type { Role, UserProfile } from '@/data/types';
import { rnAuth } from '@/services/firebase';
import { firestoreRefs, listenDocument } from '@/services/firebase/firestore';

type AuthState = {
  user: FirebaseUser | null;
  profile: UserProfile | null;
  role: Role | null;
  loading: boolean;
  profileError: string | null;
};

export const AuthContext = createContext<AuthState | null>(null);

const PROFILE_TIMEOUT_MS = 8000;

function normalizeRole(role: Role | undefined): Role | null {
  if (role === 'asisten') return 'asprak';
  if (role === 'asprak' || role === 'aslab' || role === 'praktikan') {
    return role;
  }
  return null;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);

useEffect(
  () =>
    onAuthStateChanged(rnAuth, (nextUser) => {
      setUser(nextUser);
      setProfile(null);
      setProfileError(null);
      setLoading(!!nextUser);
    }),
  [],
);

  useEffect(() => {
    if (!user) return undefined;

    let receivedProfile = false;

    const timeout = setTimeout(() => {
      if (!receivedProfile) {
        setProfileError('Profil akun tidak ditemukan. Hubungi pengelola aplikasi.');
        setLoading(false);
      }
    }, PROFILE_TIMEOUT_MS);

    const unsubscribe = listenDocument(
      firestoreRefs.user(user.uid),
      (userProfile) => {
        if (!userProfile) {
          receivedProfile = true;
          clearTimeout(timeout);
          setProfile(null);
          setProfileError('Profil akun tidak ditemukan. Hubungi pengelola aplikasi.');
          setLoading(false);
          return;
        }
        receivedProfile = true;
        clearTimeout(timeout);
        setProfile(userProfile);
        setProfileError(null);
        setLoading(false);
      },
      () => {
        receivedProfile = true;
        clearTimeout(timeout);
        setProfileError('Gagal memuat profil akun.');
        setLoading(false);
      },
    );

    return () => {
      clearTimeout(timeout);
      unsubscribe();
    };
  }, [user]);

  const value = useMemo<AuthState>(() => {
    const role = normalizeRole(profile?.role);
    const normalizedProfile =
      profile && role ? { ...profile, role } : null;

    return {
      user,
      profile: normalizedProfile,
      role,
      loading,
      profileError,
    };
  }, [user, profile, loading, profileError]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
