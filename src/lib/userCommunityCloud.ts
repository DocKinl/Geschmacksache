import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import type { RecipeComment, RecipeDualRating, RecipeRatingSummary } from '../types/recipe';
import { auth, db, OperationType, handleFirestoreError } from './firebase';

const ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

function isValidId(id: string): boolean {
  return ID_REGEX.test(id);
}

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (value && typeof value === 'object' && 'toDate' in value && typeof value.toDate === 'function') {
    try {
      return (value.toDate() as Date).toISOString();
    } catch {
      return new Date().toISOString();
    }
  }
  if (typeof value === 'string' && value) {
    return value;
  }
  return new Date().toISOString();
}

function isValidScore(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 10;
}

export class RatingRequiresCloudRecipeError extends Error {
  constructor() {
    super('Dieses Rezept ist noch nicht in der Datenbank gespeichert.');
    this.name = 'RatingRequiresCloudRecipeError';
  }
}

// ---------------------------------------------------------------------------
// Private Watchlist ("Merkliste") – /users/{uid}/watchlist/{recipeId}
// ---------------------------------------------------------------------------
export async function fetchUserWatchlist(uid: string): Promise<string[]> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !isValidId(uid)) return [];
  const path = `users/${uid}/watchlist`;
  try {
    const snap = await getDocs(query(collection(db, 'users', uid, 'watchlist'), limit(200)));
    return snap.docs.map((d) => d.id);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function setWatchlistItem(uid: string, recipeId: string, saved: boolean): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    throw new Error('Bitte melde dich mit einem bestätigten Konto an.');
  }
  if (!isValidId(uid) || !isValidId(recipeId)) {
    throw new Error('Ungültige Rezept-ID.');
  }
  const path = `users/${uid}/watchlist/${recipeId}`;
  const ref = doc(db, 'users', uid, 'watchlist', recipeId);
  try {
    if (saved) {
      await setDoc(ref, {
        recipeId,
        createdAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(ref);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------------------------------------------------------------------------
// Private Cookbook ("Mein Kochbuch") – /users/{uid}/cookbook/{recipeId}
// ---------------------------------------------------------------------------
export async function fetchUserCookbook(uid: string): Promise<string[]> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !isValidId(uid)) return [];
  const path = `users/${uid}/cookbook`;
  try {
    const snap = await getDocs(query(collection(db, 'users', uid, 'cookbook'), limit(200)));
    return snap.docs.map((d) => d.id);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function setCookbookItem(uid: string, recipeId: string, saved: boolean): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    throw new Error('Bitte melde dich mit einem bestätigten Konto an.');
  }
  if (!isValidId(uid) || !isValidId(recipeId)) {
    throw new Error('Ungültige Rezept-ID.');
  }
  const path = `users/${uid}/cookbook/${recipeId}`;
  const ref = doc(db, 'users', uid, 'cookbook', recipeId);
  try {
    if (saved) {
      await setDoc(ref, {
        recipeId,
        createdAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(ref);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------------------------------------------------------------------------
// Private Account-Bound Notes – /users/{uid}/notes/{recipeId}/entries/{noteId}
// ---------------------------------------------------------------------------
export async function fetchUserNotesForRecipe(uid: string, recipeId: string): Promise<RecipeComment[]> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !isValidId(uid) || !isValidId(recipeId)) {
    return [];
  }
  const path = `users/${uid}/notes/${recipeId}/entries`;
  try {
    const snap = await getDocs(
      query(
        collection(db, 'users', uid, 'notes', recipeId, 'entries'),
        orderBy('createdAt', 'desc'),
        limit(100),
      ),
    );
    return snap.docs.map((d) => {
      const data = d.data();
      const createdAt = timestampToIso(data.createdAt);
      const updatedAt = data.updatedAt ? timestampToIso(data.updatedAt) : undefined;
      return {
        id: d.id,
        text: typeof data.text === 'string' ? data.text : '',
        createdAt,
        updatedAt: updatedAt && updatedAt !== createdAt ? updatedAt : undefined,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addUserNote(
  uid: string,
  recipeId: string,
  text: string,
): Promise<RecipeComment> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    throw new Error('Bitte melde dich mit einem bestätigten Konto an.');
  }
  const trimmed = text.trim().slice(0, 2000);
  if (!trimmed) throw new Error('Bitte gib einen Text ein.');
  if (!isValidId(uid) || !isValidId(recipeId)) {
    throw new Error('Ungültige Rezept-ID.');
  }

  const noteId = `note-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const path = `users/${uid}/notes/${recipeId}/entries/${noteId}`;
  const ref = doc(db, 'users', uid, 'notes', recipeId, 'entries', noteId);
  try {
    await setDoc(ref, {
      id: noteId,
      recipeId,
      text: trimmed,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id: noteId,
      text: trimmed,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateUserNote(
  uid: string,
  recipeId: string,
  noteId: string,
  text: string,
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    throw new Error('Bitte melde dich mit einem bestätigten Konto an.');
  }
  const trimmed = text.trim().slice(0, 2000);
  if (!trimmed) throw new Error('Bitte gib einen Text ein.');
  if (!isValidId(uid) || !isValidId(recipeId) || !isValidId(noteId)) {
    throw new Error('Ungültige Notiz-ID.');
  }

  const path = `users/${uid}/notes/${recipeId}/entries/${noteId}`;
  const ref = doc(db, 'users', uid, 'notes', recipeId, 'entries', noteId);
  try {
    await updateDoc(ref, {
      text: trimmed,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteUserNote(
  uid: string,
  recipeId: string,
  noteId: string,
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    throw new Error('Bitte melde dich mit einem bestätigten Konto an.');
  }
  if (!isValidId(uid) || !isValidId(recipeId) || !isValidId(noteId)) {
    throw new Error('Ungültige Notiz-ID.');
  }

  const path = `users/${uid}/notes/${recipeId}/entries/${noteId}`;
  const ref = doc(db, 'users', uid, 'notes', recipeId, 'entries', noteId);
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Dual 0–10 Kochlöffel Ratings – /recipes/{recipeId}/ratings/{userId}
// ---------------------------------------------------------------------------
export const EMPTY_RATING_SUMMARY: RecipeRatingSummary = {
  difficultyAvg: null,
  difficultyCount: 0,
  resultAvg: null,
  resultCount: 0,
  myRating: null,
};

export async function fetchRecipeRatingSummary(
  recipeId: string,
  currentUid: string | null,
): Promise<RecipeRatingSummary> {
  if (!isValidId(recipeId)) return EMPTY_RATING_SUMMARY;
  const path = `recipes/${recipeId}/ratings`;
  try {
    const snap = await getDocs(query(collection(db, 'recipes', recipeId, 'ratings'), limit(500)));
    let difficultySum = 0;
    let difficultyCount = 0;
    let resultSum = 0;
    let resultCount = 0;
    let myRating: RecipeDualRating | null = null;

    for (const d of snap.docs) {
      const data = d.data();
      const diff = isValidScore(data.difficulty) ? data.difficulty : null;
      const res = isValidScore(data.result) ? data.result : null;

      if (diff !== null) {
        difficultySum += diff;
        difficultyCount += 1;
      }
      if (res !== null) {
        resultSum += res;
        resultCount += 1;
      }
      if (currentUid && d.id === currentUid) {
        myRating = {
          difficulty: diff,
          result: res,
          updatedAt: data.updatedAt ? timestampToIso(data.updatedAt) : undefined,
        };
      }
    }

    return {
      difficultyAvg: difficultyCount > 0 ? difficultySum / difficultyCount : null,
      difficultyCount,
      resultAvg: resultCount > 0 ? resultSum / resultCount : null,
      resultCount,
      myRating,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveRecipeDualRating(
  recipeId: string,
  uid: string,
  patch: { difficulty?: number | null; result?: number | null },
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    throw new Error('Bitte melde dich mit einem bestätigten Konto an.');
  }
  if (!isValidId(recipeId) || !isValidId(uid)) {
    throw new Error('Ungültige Rezept-ID.');
  }

  // Verify parent recipe exists in Firestore first so starter-only recipes show a clear hint
  const recipeSnap = await getDoc(doc(db, 'recipes', recipeId));
  if (!recipeSnap.exists()) {
    throw new RatingRequiresCloudRecipeError();
  }

  const path = `recipes/${recipeId}/ratings/${uid}`;
  const ref = doc(db, 'recipes', recipeId, 'ratings', uid);
  try {
    const existingSnap = await getDoc(ref);
    const existing = existingSnap.exists() ? existingSnap.data() : {};

    const nextDifficulty =
      patch.difficulty !== undefined
        ? patch.difficulty
        : isValidScore(existing.difficulty)
          ? existing.difficulty
          : null;
    const nextResult =
      patch.result !== undefined
        ? patch.result
        : isValidScore(existing.result)
          ? existing.result
          : null;

    // Rule requires at least one of difficulty / result; if both cleared, delete document
    if (nextDifficulty === null && nextResult === null) {
      if (existingSnap.exists()) {
        await deleteDoc(ref);
      }
      return;
    }

    const payload: Record<string, unknown> = {
      recipeId,
      userId: uid,
      updatedAt: serverTimestamp(),
    };
    if (isValidScore(nextDifficulty)) {
      payload.difficulty = nextDifficulty;
    }
    if (isValidScore(nextResult)) {
      payload.result = nextResult;
    }

    await setDoc(ref, payload);
  } catch (error) {
    if (error instanceof RatingRequiresCloudRecipeError) throw error;
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteRecipeDualRating(recipeId: string, uid: string): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    throw new Error('Bitte melde dich mit einem bestätigten Konto an.');
  }
  if (!isValidId(recipeId) || !isValidId(uid)) {
    throw new Error('Ungültige Rezept-ID.');
  }
  const path = `recipes/${recipeId}/ratings/${uid}`;
  try {
    await deleteDoc(doc(db, 'recipes', recipeId, 'ratings', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
