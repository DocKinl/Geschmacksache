import {
  collection,
  deleteDoc,
  deleteField,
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
  type DocumentData,
} from 'firebase/firestore';
import { db, OperationType, handleFirestoreError } from './firebase';
import type {
  CookingMethod,
  Recipe,
  RecipeCourse,
  RecipeNutritionOverride,
  RecipeSourceType,
  RecipeVisibility,
} from '../types/recipe';
import type { AuthUser } from '../context/AuthContext';
import { slugifyTitle } from '../utils/formatters';

const RECIPES_COLLECTION = 'recipes';
const ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

function isHttpsUrl(url: string | undefined, maxLen: number): url is string {
  if (!url) return false;
  const trimmed = url.trim();
  return trimmed.length > 8 && trimmed.length <= maxLen && trimmed.startsWith('https://');
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (val !== undefined) {
        out[key] = stripUndefined(val);
      }
    }
    return out as T;
  }
  return value;
}

function sanitizeId(rawId: string, fallbackTitle: string): string {
  const candidate = rawId.trim();
  if (ID_REGEX.test(candidate)) return candidate;
  const slug = slugifyTitle(fallbackTitle).slice(0, 128);
  return ID_REGEX.test(slug) ? slug : `rezept-${Date.now()}`;
}

function normalizeVisibility(
  requested: RecipeVisibility | undefined,
  existing: RecipeVisibility | undefined,
  isAdmin: boolean,
): RecipeVisibility {
  const next: RecipeVisibility = requested ?? existing ?? (isAdmin ? 'public' : 'private');
  if (next === 'public' && !isAdmin && existing !== 'public') {
    return 'pending';
  }
  return next;
}

function buildPayload(
  recipe: Recipe,
  ownerId: string,
  authorDisplayName: string,
  visibility: RecipeVisibility,
): Record<string, unknown> {
  const id = sanitizeId(recipe.id, recipe.title);
  const keywords = (recipe.keywords ?? [])
    .map((k) => k.trim().slice(0, 120))
    .filter(Boolean)
    .slice(0, 15);
  const equipment = (recipe.equipment ?? [])
    .map((e) => e.trim().slice(0, 120))
    .filter(Boolean)
    .slice(0, 30);

  const ingredients = recipe.ingredients.slice(0, 60).map((ing) => ({
    name: ing.name.trim().slice(0, 120),
    amount: Number.isFinite(ing.amount) ? ing.amount : 0,
    unit: ing.unit.trim().slice(0, 40),
    ...(ing.note?.trim() ? { note: ing.note.trim().slice(0, 160) } : {}),
    ...(ing.optional ? { optional: true } : {}),
  }));

  const steps = recipe.steps.slice(0, 40).map((st, idx) =>
    stripUndefined({
      id: typeof st.id === 'number' && Number.isFinite(st.id) ? st.id : idx + 1,
      icon: (st.icon || 'Utensils').trim().slice(0, 40),
      title: st.title.trim().slice(0, 120),
      text: st.text.trim().slice(0, 2000),
      timerSec:
        typeof st.timerSec === 'number' && Number.isFinite(st.timerSec) && st.timerSec > 0
          ? Math.round(st.timerSec)
          : null,
      ...(typeof st.timerSec === 'number' &&
      st.timerSec > 0 &&
      typeof st.timerMaxSec === 'number' &&
      Number.isFinite(st.timerMaxSec) &&
      Math.round(st.timerMaxSec) > Math.round(st.timerSec)
        ? { timerMaxSec: Math.round(st.timerMaxSec) }
        : {}),
      ...(typeof st.timerEnabled === 'boolean' ? { timerEnabled: st.timerEnabled } : {}),
      ...(st.timeType === 'active' || st.timeType === 'cook' || st.timeType === 'rest'
        ? { timeType: st.timeType }
        : {}),
      ...(typeof st.timerPerRepeat === 'boolean' ? { timerPerRepeat: st.timerPerRepeat } : {}),
      ...(typeof st.repeat === 'number' && st.repeat > 1 ? { repeat: Math.round(st.repeat) } : {}),
      ...(st.ingredients && st.ingredients.length > 0
        ? {
            ingredients: st.ingredients.slice(0, 40).map((ing) => ({
              name: ing.name.trim().slice(0, 120),
              amount: Number.isFinite(ing.amount) ? ing.amount : 0,
              unit: ing.unit.trim().slice(0, 40),
              ...(ing.note?.trim() ? { note: ing.note.trim().slice(0, 160) } : {}),
              ...(ing.optional ? { optional: true } : {}),
            })),
          }
        : {}),
      ...(st.equipment && st.equipment.length > 0
        ? {
            equipment: st.equipment
              .map((eq) => eq.trim().slice(0, 120))
              .filter(Boolean)
              .slice(0, 20),
          }
        : {}),
      ...(isHttpsUrl(st.imageUrl, 500) ? { imageUrl: st.imageUrl.trim() } : {}),
      ...(typeof st.imageIsAiGenerated === 'boolean'
        ? { imageIsAiGenerated: st.imageIsAiGenerated }
        : {}),
      ...(st.parallelGroup?.trim() ? { parallelGroup: st.parallelGroup.trim().slice(0, 60) } : {}),
      ...(typeof st.parallelWith === 'number' ? { parallelWith: st.parallelWith } : {}),
      ...(st.withEquipment && st.withEquipment.length > 0 ? { withEquipment: st.withEquipment } : {}),
      ...(st.withoutEquipment && st.withoutEquipment.length > 0
        ? { withoutEquipment: st.withoutEquipment }
        : {}),
    }),
  );

  const safeBaseServings =
    Number.isFinite(recipe.baseServings) && recipe.baseServings > 0
      ? Math.min(1000, recipe.baseServings)
      : 4;

  const payload: Record<string, unknown> = {
    id,
    ownerId,
    authorDisplayName: (authorDisplayName.trim() || 'Hobbykoch').slice(0, 60),
    title: recipe.title.trim().slice(0, 120),
    subtitle: recipe.subtitle.trim().slice(0, 240),
    baseServings: safeBaseServings,
    servingsLabel: (recipe.servingsLabel.trim() || 'Portionen').slice(0, 40),
    prepMode: (recipe.prepMode.trim() || 'Von Hand').slice(0, 60),
    visibility,
    ingredients,
    steps,
  };

  const validCourses = new Set<RecipeCourse>([
    'starter',
    'main',
    'side',
    'dessert',
    'bakery',
    'sauce',
    'breakfast',
    'snack',
    'drink',
  ]);
  const validMethods = new Set<CookingMethod>(['cooking', 'baking', 'no-cook']);

  if (recipe.course && validCourses.has(recipe.course)) {
    payload.course = recipe.course;
  }
  if (recipe.cookingMethods && recipe.cookingMethods.length > 0) {
    const cleanMethods = Array.from(new Set(recipe.cookingMethods.filter((m) => validMethods.has(m)))).slice(0, 3);
    if (cleanMethods.length > 0) {
      payload.cookingMethods = cleanMethods;
    }
  }
  if (keywords.length > 0) payload.keywords = keywords;
  if (equipment.length > 0) payload.equipment = equipment;
  if (isHttpsUrl(recipe.imageUrl, 500)) payload.imageUrl = recipe.imageUrl.trim();
  if (typeof recipe.imageIsAiGenerated === 'boolean') {
    payload.imageIsAiGenerated = recipe.imageIsAiGenerated;
  }
  if (recipe.basedOnRecipeId && ID_REGEX.test(recipe.basedOnRecipeId)) {
    payload.basedOnRecipeId = recipe.basedOnRecipeId;
  }
  if (recipe.adaptiveConfig && typeof recipe.adaptiveConfig === 'object') {
    payload.adaptiveConfig = stripUndefined(recipe.adaptiveConfig);
  }
  if (
    recipe.sourceType === 'official' ||
    recipe.sourceType === 'community' ||
    recipe.sourceType === 'restaurant'
  ) {
    payload.sourceType = recipe.sourceType;
  }
  if (recipe.restaurantName?.trim()) {
    payload.restaurantName = recipe.restaurantName.trim().slice(0, 100);
  }
  if (recipe.restaurantLocation?.trim()) {
    payload.restaurantLocation = recipe.restaurantLocation.trim().slice(0, 100);
  }
  if (isHttpsUrl(recipe.restaurantWebsite, 300)) {
    payload.restaurantWebsite = recipe.restaurantWebsite.trim();
  }
  if (isHttpsUrl(recipe.youtubeUrl, 300)) {
    payload.youtubeUrl = recipe.youtubeUrl.trim();
  }
  if (recipe.nutrition && recipe.nutrition.basis === 'per-serving') {
    const clamp = (val: unknown, max: number): number => {
      const n = typeof val === 'number' && Number.isFinite(val) ? val : 0;
      return Math.max(0, Math.min(max, Math.round(n * 10) / 10));
    };
    const note = recipe.nutrition.note?.trim().slice(0, 200);
    payload.nutrition = {
      basis: 'per-serving',
      kcal: clamp(recipe.nutrition.kcal, 20000),
      protein: clamp(recipe.nutrition.protein, 2000),
      carbs: clamp(recipe.nutrition.carbs, 2000),
      sugar: clamp(recipe.nutrition.sugar, 2000),
      fat: clamp(recipe.nutrition.fat, 2000),
      saturatedFat: clamp(recipe.nutrition.saturatedFat, 2000),
      fiber: clamp(recipe.nutrition.fiber, 1000),
      salt: clamp(recipe.nutrition.salt, 500),
      ...(note ? { note } : {}),
    };
  }

  return stripUndefined(payload);
}

const VALID_COURSES = new Set<RecipeCourse>([
  'starter',
  'main',
  'side',
  'dessert',
  'bakery',
  'sauce',
  'breakfast',
  'snack',
  'drink',
]);
const VALID_METHODS = new Set<CookingMethod>(['cooking', 'baking', 'no-cook']);

function normalizeSourceType(
  requested: RecipeSourceType | undefined,
  existing: RecipeSourceType | undefined,
  isAdmin: boolean,
): RecipeSourceType {
  if (isAdmin) {
    return requested ?? existing ?? 'official';
  }
  if (existing && existing !== 'community') {
    return existing;
  }
  return 'community';
}

function parseNutrition(raw: unknown): RecipeNutritionOverride | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const n = raw as Record<string, unknown>;
  if (n.basis !== 'per-serving') return undefined;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
  const kcal = num(n.kcal);
  const protein = num(n.protein);
  const carbs = num(n.carbs);
  const sugar = num(n.sugar);
  const fat = num(n.fat);
  const saturatedFat = num(n.saturatedFat);
  const fiber = num(n.fiber);
  const salt = num(n.salt);
  if (
    kcal === null ||
    protein === null ||
    carbs === null ||
    sugar === null ||
    fat === null ||
    saturatedFat === null ||
    fiber === null ||
    salt === null
  ) {
    return undefined;
  }
  return {
    basis: 'per-serving',
    kcal,
    protein,
    carbs,
    sugar,
    fat,
    saturatedFat,
    fiber,
    salt,
    ...(typeof n.note === 'string' && n.note.trim() ? { note: n.note.trim() } : {}),
  };
}

function docToRecipe(id: string, data: DocumentData): Recipe | null {
  if (!data || typeof data !== 'object') return null;
  if (typeof data.title !== 'string' || !Array.isArray(data.ingredients) || !Array.isArray(data.steps)) {
    return null;
  }
  const parsedMethods = Array.isArray(data.cookingMethods)
    ? (data.cookingMethods.filter((m) => VALID_METHODS.has(m as CookingMethod)) as CookingMethod[])
    : undefined;
  return {
    id: typeof data.id === 'string' && data.id ? data.id : id,
    ownerId: typeof data.ownerId === 'string' ? data.ownerId : undefined,
    authorDisplayName: typeof data.authorDisplayName === 'string' ? data.authorDisplayName : undefined,
    visibility:
      data.visibility === 'private' || data.visibility === 'pending' || data.visibility === 'public'
        ? data.visibility
        : 'public',
    title: data.title,
    subtitle: typeof data.subtitle === 'string' ? data.subtitle : '',
    baseServings: typeof data.baseServings === 'number' ? data.baseServings : 4,
    servingsLabel: typeof data.servingsLabel === 'string' ? data.servingsLabel : 'Portionen',
    prepMode: typeof data.prepMode === 'string' ? data.prepMode : 'Von Hand',
    course:
      typeof data.course === 'string' && VALID_COURSES.has(data.course as RecipeCourse)
        ? (data.course as RecipeCourse)
        : undefined,
    cookingMethods: parsedMethods && parsedMethods.length > 0 ? parsedMethods : undefined,
    keywords: Array.isArray(data.keywords) ? data.keywords.filter((k) => typeof k === 'string') : undefined,
    equipment: Array.isArray(data.equipment) ? data.equipment.filter((e) => typeof e === 'string') : undefined,
    ingredients: data.ingredients,
    steps: data.steps,
    imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl : undefined,
    imageIsAiGenerated: typeof data.imageIsAiGenerated === 'boolean' ? data.imageIsAiGenerated : undefined,
    basedOnRecipeId: typeof data.basedOnRecipeId === 'string' ? data.basedOnRecipeId : undefined,
    adaptiveConfig:
      data.adaptiveConfig && typeof data.adaptiveConfig === 'object' ? data.adaptiveConfig : undefined,
    sourceType:
      data.sourceType === 'official' ||
      data.sourceType === 'community' ||
      data.sourceType === 'restaurant'
        ? data.sourceType
        : undefined,
    restaurantName: typeof data.restaurantName === 'string' ? data.restaurantName : undefined,
    restaurantLocation: typeof data.restaurantLocation === 'string' ? data.restaurantLocation : undefined,
    restaurantWebsite: typeof data.restaurantWebsite === 'string' ? data.restaurantWebsite : undefined,
    youtubeUrl: typeof data.youtubeUrl === 'string' ? data.youtubeUrl : undefined,
    nutrition: parseNutrition(data.nutrition),
    createdAt:
      data.createdAt instanceof Timestamp
        ? data.createdAt.toDate().toISOString()
        : typeof data.createdAt === 'string'
          ? data.createdAt
          : undefined,
  };
}

export async function fetchRecipesFromCloud(
  user: AuthUser | null,
): Promise<{ recipes: Recipe[]; cloudCount: number }> {
  const byId = new Map<string, { recipe: Recipe; updatedMs: number }>();

  const collect = (snapDocs: { id: string; data: () => DocumentData }[]) => {
    for (const d of snapDocs) {
      const data = d.data();
      const recipe = docToRecipe(d.id, data);
      if (!recipe) continue;
      const ts = data.updatedAt as { toMillis?: () => number } | undefined;
      const updatedMs = ts && typeof ts.toMillis === 'function' ? ts.toMillis() : 0;
      const prev = byId.get(recipe.id);
      if (!prev || updatedMs >= prev.updatedMs) {
        byId.set(recipe.id, { recipe, updatedMs });
      }
    }
  };

  try {
    // 1. Public recipes (readable by guests & signed-in users)
    const publicSnap = await getDocs(
      query(collection(db, RECIPES_COLLECTION), where('visibility', '==', 'public'), limit(100)),
    );
    collect(publicSnap.docs);

    // 2. Signed-in user's own private/pending recipes
    if (user?.id) {
      const ownSnap = await getDocs(
        query(collection(db, RECIPES_COLLECTION), where('ownerId', '==', user.id), limit(100)),
      );
      collect(ownSnap.docs);
    }

    // 3. Admin queue of pending submissions
    if (user?.isAdmin && user.emailVerified) {
      const pendingSnap = await getDocs(
        query(collection(db, RECIPES_COLLECTION), where('visibility', '==', 'pending'), limit(50)),
      );
      collect(pendingSnap.docs);
    }

    const sorted = Array.from(byId.values())
      .sort((a, b) => b.updatedMs - a.updatedMs)
      .map((entry) => entry.recipe);

    return { recipes: sorted, cloudCount: sorted.length };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, RECIPES_COLLECTION);
  }
}

export async function saveRecipeToCloud(recipe: Recipe, user: AuthUser): Promise<Recipe> {
  if (!user.emailVerified) {
    throw new Error('Bitte bestätige zuerst deine E-Mail-Adresse.');
  }
  const id = sanitizeId(recipe.id, recipe.title);
  const path = `${RECIPES_COLLECTION}/${id}`;
  const ref = doc(db, RECIPES_COLLECTION, id);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const existingData = snap.data();
      const existingOwner = typeof existingData.ownerId === 'string' ? existingData.ownerId : user.id;
      const existingVisibility =
        existingData.visibility === 'private' ||
        existingData.visibility === 'pending' ||
        existingData.visibility === 'public'
          ? existingData.visibility
          : 'private';
      const existingSourceType =
        existingData.sourceType === 'official' ||
        existingData.sourceType === 'community' ||
        existingData.sourceType === 'restaurant'
          ? (existingData.sourceType as RecipeSourceType)
          : undefined;
      const nextSourceType = normalizeSourceType(recipe.sourceType, existingSourceType, user.isAdmin);
      const nextVisibility = normalizeVisibility(recipe.visibility, existingVisibility, user.isAdmin);
      const authorName =
        existingOwner === user.id
          ? user.publicDisplayName
          : (existingData.authorDisplayName as string) || user.publicDisplayName;
      const payload = buildPayload(
        { ...recipe, id, sourceType: nextSourceType },
        existingOwner,
        authorName,
        nextVisibility,
      );

      // Update keeps immutable id, ownerId, and createdAt untouched
      const { id: _id, ownerId: _ownerId, ...mutableFields } = payload;
      void _id;
      void _ownerId;
      await updateDoc(ref, {
        ...mutableFields,
        ...(!recipe.nutrition ? { nutrition: deleteField() } : {}),
        updatedAt: serverTimestamp(),
      });

      return {
        ...recipe,
        id,
        ownerId: existingOwner,
        authorDisplayName: authorName,
        visibility: nextVisibility,
        sourceType: nextSourceType,
      };
    }

    const nextVisibility = normalizeVisibility(recipe.visibility, undefined, user.isAdmin);
    const nextSourceType = normalizeSourceType(recipe.sourceType, undefined, user.isAdmin);
    const payload = buildPayload(
      { ...recipe, id, sourceType: nextSourceType },
      user.id,
      user.publicDisplayName,
      nextVisibility,
    );
    await setDoc(ref, {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      ...recipe,
      id,
      ownerId: user.id,
      authorDisplayName: user.publicDisplayName,
      visibility: nextVisibility,
      sourceType: nextSourceType,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function setRecipeVisibilityInCloud(
  recipeId: string,
  visibility: RecipeVisibility,
): Promise<void> {
  const path = `${RECIPES_COLLECTION}/${recipeId}`;
  try {
    await updateDoc(doc(db, RECIPES_COLLECTION, recipeId), {
      visibility,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteRecipeFromCloud(recipeId: string): Promise<void> {
  const path = `${RECIPES_COLLECTION}/${recipeId}`;
  try {
    await deleteDoc(doc(db, RECIPES_COLLECTION, recipeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

/**
 * Explicit one-click admin action to seed the starter recipes into Firestore.
 * Bounded (<= 10 docs) and never executed automatically on mount.
 */
export async function seedStarterRecipesToCloud(
  starters: Recipe[],
  adminUser: AuthUser,
): Promise<number> {
  if (!adminUser.isAdmin || !adminUser.emailVerified) {
    throw new Error('Nur Admins können Start-Rezepte in die Datenbank übertragen.');
  }
  const batch = starters.slice(0, 10);
  let written = 0;

  for (const starter of batch) {
    const id = sanitizeId(starter.id, starter.title);
    const path = `${RECIPES_COLLECTION}/${id}`;
    const ref = doc(db, RECIPES_COLLECTION, id);
    try {
      const existing = await getDoc(ref);
      if (existing.exists()) continue;
      // Omit local bundled asset URL so Vite's getRecipeCoverImage() keeps resolving cleanly
      const cleanStarter: Recipe = { ...starter, id, imageUrl: undefined };
      const payload = buildPayload(
        cleanStarter,
        adminUser.id,
        adminUser.publicDisplayName,
        'public',
      );
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      written++;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  }

  return written;
}
