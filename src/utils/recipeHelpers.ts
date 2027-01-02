import {
  CookingMethod,
  Ingredient,
  Recipe,
  RecipeCourse,
  RecipeSourceType,
  RecipeStep,
  StepTimeType,
} from '../types/recipe';
import type { PendingShoppingIngredient } from '../types/shoppingList';

export const SOURCE_TYPE_META: Record<
  RecipeSourceType,
  { label: string; shortLabel: string; description: string }
> = {
  official: {
    label: 'Geschmackssache-Rezept',
    shortLabel: 'Geschmackssache',
    description: 'Von Geschmackssache erstellt und erprobt',
  },
  community: {
    label: 'Community-Rezept',
    shortLabel: 'Community',
    description: 'Von einem Mitglied geteilt',
  },
  restaurant: {
    label: 'Restaurant-Rezept',
    shortLabel: 'Restaurant',
    description: 'Von einem Partner-Restaurant geteilt',
  },
};

export const SOURCE_TYPE_ORDER: RecipeSourceType[] = ['official', 'community', 'restaurant'];

export const COURSE_META: Record<RecipeCourse, { label: string }> = {
  starter: { label: 'Vorspeise' },
  main: { label: 'Hauptgericht' },
  side: { label: 'Beilage' },
  dessert: { label: 'Nachspeise' },
  bakery: { label: 'Brot & Gebäck' },
  sauce: { label: 'Soße & Dip' },
  breakfast: { label: 'Frühstück' },
  snack: { label: 'Snack' },
  drink: { label: 'Getränk' },
};

export const CORE_COURSES: RecipeCourse[] = [
  'starter',
  'main',
  'side',
  'dessert',
  'bakery',
  'sauce',
];

export const ALL_COURSES: RecipeCourse[] = [
  'starter',
  'main',
  'side',
  'dessert',
  'bakery',
  'sauce',
  'breakfast',
  'snack',
  'drink',
];

export const COOKING_METHOD_META: Record<CookingMethod, { label: string }> = {
  cooking: { label: 'Kochen' },
  baking: { label: 'Backen' },
  'no-cook': { label: 'Ohne Hitze / Kalt' },
};

export const ALL_COOKING_METHODS: CookingMethod[] = ['cooking', 'baking', 'no-cook'];

export const TIME_TYPE_LABELS: Record<StepTimeType, string> = {
  active: 'Arbeitszeit',
  cook: 'Koch-/Backzeit',
  rest: 'Ruhezeit',
};

export function getEffectiveSourceType(recipe: Recipe): RecipeSourceType {
  if (
    recipe.sourceType === 'official' ||
    recipe.sourceType === 'community' ||
    recipe.sourceType === 'restaurant'
  ) {
    return recipe.sourceType;
  }
  return 'official';
}

export function getCookTimeLabel(recipe: Recipe): string {
  const methods = recipe.cookingMethods ?? [];
  const hasBaking = methods.includes('baking');
  const hasCooking = methods.includes('cooking');
  if (hasBaking && !hasCooking) return 'Backzeit';
  if (hasCooking && !hasBaking) return 'Kochzeit';
  return 'Koch-/Backzeit';
}

/**
 * Fallback heuristic for legacy or imported recipes where a step does not specify timeType yet.
 */
export function inferStepTimeType(step: RecipeStep): StepTimeType {
  if (step.timeType === 'active' || step.timeType === 'cook' || step.timeType === 'rest') {
    return step.timeType;
  }
  const haystack = `${step.title} ${step.text}`.toLowerCase();
  if (
    /(ruhen|gare|reifen|kaltstell|kühlen|kühl|abkühl|auskühl|durchziehen|ziehen lassen|trocknen|aklimatisier|akklimatisier|entspannen)/.test(
      haystack,
    )
  ) {
    return 'rest';
  }
  if (
    /(backen|ausbacken|einschießen|vorheizen|kochen|köcheln|braten|anbraten|dünsten|schmoren|grillen|frittieren|dampf)/.test(
      haystack,
    )
  ) {
    return 'cook';
  }
  return 'active';
}

export interface RecipeTimeBreakdown {
  activeSec: number;
  activeMaxSec: number;
  cookSec: number;
  cookMaxSec: number;
  restSec: number;
  restMaxSec: number;
  totalSec: number;
  totalMaxSec: number;
  cookLabel: string;
}

/**
 * Calculates active, cook/bake, rest, and effective wall-clock total durations from steps.
 * Parallel steps sharing the same parallelGroup only contribute the max duration once to totalSec.
 */
export function getRecipeTimeBreakdown(recipe: Recipe): RecipeTimeBreakdown {
  let activeSec = 0;
  let activeMaxSec = 0;
  let cookSec = 0;
  let cookMaxSec = 0;
  let restSec = 0;
  let restMaxSec = 0;
  let nonParallelTotal = 0;
  let nonParallelMaxTotal = 0;
  const groupMax = new Map<string, number>();
  const groupMaxUpper = new Map<string, number>();

  for (const step of recipe.steps) {
    if (!step.timerSec || step.timerSec <= 0) continue;
    const multiplier = step.timerPerRepeat && step.repeat && step.repeat > 1 ? step.repeat : 1;
    const sec = Math.round(step.timerSec * multiplier);
    const upperSecRaw =
      step.timerMaxSec && step.timerMaxSec > step.timerSec ? step.timerMaxSec : step.timerSec;
    const maxSec = Math.round(upperSecRaw * multiplier);
    const type = inferStepTimeType(step);

    if (type === 'active') {
      activeSec += sec;
      activeMaxSec += maxSec;
    } else if (type === 'cook') {
      cookSec += sec;
      cookMaxSec += maxSec;
    } else {
      restSec += sec;
      restMaxSec += maxSec;
    }

    if (step.parallelGroup) {
      const prev = groupMax.get(step.parallelGroup) ?? 0;
      if (sec > prev) groupMax.set(step.parallelGroup, sec);
      const prevUpper = groupMaxUpper.get(step.parallelGroup) ?? 0;
      if (maxSec > prevUpper) groupMaxUpper.set(step.parallelGroup, maxSec);
    } else {
      nonParallelTotal += sec;
      nonParallelMaxTotal += maxSec;
    }
  }

  let parallelTotal = 0;
  for (const val of groupMax.values()) {
    parallelTotal += val;
  }
  let parallelMaxTotal = 0;
  for (const val of groupMaxUpper.values()) {
    parallelMaxTotal += val;
  }

  return {
    activeSec,
    activeMaxSec,
    cookSec,
    cookMaxSec,
    restSec,
    restMaxSec,
    totalSec: nonParallelTotal + parallelTotal,
    totalMaxSec: nonParallelMaxTotal + parallelMaxTotal,
    cookLabel: getCookTimeLabel(recipe),
  };
}

/**
 * Formats a compact duration for recipe cards (e.g. "20 Min." or "12 Std. 30 Min.").
 */
export function formatCompactDuration(totalSec: number): string {
  if (!totalSec || totalSec <= 0) return '–';
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.round((totalSec % 3600) / 60);
  if (hours > 0 && minutes === 60) {
    return `${hours + 1} Std.`;
  }
  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours} Std.`);
  if (minutes > 0) parts.push(`${minutes} Min.`);
  if (parts.length === 0) return '< 1 Min.';
  return parts.join(' ');
}

/**
 * Formats a compact exact or range duration (e.g. "30–40 Min." or "1 Std. – 1 Std. 15 Min.").
 */
export function formatCompactDurationRange(minSec: number, maxSec?: number): string {
  if (!minSec || minSec <= 0) return '–';
  if (!maxSec || maxSec <= minSec) {
    return formatCompactDuration(minSec);
  }
  if (minSec < 3600 && maxSec < 3600) {
    const minM = Math.round(minSec / 60);
    const maxM = Math.round(maxSec / 60);
    if (minM === maxM) return formatCompactDuration(minSec);
    return `${minM}–${maxM} Min.`;
  }
  if (minSec % 3600 === 0 && maxSec % 3600 === 0) {
    return `${minSec / 3600}–${maxSec / 3600} Std.`;
  }
  return `${formatCompactDuration(minSec)} – ${formatCompactDuration(maxSec)}`;
}

/**
 * Normalizes an ingredient name for duplicate merging & Rezeptfinder matching.
 */
export function normalizeIngredientKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Merges duplicate ingredients across steps (summing amounts when name + unit match).
 */
export function aggregateIngredients(items: Ingredient[]): Ingredient[] {
  const result: Ingredient[] = [];
  const indexMap = new Map<string, number>();

  for (const raw of items) {
    const cleanName = raw.name.trim();
    if (!cleanName) continue;
    const cleanUnit = (raw.unit || '').trim() || (raw.amount === 0 ? 'n.B.' : '');
    const key = `${normalizeIngredientKey(cleanName)}::${cleanUnit.toLowerCase()}`;
    const existingIdx = indexMap.get(key);

    if (existingIdx !== undefined) {
      const prev = result[existingIdx];
      const nextAmount =
        prev.amount === 0 && raw.amount === 0
          ? 0
          : Math.round(((prev.amount || 0) + (raw.amount || 0)) * 100) / 100;
      const mergedNotes = Array.from(
        new Set(
          [prev.note, raw.note]
            .map((n) => n?.trim())
            .filter((n): n is string => Boolean(n)),
        ),
      );
      result[existingIdx] = {
        ...prev,
        amount: nextAmount,
        optional: Boolean(prev.optional && raw.optional),
        ...(mergedNotes.length > 0 ? { note: mergedNotes.join(', ') } : {}),
      };
    } else {
      const entry: Ingredient = {
        name: cleanName,
        amount: Number.isFinite(raw.amount) && raw.amount >= 0 ? raw.amount : 0,
        unit: cleanUnit,
      };
      if (raw.note?.trim()) entry.note = raw.note.trim();
      if (raw.optional) entry.optional = true;
      indexMap.set(key, result.length);
      result.push(entry);
    }
  }

  return result;
}

/**
 * Derives the complete, deduplicated ingredient list exclusively from recipe steps.
 */
export function deriveIngredientsFromSteps(steps: RecipeStep[]): Ingredient[] {
  const collected: Ingredient[] = [];
  for (const step of steps) {
    if (step.ingredients && step.ingredients.length > 0) {
      collected.push(...step.ingredients);
    }
  }
  return aggregateIngredients(collected);
}

/**
 * Derives the complete, deduplicated equipment list exclusively from recipe steps.
 */
export function deriveEquipmentFromSteps(steps: RecipeStep[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const step of steps) {
    for (const eq of step.equipment ?? []) {
      const trimmed = eq.trim();
      if (!trimmed) continue;
      const lower = trimmed.toLowerCase();
      if (!seen.has(lower)) {
        seen.add(lower);
        result.push(trimmed);
      }
    }
  }
  return result;
}

/**
 * Returns true if at least one step already stores structured step-level ingredients.
 */
export function hasStepIngredients(recipe: Recipe): boolean {
  return recipe.steps.some((s) => Array.isArray(s.ingredients) && s.ingredients.length > 0);
}

/**
 * German/Austrian/Swiss ingredient synonym groups for forgiving Rezeptfinder search.
 */
const INGREDIENT_SYNONYM_GROUPS: string[][] = [
  ['mehl', 'weizenmehl', 'dinkelmehl', 'type 405', 'type 550', 'typ 405', 'typ 550', 'glattes mehl'],
  ['tomate', 'tomaten', 'paradeiser', 'san-marzano', 'san marzano', 'dosentomaten'],
  ['sahne', 'schlagsahne', 'schlagobers', 'rahm', 'sauerrahm', 'schmand'],
  ['kartoffel', 'kartoffeln', 'erdapfel', 'erdapfeln', 'erdaepfel'],
  ['hefe', 'frischhefe', 'trockenhefe', 'germ'],
  ['knoblauch', 'knoblauchzehe', 'knoblauchzehen'],
  ['zwiebel', 'zwiebeln', 'schalotte', 'schalotten'],
  ['olivenoel', 'olivenol', 'oel'],
  ['puderzucker', 'staubzucker'],
  ['zucker', 'kristallzucker', 'rohrzucker', 'vanillezucker'],
  ['vanille', 'vanillezucker', 'vanilleschote', 'vanilleschoten'],
  ['ei', 'eier'],
  ['apfel', 'aepfel'],
  ['nuss', 'nuesse'],
  ['walnuss', 'walnuesse'],
  ['haselnuss', 'haselnuesse'],
  ['blatt', 'blaetter'],
  ['lorbeerblatt', 'lorbeerblaetter'],
  ['kraut', 'kraeuter'],
  ['wurst', 'wuerste'],
  ['kuerbis', 'kuerbisse'],
  ['pilz', 'pilze'],
  ['butter', 'suessrahmbutter'],
  ['salz', 'meersalz'],
  ['pfeffer', 'schwarzer pfeffer'],
  ['basilikum', 'frisches basilikum'],
  ['zitrone', 'zitronen', 'zitronensaft', 'zitronenschale'],
  ['paprika', 'paprikas', 'paprikaschote', 'paprikaschoten', 'peperoni'],
  ['mozzarella', 'kaese', 'parmesan', 'hartkaese'],
  ['quark', 'topfen'],
  ['gries', 'griess', 'hartweizengriess'],
];

const SYNONYM_LOOKUP = new Map<string, Set<string>>();
for (const group of INGREDIENT_SYNONYM_GROUPS) {
  const normalizedGroup = group.map(normalizeIngredientKey);
  const groupSet = new Set(normalizedGroup);
  for (const term of normalizedGroup) {
    const existing = SYNONYM_LOOKUP.get(term);
    if (existing) {
      for (const item of groupSet) existing.add(item);
    } else {
      SYNONYM_LOOKUP.set(term, new Set(groupSet));
    }
  }
}

/**
 * Generates common German singular/plural variants for a normalized word.
 * Avoids aggressive mutation on very short words (len <= 2) to prevent false positives (e.g. "Ei" != "Eis").
 */
function generateGermanSingularPluralVariants(normWord: string): string[] {
  const out = new Set<string>([normWord]);
  if (!normWord || normWord.includes(' ') || normWord.length < 3) {
    return Array.from(out);
  }

  // Plural -> Singular candidates
  if (normWord.length >= 5 && normWord.endsWith('en')) {
    out.add(normWord.slice(0, -1)); // z. B. tomaten -> tomate
    out.add(normWord.slice(0, -2)); // z. B. bohnen -> bohn, zitronen -> zitron
  }
  if (normWord.length >= 4 && normWord.endsWith('n') && !normWord.endsWith('en')) {
    out.add(normWord.slice(0, -1)); // z. B. zwiebeln -> zwiebel, kartoffeln -> kartoffel, mandeln -> mandel
  }
  if (normWord.length >= 4 && normWord.endsWith('e')) {
    out.add(normWord.slice(0, -1)); // z. B. pilze -> pilz, kerne -> kern, gewuerze -> gewuerz
    out.add(`${normWord}n`); // z. B. tomate -> tomaten, moehre -> moehren
  }
  if (normWord.length >= 4 && normWord.endsWith('s') && !normWord.endsWith('ss') && !normWord.endsWith('is')) {
    out.add(normWord.slice(0, -1)); // z. B. champignons -> champignon, avocados -> avocado
  }

  // Singular -> Plural candidates
  if (!normWord.endsWith('e') && !normWord.endsWith('n') && !normWord.endsWith('s')) {
    out.add(`${normWord}e`); // z. B. pilz -> pilze, kern -> kerne
    out.add(`${normWord}s`); // z. B. champignon -> champignons, steak -> steaks
    if (normWord.endsWith('el') || normWord.endsWith('er')) {
      out.add(`${normWord}n`); // z. B. zwiebel -> zwiebeln, kartoffel -> kartoffeln, mandel -> mandeln
    }
  }
  if (normWord.endsWith('o') || normWord.endsWith('a')) {
    out.add(`${normWord}s`); // z. B. mango -> mangos, paprika -> paprikas
  }

  return Array.from(out).filter((w) => w.length >= 2);
}

export function expandSearchTerm(rawTerm: string): string[] {
  const norm = normalizeIngredientKey(rawTerm);
  if (!norm) return [];
  const terms = new Set<string>(generateGermanSingularPluralVariants(norm));

  const snapshot = Array.from(terms);
  for (const candidate of snapshot) {
    for (const [key, group] of SYNONYM_LOOKUP.entries()) {
      if (key === candidate || (candidate.length >= 3 && key.length >= 3 && (candidate.includes(key) || key.includes(candidate)))) {
        for (const syn of group) {
          terms.add(syn);
          for (const variant of generateGermanSingularPluralVariants(syn)) {
            terms.add(variant);
          }
        }
      }
    }
  }
  return Array.from(terms);
}

export function ingredientMatchesTerm(ingredientName: string, rawTerm: string): boolean {
  const normIng = normalizeIngredientKey(ingredientName);
  const expanded = expandSearchTerm(rawTerm);
  if (!normIng || expanded.length === 0) return false;
  const ingTokens = normIng.split(/[\s-]+/).filter(Boolean);
  return expanded.some((t) => {
    if (t.length <= 2) {
      return ingTokens.includes(t);
    }
    if (ingTokens.includes(t)) return true;
    return normIng.includes(t) || t.includes(normIng);
  });
}

export interface RecipeFinderMatch {
  matchedTerms: string[];
  matchedIngredientIndices: number[];
  missingIngredients: Ingredient[];
  excludedHit: string | null;
  matchRatio: number;
  requiredTotal: number;
  requiredMatched: number;
}

export function evaluateRecipeFinderMatch(
  recipe: Recipe,
  includeTerms: string[],
  excludeTerms: string[],
): RecipeFinderMatch {
  const cleanInclude = includeTerms.map((t) => t.trim()).filter(Boolean);
  const cleanExclude = excludeTerms.map((t) => t.trim()).filter(Boolean);

  // Check exclusion against ingredients & title/keywords
  let excludedHit: string | null = null;
  for (const ex of cleanExclude) {
    const hitIng = recipe.ingredients.find((ing) => ingredientMatchesTerm(ing.name, ex));
    if (hitIng) {
      excludedHit = hitIng.name;
      break;
    }
  }

  const matchedTerms: string[] = [];
  const matchedIdxSet = new Set<number>();

  for (const term of cleanInclude) {
    let found = false;
    recipe.ingredients.forEach((ing, idx) => {
      if (ingredientMatchesTerm(ing.name, term)) {
        matchedIdxSet.add(idx);
        found = true;
      }
    });
    if (found) matchedTerms.push(term);
  }

  const missingIngredients = recipe.ingredients.filter(
    (ing, idx) => !ing.optional && !matchedIdxSet.has(idx),
  );
  const requiredTotal = recipe.ingredients.filter((ing) => !ing.optional).length || 1;
  const requiredMatched = Math.max(0, requiredTotal - missingIngredients.length);

  return {
    matchedTerms,
    matchedIngredientIndices: Array.from(matchedIdxSet),
    missingIngredients,
    excludedHit,
    matchRatio:
      cleanInclude.length > 0
        ? matchedTerms.length / cleanInclude.length
        : 1,
    requiredTotal,
    requiredMatched,
  };
}

/**
 * Helper prepared for future shared shopping list integration:
 * converts missing/selected recipe ingredients with current serving scale.
 */
export function buildPendingShoppingIngredients(
  ingredients: Ingredient[],
  baseServings: number,
  targetServings: number,
  sourceRecipe?: Pick<Recipe, 'id' | 'title'>,
): PendingShoppingIngredient[] {
  const safeBase = baseServings > 0 ? baseServings : 1;
  return ingredients.map((ing) => ({
    name: ing.name,
    amount: ing.amount > 0 ? Math.round(((ing.amount * targetServings) / safeBase) * 100) / 100 : 0,
    unit: ing.unit,
    ...(ing.note ? { note: ing.note } : {}),
    ...(sourceRecipe ? { sourceRecipeId: sourceRecipe.id, sourceRecipeTitle: sourceRecipe.title } : {}),
  }));
}
