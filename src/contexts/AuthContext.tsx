import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { doc, onSnapshot, query, collection, where } from 'firebase/firestore';
import { auth, db, googleAuthProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import { ADMIN_EMAIL, ensureUserDocuments } from '../lib/firestoreStore';
import type { GenerationJob, UserPrivateAccount, UserProfile } from '../shared/types';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  privateAccount: UserPrivateAccount | null;
  activeReservedCredits: number;
  availableCredits: number;
  loading: boolean;
  isAdmin: boolean;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  authError: string | null;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [privateAccount, setPrivateAccount] = useState<UserPrivateAccount | null>(null);
  const [activeReservedCredits, setActiveReservedCredits] = useState(0);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    let unsubProfile: (() => void) | null = null;
    let unsubJobs: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      if (unsubProfile) unsubProfile();
      if (unsubJobs) unsubJobs();
      setAuthError(null);

      if (!user) {
        setFirebaseUser(null);
        setProfile(null);
        setPrivateAccount(null);
        setActiveReservedCredits(0);
        setLoading(false);
        return;
      }

      setFirebaseUser(user);
      try {
        const { profile: initialProfile, privateAccount: priv } = await ensureUserDocuments(user);
        setProfile(initialProfile);
        setPrivateAccount(priv);

        unsubProfile = onSnapshot(
          doc(db, 'users', user.uid),
          (snap) => {
            if (snap.exists()) {
              setProfile(snap.data() as UserProfile);
            }
          },
          (err) => handleFirestoreError(err, OperationType.GET, `users/${user.uid}`)
        );

        unsubJobs = onSnapshot(
          query(collection(db, 'generationJobs'), where('ownerId', '==', user.uid)),
          (snap) => {
            const reserved = snap.docs
              .map((d) => d.data() as GenerationJob)
              .filter((j) => j.status === 'pending' || j.status === 'queued' || j.status === 'processing')
              .reduce((acc, j) => acc + (j.creditsReserved || 0), 0);
            setActiveReservedCredits(reserved);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'generationJobs')
        );
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Failed to initialize user profile.');
      } finally {
        setLoading(false);
      }
    });

    return () => {
      unsubAuth();
      if (unsubProfile) unsubProfile();
      if (unsubJobs) unsubJobs();
    };
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in was cancelled or failed.');
    }
  }, []);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
  }, []);

  const isAdmin = Boolean(
    firebaseUser &&
      firebaseUser.email === ADMIN_EMAIL &&
      firebaseUser.emailVerified
  );

  const availableCredits = Math.max(0, (profile?.creditsBalance ?? 0) - activeReservedCredits);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        privateAccount,
        activeReservedCredits,
        availableCredits,
        loading,
        isAdmin,
        signInWithGoogle,
        signOutUser,
        authError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
