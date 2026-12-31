import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { EquipmentKey, UserPreferences } from '../types/recipe';
import { DEFAULT_PREFERENCES, EQUIPMENT_OPTIONS } from '../utils/preferences';
import { auth, db, OperationType, handleFirestoreError } from './firebase';

function sanitizePreferences(raw: Partial<UserPreferences>): UserPreferences {
  const equipment: Record<EquipmentKey, boolean> = {
    ...DEFAULT_PREFERENCES.equipment,
  };
  if (raw.equipment && typeof raw.equipment === 'object') {
    for (const opt of EQUIPMENT_OPTIONS) {
      const val = (raw.equipment as Record<string, unknown>)[opt.key];
      if (typeof val === 'boolean') {
        equipment[opt.key] = val;
      }
    }
  }

  return {
    equipment,
    defaultWorkflow:
      raw.defaultWorkflow === 'mise-en-place' || raw.defaultWorkflow === 'while-cooking'
        ? raw.defaultWorkflow
        : DEFAULT_PREFERENCES.defaultWorkflow,
    preferDryYeast:
      typeof raw.preferDryYeast === 'boolean'
        ? raw.preferDryYeast
        : DEFAULT_PREFERENCES.preferDryYeast,
  };
}

export async function fetchUserPreferencesFromCloud(uid: string): Promise<UserPreferences | null> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return null;
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const data = snap.data() as Partial<UserPreferences>;
    return sanitizePreferences(data);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserPreferencesToCloud(
  uid: string,
  preferences: UserPreferences,
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    return;
  }
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  const clean = sanitizePreferences(preferences);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        equipment: clean.equipment,
        defaultWorkflow: clean.defaultWorkflow,
        preferDryYeast: clean.preferDryYeast,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid,
        equipment: clean.equipment,
        defaultWorkflow: clean.defaultWorkflow,
        preferDryYeast: clean.preferDryYeast,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
