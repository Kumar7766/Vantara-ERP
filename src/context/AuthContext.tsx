
import {
  EmailAuthProvider,
  linkWithCredential,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  type User,
} from 'firebase/auth';

import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';

import {
  auth,
  BOOTSTRAPPED_SUPER_ADMIN_EMAIL,
  db,
  signInWithGoogle,
  signOutUser,
} from '../lib/firebase';

import {
  ALL_PERMISSIONS,
  type Employee,
  type PermissionKey,
  type UserProfile,
} from '../types/erp';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  authError: string | null;
  isSuperAdmin: boolean;
  isActiveStaff: boolean;
  hasPermission: (key: PermissionKey) => boolean;

  login: () => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<boolean>;
  sendVerificationEmail: () => Promise<boolean>;
  linkEmailPassword: (password: string) => Promise<boolean>;

  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function getFriendlyAuthError(error: unknown): string {
  const code = (error as { code?: string })?.code;

  switch (code) {
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';

    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
      return 'Incorrect email or password.';

    case 'auth/too-many-requests':
      return 'Too many attempts. Please try again later.';

    case 'auth/network-request-failed':
      return 'Network error. Please check your internet connection.';

    case 'auth/user-disabled':
      return 'This account has been disabled. Contact your Super Admin.';

    case 'auth/popup-closed-by-user':
      return '';

    default:
      return 'Authentication failed. Please try again.';
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  async function resolveUserProfile(user: User): Promise<UserProfile> {
    const email = (user.email || '').toLowerCase();

    const isBootstrapAdmin =
      user.emailVerified &&
      email === BOOTSTRAPPED_SUPER_ADMIN_EMAIL.toLowerCase();

    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);

    if (snap.exists()) {
      const existing = snap.data() as UserProfile;

      if (
        isBootstrapAdmin &&
        (existing.role !== 'super_admin' ||
          existing.status !== 'active')
      ) {
        const updated = {
          ...existing,
          role: 'super_admin' as const,
          status: 'active' as const,
          permissions: ALL_PERMISSIONS.map((p) => p.key),
        };

        await updateDoc(userRef, {
          role: 'super_admin',
          status: 'active',
          permissions: updated.permissions,
          updatedAt: serverTimestamp(),
        });

        return updated;
      }

      return existing;
    }

    if (isBootstrapAdmin) {
      const newAdmin: UserProfile = {
        uid: user.uid,
        email: user.email || BOOTSTRAPPED_SUPER_ADMIN_EMAIL,
        displayName: user.displayName || 'Super Admin',
        role: 'super_admin',
        status: 'active',
        permissions: ALL_PERMISSIONS.map((p) => p.key),
      };

      await setDoc(userRef, {
        ...newAdmin,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      return newAdmin;
    }

    let matchedEmployee: Employee | null = null;

    if (user.emailVerified && user.email) {
      const empSnap = await getDocs(
        query(
          collection(db, 'employees'),
          where('email', '==', user.email),
          limit(1)
        )
      );

      if (!empSnap.empty) {
        matchedEmployee = empSnap.docs[0].data() as Employee;
      }
    }

    const newProfile: UserProfile = {
      uid: user.uid,
      email: user.email || '',
      displayName:
        user.displayName || user.email?.split('@')[0] || 'User',
      role: 'pending',
      employeeId: matchedEmployee?.id,
      status: 'pending',
      permissions: [],
    };

    await setDoc(userRef, {
      ...newProfile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (matchedEmployee && !matchedEmployee.linkedUid) {
      try {
        await updateDoc(doc(db, 'employees', matchedEmployee.id), {
          linkedUid: user.uid,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Non-fatal if employee slot is already bound.
      }
    }

    return newProfile;
  }

  // Send verification email to the currently signed-in user.
  const sendVerificationEmail = async (): Promise<boolean> => {
    const user = auth.currentUser;

    if (!user) {
      setAuthError('Please sign in first.');
      return false;
    }

    try {
      await user.reload();

      const refreshedUser = auth.currentUser;

      if (!refreshedUser) {
        setAuthError('Please sign in again.');
        return false;
      }

      if (refreshedUser.emailVerified) {
        setAuthError('Your email is already verified.');
        return true;
      }

      await sendEmailVerification(refreshedUser);

      setAuthError(null);
      return true;
    } catch (error) {
      console.error('Verification email error:', error);
      setAuthError(getFriendlyAuthError(error));
      return false;
    }
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthError(null);

      if (!user) {
        setProfile(null);
        setAuthReady(true);
        return;
      }

      try {
        console.log('FIREBASE AUTH DEBUG:', {
          uid: user.uid,
          email: user.email,
          emailVerified: user.emailVerified,
          providers: user.providerData.map((p) => p.providerId),
        });

        const resolved = await resolveUserProfile(user);
        setProfile(resolved);
      } catch (err) {
        console.error('Failed to resolve user profile:', err);

        setAuthError(
          'Unable to load your workspace profile. Please check your connection and sign in again.'
        );

        setProfile(null);
      } finally {
        setAuthReady(true);
      }
    });

    return unsub;
  }, []);

  // Google sign-in
  const login = async () => {
    setAuthError(null);

    try {
      await signInWithGoogle();
    } catch (err) {
      const message = getFriendlyAuthError(err);

      if (message) {
        setAuthError(message);
      }
    }
  };

  // Email and password sign-in
  const loginWithEmail = async (
    email: string,
    password: string
  ) => {
    setAuthError(null);

    try {
      await signInWithEmailAndPassword(
        auth,
        email.trim(),
        password
      );
    } catch (err) {
      setAuthError(getFriendlyAuthError(err));
    }
  };

  // Password reset
  const resetPassword = async (
    email: string
  ): Promise<boolean> => {
    setAuthError(null);

    if (!email.trim()) {
      setAuthError('Please enter your email address first.');
      return false;
    }

    try {
      await sendPasswordResetEmail(auth, email.trim());
      return true;
    } catch (err) {
      setAuthError(getFriendlyAuthError(err));
      return false;
    }
  };

  // Link a password to the currently signed-in Google account.
  const linkEmailPassword = async (
    password: string
  ): Promise<boolean> => {
    setAuthError(null);

    const user = auth.currentUser;

    if (!user || !user.email) {
      setAuthError('Please sign in with Google first.');
      return false;
    }

    if (!user.emailVerified) {
      setAuthError('Please verify your email before setting a password.');
      return false;
    }

    if (
      user.providerData.some(
        (provider) => provider.providerId === 'password'
      )
    ) {
      setAuthError('Email and password login is already configured.');
      return false;
    }

    if (password.length < 8) {
      setAuthError('Password must contain at least 8 characters.');
      return false;
    }

    try {
      const credential = EmailAuthProvider.credential(
        user.email,
        password
      );

      await linkWithCredential(user, credential);

      await user.reload();

      setFirebaseUser(auth.currentUser);

      return true;
    } catch (err) {
      const code = (err as { code?: string })?.code;

      if (code === 'auth/provider-already-linked') {
        setAuthError('Email and password login is already configured.');
      } else if (code === 'auth/credential-already-in-use') {
        setAuthError(
          'This email/password credential belongs to another account.'
        );
      } else if (code === 'auth/weak-password') {
        setAuthError('Please choose a stronger password.');
      } else if (code === 'auth/requires-recent-login') {
        setAuthError(
          'Please sign out and sign in again with Google, then retry.'
        );
      } else {
        setAuthError(getFriendlyAuthError(err));
      }

      return false;
    }
  };

  const logout = async () => {
    await signOutUser();
    setProfile(null);
  };

  const refreshProfile = async () => {
    const user = auth.currentUser;
    if (!user) return;

    await user.reload();

    const refreshedUser = auth.currentUser;
    if (!refreshedUser) return;

    await refreshedUser.getIdToken(true);

    setFirebaseUser(refreshedUser);

    const resolved = await resolveUserProfile(refreshedUser);
    setProfile(resolved);
  };

  const isSuperAdmin =
    profile?.role === 'super_admin' &&
    profile?.status === 'active';

  const isActiveStaff =
    isSuperAdmin ||
    (profile?.role === 'employee' && profile?.status === 'active');

  const hasPermission = (key: PermissionKey) => {
    if (isSuperAdmin) return true;
    if (!isActiveStaff) return false;

    return profile?.permissions.includes(key) ?? false;
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        authReady,
        authError,
        isSuperAdmin,
        isActiveStaff,
        hasPermission,
        login,
        loginWithEmail,
        resetPassword,
        sendVerificationEmail,
        linkEmailPassword,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);

  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }

  return ctx;
}
