import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from 'react';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { isAdminEmail } from '../config/appConfig';
import { auth, db, OperationType, handleFirestoreError } from '../lib/firebase';

export type PublicDisplayMode = 'alias' | 'real-name' | 'anonymous';

export interface ProfilePageOptions {
  profileEnabled: boolean;
  allowFollowers: boolean;
  bio: string;
  location: string;
  specialty: string;
}

export interface AuthUser {
  id: string;
  email: string;
  emailVerified: boolean;
  isAdmin: boolean;
  displayName?: string;
  publicDisplayName: string;
  displayMode: PublicDisplayMode;
  profileEnabled: boolean;
  allowFollowers: boolean;
  bio: string;
  location: string;
  specialty: string;
  provider: 'email' | 'google';
}

export interface AuthResult {
  ok: boolean;
  message?: string;
  user?: AuthUser;
}

export interface AuthContextValue {
  authReady: boolean;
  currentUser: AuthUser | null;
  isLoading: boolean;
  loginWithGoogle: () => Promise<AuthResult>;
  login: (email: string, password: string) => Promise<AuthResult>;
  register: (
    email: string,
    password: string,
    displayName: string,
    displayMode: PublicDisplayMode,
  ) => Promise<AuthResult>;
  resetPassword: (email: string) => Promise<AuthResult>;
  resendVerificationEmail: () => Promise<AuthResult>;
  updatePublicProfile: (
    displayName: string,
    displayMode: PublicDisplayMode,
    options?: Partial<ProfilePageOptions>,
  ) => Promise<AuthResult>;
  logout: () => Promise<void>;
  deleteAccountDataAndLogout: () => Promise<AuthResult>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const MAX_DISPLAY_NAME_LENGTH = 60;

function sanitizeDisplayName(raw: string, mode: PublicDisplayMode): string {
  if (mode === 'anonymous') return 'Anonym';
  const cleaned = raw.trim().slice(0, MAX_DISPLAY_NAME_LENGTH);
  return cleaned || 'Hobbykoch';
}

function getProviderType(user: FirebaseUser): 'email' | 'google' {
  const hasGoogle = user.providerData.some((p) => p.providerId === 'google.com');
  return hasGoogle ? 'google' : 'email';
}

function translateAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'E-Mail oder Passwort stimmt nicht. Bitte prüfe deine Eingabe.';
    case 'auth/invalid-email':
      return 'Bitte gib eine gültige E-Mail-Adresse ein.';
    case 'auth/email-already-in-use':
      return 'Diese E-Mail-Adresse ist bereits registriert. Melde dich bitte direkt an.';
    case 'auth/weak-password':
      return 'Bitte wähle ein Passwort mit mindestens 6 Zeichen.';
    case 'auth/too-many-requests':
      return 'Zu viele Versuche in kurzer Zeit. Bitte warte kurz und versuche es erneut.';
    case 'auth/popup-closed-by-user':
      return 'Die Anmeldung wurde abgebrochen.';
    case 'auth/popup-blocked':
      return 'Das Anmeldefenster wurde vom Browser blockiert. Bitte erlaube Pop-ups für diese Seite.';
    case 'auth/operation-not-allowed':
      return 'Die Anmeldung per E-Mail & Passwort muss einmalig in der Firebase-Konsole (Authentication → Sign-in method) aktiviert werden. Nutze bis dahin gern die Google-Anmeldung.';
    case 'auth/network-request-failed':
      return 'Keine Verbindung möglich. Bitte prüfe deine Internetverbindung.';
    default:
      return 'Die Anmeldung hat leider nicht geklappt. Bitte versuche es erneut.';
  }
}

interface LoadedProfile extends ProfilePageOptions {
  publicDisplayName: string;
  displayMode: PublicDisplayMode;
}

const DEFAULT_PROFILE_OPTIONS: ProfilePageOptions = {
  profileEnabled: false,
  allowFollowers: false,
  bio: '',
  location: '',
  specialty: '',
};

async function fetchOrCreatePublicProfile(
  fbUser: FirebaseUser,
  preferredName?: string,
  preferredMode?: PublicDisplayMode,
): Promise<LoadedProfile> {
  const path = `publicProfiles/${fbUser.uid}`;
  const ref = doc(db, 'publicProfiles', fbUser.uid);

  let existingMode: PublicDisplayMode | null = null;
  let existingName: string | null = null;
  let profileEnabled = false;
  let allowFollowers = false;
  let bio = '';
  let location = '';
  let specialty = '';

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data() as Record<string, unknown>;
      if (typeof data.displayName === 'string' && data.displayName.trim()) {
        existingName = data.displayName.trim();
      }
      if (
        data.displayMode === 'alias' ||
        data.displayMode === 'real-name' ||
        data.displayMode === 'anonymous'
      ) {
        existingMode = data.displayMode;
      }
      profileEnabled = data.profileEnabled === true;
      allowFollowers = profileEnabled && data.allowFollowers === true;
      bio = typeof data.bio === 'string' ? data.bio : '';
      location = typeof data.location === 'string' ? data.location : '';
      specialty = typeof data.specialty === 'string' ? data.specialty : '';
    }
  } catch (err) {
    // Only fail loudly on permission errors if user is verified
    if (fbUser.emailVerified) {
      handleFirestoreError(err, OperationType.GET, path);
    }
  }

  const finalMode: PublicDisplayMode = preferredMode ?? existingMode ?? 'alias';
  const fallbackName =
    existingName ||
    preferredName?.trim() ||
    fbUser.displayName?.trim() ||
    'Hobbykoch';
  const finalName = sanitizeDisplayName(fallbackName, finalMode);

  // Create profile document automatically on first verified login (opt-in profile page stays OFF by default)
  if (!existingName && fbUser.emailVerified) {
    try {
      await setDoc(ref, {
        uid: fbUser.uid,
        displayName: finalName,
        displayMode: finalMode,
        profileEnabled: false,
        allowFollowers: false,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  }

  return {
    publicDisplayName: finalName,
    displayMode: finalMode,
    profileEnabled,
    allowFollowers,
    bio,
    location,
    specialty,
  };
}

function buildAuthUser(fbUser: FirebaseUser, profile: LoadedProfile): AuthUser {
  const email = fbUser.email ?? '';
  return {
    id: fbUser.uid,
    email,
    emailVerified: fbUser.emailVerified,
    isAdmin: isAdminEmail(email, fbUser.emailVerified),
    displayName: profile.publicDisplayName,
    publicDisplayName: profile.publicDisplayName,
    displayMode: profile.displayMode,
    profileEnabled: profile.profileEnabled,
    allowFollowers: profile.profileEnabled ? profile.allowFollowers : false,
    bio: profile.bio,
    location: profile.location,
    specialty: profile.specialty,
    provider: getProviderType(fbUser),
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setCurrentUser(null);
        setAuthReady(true);
        return;
      }

      try {
        const profile = await fetchOrCreatePublicProfile(fbUser);
        setCurrentUser(buildAuthUser(fbUser, profile));
      } catch {
        setCurrentUser(
          buildAuthUser(fbUser, {
            publicDisplayName: fbUser.displayName?.trim() || 'Hobbykoch',
            displayMode: 'alias',
            ...DEFAULT_PROFILE_OPTIONS,
          }),
        );
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, []);

  const loginWithGoogle = useCallback(async (): Promise<AuthResult> => {
    setIsLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const cred = await signInWithPopup(auth, provider);
      const profile = await fetchOrCreatePublicProfile(cred.user);
      const user = buildAuthUser(cred.user, profile);
      setCurrentUser(user);
      return { ok: true, user };
    } catch (error) {
      return { ok: false, message: translateAuthError(error) };
    } finally {
      setIsLoading(false);
    }
  }, []);

  const login = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    if (!email.trim() || !password) {
      return { ok: false, message: 'Bitte gib E-Mail-Adresse und Passwort ein.' };
    }

    setIsLoading(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      const profile = await fetchOrCreatePublicProfile(cred.user);
      const user = buildAuthUser(cred.user, profile);
      setCurrentUser(user);
      return { ok: true, user };
    } catch (error) {
      return { ok: false, message: translateAuthError(error) };
    } finally {
      setIsLoading(false);
    }
  }, []);

  const register = useCallback(
    async (
      email: string,
      password: string,
      displayName: string,
      displayMode: PublicDisplayMode,
    ): Promise<AuthResult> => {
      if (!email.trim() || !password) {
        return { ok: false, message: 'Bitte gib E-Mail-Adresse und Passwort ein.' };
      }
      if (password.length < 6) {
        return { ok: false, message: 'Bitte wähle ein Passwort mit mindestens 6 Zeichen.' };
      }

      const safeName = sanitizeDisplayName(displayName, displayMode);
      setIsLoading(true);
      try {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(cred.user, { displayName: safeName });
        try {
          await sendEmailVerification(cred.user);
        } catch {
          // Verification mail can be re-sent later from AccountModal
        }

        const user = buildAuthUser(cred.user, {
          publicDisplayName: safeName,
          displayMode,
          ...DEFAULT_PROFILE_OPTIONS,
        });
        setCurrentUser(user);
        return {
          ok: true,
          user,
          message:
            'Konto angelegt! Wir haben dir einen Bestätigungslink per E-Mail geschickt. Danach kannst du deinen Anzeigenamen speichern und Rezepte teilen.',
        };
      } catch (error) {
        return { ok: false, message: translateAuthError(error) };
      } finally {
        setIsLoading(false);
      }
    },
    [],
  );

  const resetPassword = useCallback(async (email: string): Promise<AuthResult> => {
    if (!email.trim()) {
      return { ok: false, message: 'Bitte gib zuerst deine E-Mail-Adresse ein.' };
    }
    setIsLoading(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      return {
        ok: true,
        message: 'Falls ein Konto existiert, wurde eine E-Mail zum Zurücksetzen versendet.',
      };
    } catch (error) {
      return { ok: false, message: translateAuthError(error) };
    } finally {
      setIsLoading(false);
    }
  }, []);

  const resendVerificationEmail = useCallback(async (): Promise<AuthResult> => {
    const fbUser = auth.currentUser;
    if (!fbUser) {
      return { ok: false, message: 'Bitte melde dich zuerst an.' };
    }
    setIsLoading(true);
    try {
      await sendEmailVerification(fbUser);
      return { ok: true, message: 'Bestätigungs-E-Mail erneut versendet.' };
    } catch (error) {
      return { ok: false, message: translateAuthError(error) };
    } finally {
      setIsLoading(false);
    }
  }, []);

  const updatePublicProfile = useCallback(
    async (
      displayName: string,
      displayMode: PublicDisplayMode,
      options?: Partial<ProfilePageOptions>,
    ): Promise<AuthResult> => {
      const fbUser = auth.currentUser;
      if (!fbUser) {
        return { ok: false, message: 'Bitte melde dich zuerst an.' };
      }
      if (!fbUser.emailVerified) {
        return {
          ok: false,
          message: 'Bitte bestätige zuerst deine E-Mail-Adresse über den Link in deinem Postfach.',
        };
      }

      const safeName = sanitizeDisplayName(displayName, displayMode);
      const path = `publicProfiles/${fbUser.uid}`;
      const ref = doc(db, 'publicProfiles', fbUser.uid);

      setIsLoading(true);
      try {
        const snap = await getDoc(ref);
        const existingData = snap.exists() ? (snap.data() as Record<string, unknown>) : {};
        const nextProfileEnabled =
          options?.profileEnabled !== undefined
            ? Boolean(options.profileEnabled)
            : existingData.profileEnabled === true;
        const nextAllowFollowers = nextProfileEnabled
          ? options?.allowFollowers !== undefined
            ? Boolean(options.allowFollowers)
            : existingData.allowFollowers === true
          : false;
        const nextBio =
          options?.bio !== undefined
            ? options.bio.trim().slice(0, 300)
            : typeof existingData.bio === 'string'
              ? existingData.bio
              : '';
        const nextLocation =
          options?.location !== undefined
            ? options.location.trim().slice(0, 60)
            : typeof existingData.location === 'string'
              ? existingData.location
              : '';
        const nextSpecialty =
          options?.specialty !== undefined
            ? options.specialty.trim().slice(0, 60)
            : typeof existingData.specialty === 'string'
              ? existingData.specialty
              : '';

        const payload: Record<string, unknown> = {
          displayName: safeName,
          displayMode,
          profileEnabled: nextProfileEnabled,
          allowFollowers: nextAllowFollowers,
          bio: nextBio,
          location: nextLocation,
          specialty: nextSpecialty,
          updatedAt: serverTimestamp(),
        };

        if (snap.exists()) {
          await updateDoc(ref, payload);
        } else {
          await setDoc(ref, {
            uid: fbUser.uid,
            ...payload,
          });
        }
        await updateProfile(fbUser, { displayName: safeName });
        const nextUser = buildAuthUser(fbUser, {
          publicDisplayName: safeName,
          displayMode,
          profileEnabled: nextProfileEnabled,
          allowFollowers: nextAllowFollowers,
          bio: nextBio,
          location: nextLocation,
          specialty: nextSpecialty,
        });
        setCurrentUser(nextUser);
        return { ok: true, user: nextUser, message: 'Profil & Einstellungen gespeichert.' };
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      } finally {
        setIsLoading(false);
      }
    },
    [],
  );

  const logout = useCallback(async (): Promise<void> => {
    setIsLoading(true);
    try {
      await signOut(auth);
      setCurrentUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const deleteAccountDataAndLogout = useCallback(async (): Promise<AuthResult> => {
    const fbUser = auth.currentUser;
    if (!fbUser) {
      return { ok: false, message: 'Kein angemeldetes Konto vorhanden.' };
    }
    setIsLoading(true);
    try {
      if (fbUser.emailVerified) {
        try {
          await deleteDoc(doc(db, 'publicProfiles', fbUser.uid));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `publicProfiles/${fbUser.uid}`);
        }
        try {
          await deleteDoc(doc(db, 'users', fbUser.uid));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `users/${fbUser.uid}`);
        }
      }
      await fbUser.delete();
      setCurrentUser(null);
      return { ok: true, message: 'Dein Konto und deine gespeicherten Profildaten wurden gelöscht.' };
    } catch {
      return {
        ok: false,
        message:
          'Zum Löschen des Kontos melde dich bitte kurz neu an und versuche es dann erneut (Sicherheitsprüfung).',
      };
    } finally {
      setIsLoading(false);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        authReady,
        currentUser,
        isLoading,
        loginWithGoogle,
        login,
        register,
        resetPassword,
        resendVerificationEmail,
        updatePublicProfile,
        logout,
        deleteAccountDataAndLogout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth muss innerhalb von <AuthProvider> verwendet werden.');
  }
  return ctx;
}
