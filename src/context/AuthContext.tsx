import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, doc, getDoc, getDocs, limit, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  auth,
  BOOTSTRAPPED_SUPER_ADMIN_EMAIL,
  db,
  signInWithGoogle,
  signOutUser,
} from '../lib/firebase';
import { ALL_PERMISSIONS, type Employee, type PermissionKey, type UserProfile } from '../types/erp';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  authError: string | null;
  isSuperAdmin: boolean;
  isActiveStaff: boolean;
  hasPermission: (key: PermissionKey) => boolean;
  login: () => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  async function resolveUserProfile(user: User): Promise<UserProfile> {
    const email = (user.email || '').toLowerCase();
    const isBootstrapAdmin = user.emailVerified && email === BOOTSTRAPPED_SUPER_ADMIN_EMAIL.toLowerCase();
    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);

    if (snap.exists()) {
      const existing = snap.data() as UserProfile;
      if (isBootstrapAdmin && (existing.role !== 'super_admin' || existing.status !== 'active')) {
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

    // Check if an employee slot exists for this verified email
    let matchedEmployee: Employee | null = null;
    if (user.emailVerified && user.email) {
      const empSnap = await getDocs(query(collection(db, 'employees'), where('email', '==', user.email), limit(1)));
      if (!empSnap.empty) {
        matchedEmployee = empSnap.docs[0].data() as Employee;
      }
    }

    // Note: non-admin users can only create their own pending profile per security rules;
    // Super Admin activates their employee account or maps linkedUid.
    const newProfile: UserProfile = {
      uid: user.uid,
      email: user.email || '',
      displayName: user.displayName || user.email?.split('@')[0] || 'User',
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
        // Non-fatal if slot is already bound
      }
    }

    return newProfile;
  }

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
        const resolved = await resolveUserProfile(user);
        setProfile(resolved);
      } catch (err) {
        console.error('Failed to resolve user profile:', err);
        setAuthError('Unable to load your workspace profile. Please check your connection and sign in again.');
        setProfile(null);
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  const login = async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Sign-in was cancelled or failed.';
      if (!message.includes('popup-closed-by-user')) {
        setAuthError(message);
      }
    }
  };

  const logout = async () => {
    await signOutUser();
    setProfile(null);
  };

  const refreshProfile = async () => {
    if (!firebaseUser) return;
    const resolved = await resolveUserProfile(firebaseUser);
    setProfile(resolved);
  };

  const isSuperAdmin = profile?.role === 'super_admin' && profile?.status === 'active';
  const isActiveStaff = isSuperAdmin || (profile?.role === 'employee' && profile?.status === 'active');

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
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
