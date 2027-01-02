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
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import type {
  RecipeChangeCategory,
  RecipeChangeDraft,
  RecipeChangeItem,
  RecipeComment,
} from '../types/recipe';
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

const VALID_CHANGE_CATEGORIES = new Set<RecipeChangeCategory>([
  'ingredient',
  'amount',
  'tip',
  'equipment',
  'timing',
]);

export class CloudRecipeRequiredError extends Error {
  constructor(message = 'Dieses Rezept ist noch nicht in der Datenbank gespeichert.') {
    super(message);
    this.name = 'CloudRecipeRequiredError';
  }
}

async function ensureRecipeExistsInCloud(recipeId: string): Promise<void> {
  const recipeSnap = await getDoc(doc(db, 'recipes', recipeId));
  if (!recipeSnap.exists()) {
    throw new CloudRecipeRequiredError();
  }
}

function sanitizeDisplayName(name: string | undefined): string {
  const trimmed = (name ?? '').trim().slice(0, 60);
  return trimmed || 'Anonym';
}

// ---------------------------------------------------------------------------
// Opt-in Public Recipe Notes – /recipes/{recipeId}/publicNotes/{noteId}
// ---------------------------------------------------------------------------
export async function fetchRecipePublicNotes(
  recipeId: string,
  isAdmin = false,
): Promise<RecipeComment[]> {
  if (!isValidId(recipeId)) return [];
  const path = `recipes/${recipeId}/publicNotes`;
  try {
    // Non-admins MUST query status == 'active' to satisfy Firestore list security rules.
    const colRef = collection(db, 'recipes', recipeId, 'publicNotes');
    const q = isAdmin
      ? query(colRef, limit(200))
      : query(colRef, where('status', '==', 'active'), limit(200));

    const snap = await getDocs(q);
    const items: RecipeComment[] = snap.docs.map((d) => {
      const data = d.data();
      const createdAt = timestampToIso(data.createdAt);
      const updatedAt = data.updatedAt ? timestampToIso(data.updatedAt) : undefined;
      return {
        id: d.id,
        text: typeof data.text === 'string' ? data.text : '',
        createdAt,
        updatedAt: updatedAt && updatedAt !== createdAt ? updatedAt : undefined,
        isPublic: true,
        authorId: typeof data.authorId === 'string' ? data.authorId : undefined,
        authorDisplayName:
          typeof data.authorDisplayName === 'string' && data.authorDisplayName.trim()
            ? data.authorDisplayName.trim()
            : 'Anonym',
        status: data.status === 'hidden' ? 'hidden' : 'active',
      };
    });

    items.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addPublicNote(
  recipeId: string,
  uid: string,
  authorDisplayName: string,
  text: string,
  explicitId?: string,
): Promise<RecipeComment> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    throw new Error('Bitte melde dich mit einem bestätigten Konto an.');
  }
  const trimmed = text.trim().slice(0, 2000);
  if (!trimmed) throw new Error('Bitte gib einen Text ein.');
  if (!isValidId(recipeId) || !isValidId(uid)) {
    throw new Error('Ungültige Rezept-ID.');
  }

  await ensureRecipeExistsInCloud(recipeId);

  const noteId =
    explicitId && isValidId(explicitId)
      ? explicitId
      : `pnote-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const safeName = sanitizeDisplayName(authorDisplayName);
  const path = `recipes/${recipeId}/publicNotes/${noteId}`;
  const ref = doc(db, 'recipes', recipeId, 'publicNotes', noteId);

  try {
    await setDoc(ref, {
      id: noteId,
      recipeId,
      authorId: uid,
      authorDisplayName: safeName,
      text: trimmed,
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id: noteId,
      text: trimmed,
      createdAt: new Date().toISOString(),
      isPublic: true,
      authorId: uid,
      authorDisplayName: safeName,
      status: 'active',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePublicNote(
  recipeId: string,
  noteId: string,
  authorDisplayName: string,
  text: string,
): Promise<void> {
  if (!auth.currentUser || !auth.currentUser.emailVerified) {
    throw new Error('Bitte melde dich mit einem bestätigten Konto an.');
  }
  const trimmed = text.trim().slice(0, 2000);
  if (!trimmed) throw new Error('Bitte gib einen Text ein.');
  if (!isValidId(recipeId) || !isValidId(noteId)) {
    throw new Error('Ungültige Notiz-ID.');
  }

  const safeName = sanitizeDisplayName(authorDisplayName);
  const path = `recipes/${recipeId}/publicNotes/${noteId}`;
  const ref = doc(db, 'recipes', recipeId, 'publicNotes', noteId);
  try {
    await updateDoc(ref, {
      authorDisplayName: safeName,
      text: trimmed,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setPublicNoteStatus(
  recipeId: string,
  noteId: string,
  status: 'active' | 'hidden',
): Promise<void> {
  if (!auth.currentUser || !auth.currentUser.emailVerified) {
    throw new Error('Keine Berechtigung.');
  }
  if (!isValidId(recipeId) || !isValidId(noteId)) {
    throw new Error('Ungültige Notiz-ID.');
  }
  const path = `recipes/${recipeId}/publicNotes/${noteId}`;
  try {
    await updateDoc(doc(db, 'recipes', recipeId, 'publicNotes', noteId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePublicNote(recipeId: string, noteId: string): Promise<void> {
  if (!auth.currentUser || !auth.currentUser.emailVerified) {
    throw new Error('Bitte melde dich mit einem bestätigten Konto an.');
  }
  if (!isValidId(recipeId) || !isValidId(noteId)) {
    throw new Error('Ungültige Notiz-ID.');
  }
  const path = `recipes/${recipeId}/publicNotes/${noteId}`;
  try {
    await deleteDoc(doc(db, 'recipes', recipeId, 'publicNotes', noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Anonymized Community Recipe Changes – /recipes/{recipeId}/changes/{changeId}
// ---------------------------------------------------------------------------
export async function fetchRecipeChanges(
  recipeId: string,
  isAdmin = false,
): Promise<RecipeChangeItem[]> {
  if (!isValidId(recipeId)) return [];
  const path = `recipes/${recipeId}/changes`;
  try {
    // Non-admins MUST query status == 'active' to satisfy Firestore list security rules.
    const colRef = collection(db, 'recipes', recipeId, 'changes');
    const q = isAdmin
      ? query(colRef, limit(200))
      : query(colRef, where('status', '==', 'active'), limit(200));

    const snap = await getDocs(q);
    const items: RecipeChangeItem[] = snap.docs.map((d) => {
      const data = d.data();
      const rawCat = typeof data.category === 'string' ? data.category : 'tip';
      const category: RecipeChangeCategory = VALID_CHANGE_CATEGORIES.has(
        rawCat as RecipeChangeCategory,
      )
        ? (rawCat as RecipeChangeCategory)
        : 'tip';
      const createdAt = timestampToIso(data.createdAt);
      const updatedAt = timestampToIso(data.updatedAt ?? data.createdAt);
      return {
        id: d.id,
        recipeId,
        authorId: typeof data.authorId === 'string' ? data.authorId : '',
        authorDisplayName: 'Anonym',
        category,
        summary: typeof data.summary === 'string' ? data.summary : '',
        reason: typeof data.reason === 'string' ? data.reason : '',
        ingredientName:
          typeof data.ingredientName === 'string' && data.ingredientName.trim()
            ? data.ingredientName.trim()
            : undefined,
        status: data.status === 'hidden' ? 'hidden' : 'active',
        createdAt,
        updatedAt,
      };
    });

    items.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addRecipeChange(
  recipeId: string,
  uid: string,
  draft: RecipeChangeDraft,
): Promise<RecipeChangeItem> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    throw new Error('Bitte melde dich mit einem bestätigten Konto an.');
  }
  const summary = draft.summary.trim().slice(0, 200);
  if (!summary) throw new Error('Bitte beschreibe deine Änderung kurz.');
  const reason = (draft.reason ?? '').trim().slice(0, 500);
  const ingredientName = (draft.ingredientName ?? '').trim().slice(0, 120);
  if (!isValidId(recipeId) || !isValidId(uid)) {
    throw new Error('Ungültige Rezept-ID.');
  }

  await ensureRecipeExistsInCloud(recipeId);

  const changeId = `chg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const path = `recipes/${recipeId}/changes/${changeId}`;
  const ref = doc(db, 'recipes', recipeId, 'changes', changeId);

  const payload: Record<string, unknown> = {
    recipeId,
    authorId: uid,
    authorDisplayName: 'Anonym', // Always anonymized in the community view
    category: draft.category,
    summary,
    reason,
    status: 'active',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (ingredientName) {
    payload.ingredientName = ingredientName;
  }

  try {
    await setDoc(ref, payload);
    const nowIso = new Date().toISOString();
    return {
      id: changeId,
      recipeId,
      authorId: uid,
      authorDisplayName: 'Anonym',
      category: draft.category,
      summary,
      reason,
      ingredientName: ingredientName || undefined,
      status: 'active',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateRecipeChange(
  recipeId: string,
  changeId: string,
  draft: RecipeChangeDraft,
): Promise<void> {
  if (!auth.currentUser || !auth.currentUser.emailVerified) {
    throw new Error('Bitte melde dich mit einem bestätigten Konto an.');
  }
  const summary = draft.summary.trim().slice(0, 200);
  if (!summary) throw new Error('Bitte beschreibe deine Änderung kurz.');
  const reason = (draft.reason ?? '').trim().slice(0, 500);
  const ingredientName = (draft.ingredientName ?? '').trim().slice(0, 120);
  if (!isValidId(recipeId) || !isValidId(changeId)) {
    throw new Error('Ungültige ID.');
  }

  const path = `recipes/${recipeId}/changes/${changeId}`;
  const payload: Record<string, unknown> = {
    authorDisplayName: 'Anonym',
    category: draft.category,
    summary,
    reason,
    updatedAt: serverTimestamp(),
  };
  if (ingredientName) {
    payload.ingredientName = ingredientName;
  }

  try {
    await updateDoc(doc(db, 'recipes', recipeId, 'changes', changeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setRecipeChangeStatus(
  recipeId: string,
  changeId: string,
  status: 'active' | 'hidden',
): Promise<void> {
  if (!auth.currentUser || !auth.currentUser.emailVerified) {
    throw new Error('Keine Berechtigung.');
  }
  if (!isValidId(recipeId) || !isValidId(changeId)) {
    throw new Error('Ungültige ID.');
  }
  const path = `recipes/${recipeId}/changes/${changeId}`;
  try {
    await updateDoc(doc(db, 'recipes', recipeId, 'changes', changeId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteRecipeChange(recipeId: string, changeId: string): Promise<void> {
  if (!auth.currentUser || !auth.currentUser.emailVerified) {
    throw new Error('Bitte melde dich mit einem bestätigten Konto an.');
  }
  if (!isValidId(recipeId) || !isValidId(changeId)) {
    throw new Error('Ungültige ID.');
  }
  const path = `recipes/${recipeId}/changes/${changeId}`;
  try {
    await deleteDoc(doc(db, 'recipes', recipeId, 'changes', changeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
