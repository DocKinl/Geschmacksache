import {
  collection,
  deleteDoc,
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
import type { PublicProfileInfo, RecipeCookedSummary } from '../types/recipe';
import { auth, db, OperationType, handleFirestoreError } from './firebase';

const ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

function isValidId(id: string): boolean {
  return ID_REGEX.test(id);
}

export const EMPTY_COOKED_SUMMARY: RecipeCookedSummary = {
  count: 0,
  cookedByMe: false,
  myCookedCount: 0,
};

// ---------------------------------------------------------------------------
// "Schon gekocht" – /users/{uid}/cooked/{recipeId} & /recipes/{recipeId}/cooked/{uid}
// ---------------------------------------------------------------------------
export async function fetchUserCookedIds(uid: string): Promise<Record<string, number>> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !isValidId(uid)) return {};
  const path = `users/${uid}/cooked`;
  try {
    const snap = await getDocs(query(collection(db, 'users', uid, 'cooked'), limit(300)));
    const out: Record<string, number> = {};
    for (const d of snap.docs) {
      const count = d.data().count;
      out[d.id] = typeof count === 'number' && count >= 1 ? Math.round(count) : 1;
    }
    return out;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchRecipeCookedSummary(
  recipeId: string,
  currentUid: string | null,
): Promise<RecipeCookedSummary> {
  if (!isValidId(recipeId)) return EMPTY_COOKED_SUMMARY;
  const path = `recipes/${recipeId}/cooked`;
  try {
    const snap = await getDocs(query(collection(db, 'recipes', recipeId, 'cooked'), limit(500)));
    const cookedByMe = Boolean(currentUid && snap.docs.some((d) => d.id === currentUid));
    let myCookedCount = cookedByMe ? 1 : 0;

    if (currentUid && auth.currentUser?.uid === currentUid) {
      try {
        const mySnap = await getDoc(doc(db, 'users', currentUid, 'cooked', recipeId));
        if (mySnap.exists()) {
          const c = mySnap.data().count;
          if (typeof c === 'number' && c >= 1) myCookedCount = Math.round(c);
        }
      } catch {
        // Keep fallback 1 if marker exists
      }
    }

    return {
      count: snap.size,
      cookedByMe,
      myCookedCount,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function markRecipeAsCooked(
  uid: string,
  recipeId: string,
): Promise<{ myCookedCount: number; cloudCountUpdated: boolean }> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    throw new Error('Bitte melde dich mit einem bestätigten Konto an.');
  }
  if (!isValidId(uid) || !isValidId(recipeId)) {
    throw new Error('Ungültige Rezept-ID.');
  }

  // 1. Update private personal cooked history (always works, even for starter-only recipes)
  const userCookedPath = `users/${uid}/cooked/${recipeId}`;
  const userCookedRef = doc(db, 'users', uid, 'cooked', recipeId);
  let nextCount = 1;
  try {
    const existing = await getDoc(userCookedRef);
    if (existing.exists()) {
      const prevCount = existing.data().count;
      nextCount = typeof prevCount === 'number' && prevCount >= 1 ? Math.min(1000, Math.round(prevCount) + 1) : 2;
      await updateDoc(userCookedRef, {
        count: nextCount,
        cookedAt: serverTimestamp(),
      });
    } else {
      await setDoc(userCookedRef, {
        recipeId,
        count: 1,
        cookedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userCookedPath);
  }

  // 2. Write anonymous public marker if recipe exists in Firestore (for community "Schon X× gekocht" count)
  let cloudCountUpdated = false;
  try {
    const recipeSnap = await getDoc(doc(db, 'recipes', recipeId));
    if (recipeSnap.exists()) {
      const markerRef = doc(db, 'recipes', recipeId, 'cooked', uid);
      const markerSnap = await getDoc(markerRef);
      if (markerSnap.exists()) {
        await updateDoc(markerRef, { cookedAt: serverTimestamp() });
      } else {
        await setDoc(markerRef, {
          recipeId,
          userId: uid,
          cookedAt: serverTimestamp(),
        });
      }
      cloudCountUpdated = true;
    }
  } catch {
    // Non-fatal: private history is already safely stored
  }

  return { myCookedCount: nextCount, cloudCountUpdated };
}

// ---------------------------------------------------------------------------
// Opt-in Public Profiles – /publicProfiles/{uid}
// ---------------------------------------------------------------------------
function docToPublicProfile(uid: string, data: Record<string, unknown>): PublicProfileInfo {
  const displayMode =
    data.displayMode === 'alias' || data.displayMode === 'real-name' || data.displayMode === 'anonymous'
      ? data.displayMode
      : 'alias';
  const profileEnabled = data.profileEnabled === true;
  return {
    uid,
    displayName: typeof data.displayName === 'string' && data.displayName.trim() ? data.displayName.trim() : 'Hobbykoch',
    displayMode,
    profileEnabled,
    allowFollowers: profileEnabled && data.allowFollowers === true,
    bio: typeof data.bio === 'string' ? data.bio : '',
    location: typeof data.location === 'string' ? data.location : '',
    specialty: typeof data.specialty === 'string' ? data.specialty : '',
  };
}

export async function fetchPublicProfile(targetUid: string): Promise<PublicProfileInfo | null> {
  if (!isValidId(targetUid)) return null;
  const path = `publicProfiles/${targetUid}`;
  try {
    const snap = await getDoc(doc(db, 'publicProfiles', targetUid));
    if (!snap.exists()) return null;
    const profile = docToPublicProfile(targetUid, snap.data() as Record<string, unknown>);

    if (profile.profileEnabled) {
      try {
        const followersSnap = await getDocs(
          query(collection(db, 'publicProfiles', targetUid, 'followers'), limit(500)),
        );
        profile.followerCount = followersSnap.size;
      } catch {
        profile.followerCount = 0;
      }
    }
    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchDiscoverableProfiles(): Promise<PublicProfileInfo[]> {
  const path = 'publicProfiles';
  try {
    const snap = await getDocs(
      query(collection(db, 'publicProfiles'), where('profileEnabled', '==', true), limit(50)),
    );
    return snap.docs.map((d) => docToPublicProfile(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// ---------------------------------------------------------------------------
// Following & Followers – /users/{uid}/following/{targetUid} + /publicProfiles/{targetUid}/followers/{uid}
// ---------------------------------------------------------------------------
export async function fetchFollowingIds(uid: string): Promise<string[]> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !isValidId(uid)) return [];
  const path = `users/${uid}/following`;
  try {
    const snap = await getDocs(query(collection(db, 'users', uid, 'following'), limit(200)));
    return snap.docs.map((d) => d.id);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function followUser(myUid: string, targetUid: string): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== myUid || !auth.currentUser.emailVerified) {
    throw new Error('Bitte melde dich mit einem bestätigten Konto an.');
  }
  if (!isValidId(myUid) || !isValidId(targetUid) || myUid === targetUid) {
    throw new Error('Folgen ist für dieses Profil nicht möglich.');
  }

  const followingRef = doc(db, 'users', myUid, 'following', targetUid);
  const followerRef = doc(db, 'publicProfiles', targetUid, 'followers', myUid);

  try {
    await setDoc(followerRef, {
      targetUid,
      followerUid: myUid,
      createdAt: serverTimestamp(),
    });
    await setDoc(followingRef, {
      targetUid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `publicProfiles/${targetUid}/followers/${myUid}`);
  }
}

export async function unfollowUser(myUid: string, targetUid: string): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== myUid || !auth.currentUser.emailVerified) {
    throw new Error('Bitte melde dich mit einem bestätigten Konto an.');
  }
  if (!isValidId(myUid) || !isValidId(targetUid)) {
    throw new Error('Ungültige Profil-ID.');
  }

  const followingRef = doc(db, 'users', myUid, 'following', targetUid);
  const followerRef = doc(db, 'publicProfiles', targetUid, 'followers', myUid);

  try {
    await deleteDoc(followingRef);
    await deleteDoc(followerRef).catch(() => {
      // If edge already removed by target owner, ignore safely
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${myUid}/following/${targetUid}`);
  }
}
