import {
  CookingMethod,
  EquipmentKey,
  Ingredient,
  Recipe,
  RecipeCourse,
  RecipeSourceType,
  RecipeStep,
  StepEquipmentVariant,
  StepTimeType,
} from '../types/recipe';
import { VALID_EQUIPMENT_KEYS } from './preferences';
import { deriveEquipmentFromSteps, deriveIngredientsFromSteps } from './recipeHelpers';

function parseEquipmentVariants(raw: unknown): StepEquipmentVariant[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const result: StepEquipmentVariant[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const obj = entry as Record<string, unknown>;
    if (typeof obj.requires !== 'string' || !VALID_EQUIPMENT_KEYS.has(obj.requires as EquipmentKey)) {
      continue;
    }
    if (typeof obj.text !== 'string' || !obj.text.trim()) continue;
    const variant: StepEquipmentVariant = {
      requires: obj.requires as EquipmentKey,
      text: obj.text.trim(),
    };
    if (typeof obj.title === 'string' && obj.title.trim()) variant.title = obj.title.trim();
    if (typeof obj.icon === 'string' && obj.icon.trim()) variant.icon = obj.icon.trim();
    if (obj.timerSec === null) {
      variant.timerSec = null;
    } else if (typeof obj.timerSec === 'number' && Number.isFinite(obj.timerSec) && obj.timerSec >= 0) {
      variant.timerSec = obj.timerSec > 0 ? Math.round(obj.timerSec) : null;
    }
    result.push(variant);
  }
  return result.length > 0 ? result : undefined;
}

export function getAverageRating(ratings: number[]): { avg: number; formatted: string; count: number } {
  if (!ratings || ratings.length === 0) {
    return { avg: 0, formatted: '–', count: 0 };
  }
  const sum = ratings.reduce((acc, v) => acc + v, 0);
  const avg = sum / ratings.length;
  return {
    avg,
    formatted: `${avg.toFixed(1).replace('.', ',')} / 5`,
    count: ratings.length,
  };
}

/**
 * Total estimated duration of a recipe summed from all step timers (in seconds).
 */
export function getTotalTimerSeconds(recipe: Recipe): number {
  return recipe.steps.reduce((sum, step) => {
    if (step.timerSec && step.timerSec > 0) {
      return sum + step.timerSec;
    }
    return sum;
  }, 0);
}

/**
 * True when a step has a positive duration and its interactive timer has not been disabled.
 */
export function stepHasTimer(step: Pick<RecipeStep, 'timerSec' | 'timerEnabled'>): boolean {
  return Boolean(step.timerSec && step.timerSec > 0 && step.timerEnabled !== false);
}

/**
 * Formats an exact or approximate duration range in readable German (e.g. "30–40 Min." or "1 Std. – 1 Std. 15 Min.").
 */
export function formatDurationRange(minSec: number | null, maxSec?: number | null): string {
  if (!minSec || minSec <= 0) return 'Ohne Zeit';
  if (maxSec && maxSec > minSec) {
    // Compact same-unit format for minutes (e.g. "30–40 Min.")
    if (
      minSec < 3600 &&
      maxSec < 3600 &&
      minSec % 60 === 0 &&
      maxSec % 60 === 0
    ) {
      return `${minSec / 60}–${maxSec / 60} Min.`;
    }
    // Compact same-unit format for whole hours (e.g. "2–3 Std.")
    if (minSec % 3600 === 0 && maxSec % 3600 === 0) {
      return `${minSec / 3600}–${maxSec / 3600} Std.`;
    }
    return `${formatTotalDuration(minSec)} – ${formatTotalDuration(maxSec)}`;
  }
  return formatTotalDuration(minSec);
}

/**
 * Formats a step's duration (exact or range) cleanly in German.
 */
export function formatStepDuration(
  step: Pick<RecipeStep, 'timerSec' | 'timerMaxSec'>,
): string {
  return formatDurationRange(step.timerSec, step.timerMaxSec);
}

/**
 * Formats seconds into readable German duration string (e.g. "16 Std. 35 Min." or "25 Min.").
 */
export function formatTotalDuration(totalSec: number): string {
  if (!totalSec || totalSec <= 0) return 'Ohne Timer';
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = Math.floor(totalSec % 60);

  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours} Std.`);
  if (minutes > 0) parts.push(`${minutes} Min.`);
  if (hours === 0 && minutes === 0 && seconds > 0) parts.push(`${seconds} Sek.`);
  return parts.join(' ');
}

/**
 * Formats milliseconds into crisp kitchen countdown string (HH:MM:SS or MM:SS).
 */
export function formatCountdownMs(ms: number): string {
  const safeMs = Math.max(0, ms);
  const totalSec = Math.ceil(safeMs / 1000);
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;

  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

/**
 * Formats a scaled ingredient amount cleanly in German locale (comma decimal separator).
 * Values with amount === 0 (like "n.B.") stay unchanged.
 */
export function formatScaledAmount(amount: number, baseServings: number, targetServings: number): string {
  if (amount === 0) return '';
  const safeBase = baseServings > 0 ? baseServings : 1;
  const scaled = (amount * targetServings) / safeBase;
  const rounded = Math.round(scaled * 100) / 100;

  if (Number.isInteger(rounded)) {
    return String(rounded);
  }
  // Keep 1 decimal if clean, otherwise max 2
  const oneDecimal = Math.round(rounded * 10) / 10;
  const formatted = Math.abs(rounded - oneDecimal) < 0.005
    ? oneDecimal.toFixed(1)
    : rounded.toFixed(2).replace(/0$/, '');

  return formatted.replace('.', ',');
}

/**
 * Converts seconds to { hours, minutes, seconds } for the editor.
 */
export function splitSeconds(totalSec: number | null): { hours: number; minutes: number; seconds: number } {
  if (!totalSec || totalSec <= 0) {
    return { hours: 0, minutes: 0, seconds: 0 };
  }
  return {
    hours: Math.floor(totalSec / 3600),
    minutes: Math.floor((totalSec % 3600) / 60),
    seconds: Math.floor(totalSec % 60),
  };
}

/**
 * Generates a URL/storage-safe slug ID from a recipe title.
 */
export function slugifyTitle(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return base || `rezept-${Date.now()}`;
}

export interface ValidationResult {
  valid: boolean;
  recipes?: Recipe[];
  error?: string;
}

/**
 * Validates pasted/uploaded JSON string against the exact recipe schema.
 * Accepts either a single Recipe object or an array of Recipe objects.
 */
export function parseAndValidateRecipesJson(raw: string): ValidationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, error: 'Bitte füge zuerst einen JSON-Text ein.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unbekannter Syntaxfehler';
    return {
      valid: false,
      error: `Ungültiges JSON-Format. Bitte prüfe Kommas, Klammern und Anführungszeichen. (${msg})`,
    };
  }

  const list = Array.isArray(parsed) ? parsed : [parsed];
  if (list.length === 0) {
    return { valid: false, error: 'Die JSON-Liste ist leer. Mindestens ein Rezept wird benötigt.' };
  }

  const validated: Recipe[] = [];

  for (let i = 0; i < list.length; i++) {
    const item = list[i] as Record<string, unknown>;
    const label = `Rezept #${i + 1}`;

    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return { valid: false, error: `${label}: Muss ein JSON-Objekt sein.` };
    }
    if (typeof item.id !== 'string' || !item.id.trim()) {
      return { valid: false, error: `${label}: Das Feld "id" fehlt oder ist kein Text.` };
    }
    if (typeof item.title !== 'string' || !item.title.trim()) {
      return { valid: false, error: `${label} ("${item.id}"): Das Feld "title" fehlt oder ist leer.` };
    }
    if (typeof item.subtitle !== 'string') {
      item.subtitle = '';
    }
    if (typeof item.baseServings !== 'number' || !Number.isFinite(item.baseServings) || item.baseServings <= 0) {
      return {
        valid: false,
        error: `${label} ("${item.title}"): "baseServings" muss eine positive Zahl sein.`,
      };
    }
    if (typeof item.servingsLabel !== 'string' || !item.servingsLabel.trim()) {
      return {
        valid: false,
        error: `${label} ("${item.title}"): Das Feld "servingsLabel" fehlt (z. B. "Stück" oder "Portionen").`,
      };
    }
    if (typeof item.prepMode !== 'string') {
      item.prepMode = 'Von Hand';
    }
    const ingredients: Ingredient[] = [];
    if (Array.isArray(item.ingredients)) {
      for (let j = 0; j < item.ingredients.length; j++) {
        const ing = item.ingredients[j] as Record<string, unknown>;
        if (!ing || typeof ing !== 'object') {
          return { valid: false, error: `${label} – Zutat #${j + 1}: Ungültiges Objekt.` };
        }
        if (typeof ing.name !== 'string' || !ing.name.trim()) {
          return { valid: false, error: `${label} – Zutat #${j + 1}: "name" fehlt.` };
        }
        if (typeof ing.amount !== 'number' || !Number.isFinite(ing.amount) || ing.amount < 0) {
          return {
            valid: false,
            error: `${label} – Zutat "${ing.name}": "amount" muss eine Zahl ≥ 0 sein (0 für "n.B.").`,
          };
        }
        if (typeof ing.unit !== 'string') {
          return { valid: false, error: `${label} – Zutat "${ing.name}": "unit" muss ein Text sein.` };
        }
        const cleanIng: Ingredient = {
          name: ing.name.trim(),
          amount: ing.amount,
          unit: ing.unit.trim(),
        };
        if (typeof ing.note === 'string' && ing.note.trim()) cleanIng.note = ing.note.trim();
        if (typeof ing.optional === 'boolean') cleanIng.optional = ing.optional;
        ingredients.push(cleanIng);
      }
    }

    if (!Array.isArray(item.steps) || item.steps.length === 0) {
      return {
        valid: false,
        error: `${label} ("${item.title}"): "steps" muss mindestens einen Schritt enthalten.`,
      };
    }

    const steps: RecipeStep[] = [];
    const seenStepIds = new Set<number>();
    for (let k = 0; k < item.steps.length; k++) {
      const st = item.steps[k] as Record<string, unknown>;
      if (!st || typeof st !== 'object') {
        return { valid: false, error: `${label} – Schritt #${k + 1}: Ungültiges Objekt.` };
      }
      const stepId = typeof st.id === 'number' && Number.isFinite(st.id) ? st.id : k + 1;
      if (seenStepIds.has(stepId)) {
        return {
          valid: false,
          error: `${label} – Schritt #${k + 1}: Doppelte Schritt-ID (${stepId}). Jede ID im Rezept muss eindeutig sein.`,
        };
      }
      seenStepIds.add(stepId);

      if (typeof st.title !== 'string' || !st.title.trim()) {
        return { valid: false, error: `${label} – Schritt #${k + 1}: "title" fehlt.` };
      }
      if (typeof st.text !== 'string' || !st.text.trim()) {
        return { valid: false, error: `${label} – Schritt "${st.title}": "text" fehlt.` };
      }

      let timerSec: number | null = null;
      if (st.timerSec !== null && st.timerSec !== undefined) {
        if (typeof st.timerSec !== 'number' || !Number.isFinite(st.timerSec) || st.timerSec < 0) {
          return {
            valid: false,
            error: `${label} – Schritt "${st.title}": "timerSec" muss null oder eine Zahl ≥ 0 sein.`,
          };
        }
        timerSec = st.timerSec > 0 ? Math.round(st.timerSec) : null;
      }

      const cleanStep: RecipeStep = {
        id: stepId,
        icon: typeof st.icon === 'string' && st.icon.trim() ? st.icon.trim() : 'Utensils',
        title: st.title.trim(),
        text: st.text.trim(),
        timerSec,
      };
      if (
        timerSec &&
        typeof st.timerMaxSec === 'number' &&
        Number.isFinite(st.timerMaxSec) &&
        Math.round(st.timerMaxSec) > timerSec
      ) {
        cleanStep.timerMaxSec = Math.round(st.timerMaxSec);
      }
      if (typeof st.timerEnabled === 'boolean') {
        cleanStep.timerEnabled = st.timerEnabled;
      }
      if (st.timeType === 'active' || st.timeType === 'cook' || st.timeType === 'rest') {
        cleanStep.timeType = st.timeType as StepTimeType;
      }
      if (typeof st.timerPerRepeat === 'boolean') {
        cleanStep.timerPerRepeat = st.timerPerRepeat;
      }
      if (typeof st.repeat === 'number' && Number.isFinite(st.repeat) && st.repeat > 1) {
        cleanStep.repeat = Math.round(st.repeat);
      }
      if (Array.isArray(st.ingredients)) {
        const stepIngs: Ingredient[] = [];
        for (const rawIng of st.ingredients) {
          if (!rawIng || typeof rawIng !== 'object') continue;
          const ingObj = rawIng as Record<string, unknown>;
          if (typeof ingObj.name !== 'string' || !ingObj.name.trim()) continue;
          const amt =
            typeof ingObj.amount === 'number' && Number.isFinite(ingObj.amount) && ingObj.amount >= 0
              ? ingObj.amount
              : 0;
          const cleanStepIng: Ingredient = {
            name: ingObj.name.trim(),
            amount: amt,
            unit: typeof ingObj.unit === 'string' ? ingObj.unit.trim() : '',
          };
          if (typeof ingObj.note === 'string' && ingObj.note.trim()) {
            cleanStepIng.note = ingObj.note.trim();
          }
          if (typeof ingObj.optional === 'boolean') cleanStepIng.optional = ingObj.optional;
          stepIngs.push(cleanStepIng);
        }
        if (stepIngs.length > 0) cleanStep.ingredients = stepIngs;
      }
      if (Array.isArray(st.equipment)) {
        const stepEq = Array.from(
          new Set(
            st.equipment
              .filter((eq): eq is string => typeof eq === 'string')
              .map((eq) => eq.trim())
              .filter(Boolean),
          ),
        );
        if (stepEq.length > 0) cleanStep.equipment = stepEq;
      }
      if (typeof st.imageUrl === 'string' && st.imageUrl.trim()) {
        cleanStep.imageUrl = st.imageUrl.trim();
      }
      if (typeof st.imageIsAiGenerated === 'boolean') {
        cleanStep.imageIsAiGenerated = st.imageIsAiGenerated;
      }
      if (typeof st.parallelGroup === 'string' && st.parallelGroup.trim()) {
        cleanStep.parallelGroup = st.parallelGroup.trim();
      }
      if (typeof st.parallelWith === 'number' && Number.isFinite(st.parallelWith)) {
        cleanStep.parallelWith = st.parallelWith;
      }
      const withEq = parseEquipmentVariants(st.withEquipment);
      if (withEq) {
        cleanStep.withEquipment = withEq;
      }
      const withoutEq = parseEquipmentVariants(st.withoutEquipment);
      if (withoutEq) {
        cleanStep.withoutEquipment = withoutEq;
      }
      steps.push(cleanStep);
    }

    const derivedIngs = deriveIngredientsFromSteps(steps);
    const finalIngredients = derivedIngs.length > 0 ? derivedIngs : ingredients;
    if (finalIngredients.length === 0) {
      return {
        valid: false,
        error: `${label} ("${item.title}"): Mindestens eine Zutat (in den Schritten oder als Liste) wird benötigt.`,
      };
    }

    const recipe: Recipe = {
      id: (item.id as string).trim(),
      title: (item.title as string).trim(),
      subtitle: typeof item.subtitle === 'string' ? item.subtitle.trim() : '',
      baseServings: item.baseServings as number,
      servingsLabel: (item.servingsLabel as string).trim(),
      prepMode: typeof item.prepMode === 'string' && item.prepMode.trim() ? item.prepMode.trim() : 'Von Hand',
      ingredients: finalIngredients,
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
    if (typeof item.course === 'string' && validCourses.has(item.course as RecipeCourse)) {
      recipe.course = item.course as RecipeCourse;
    }
    const validMethods = new Set<CookingMethod>(['cooking', 'baking', 'no-cook']);
    if (Array.isArray(item.cookingMethods)) {
      const cleanMethods = Array.from(
        new Set(item.cookingMethods.filter((m): m is CookingMethod => validMethods.has(m as CookingMethod))),
      );
      if (cleanMethods.length > 0) recipe.cookingMethods = cleanMethods;
    }
    if (
      item.sourceType === 'official' ||
      item.sourceType === 'community' ||
      item.sourceType === 'restaurant'
    ) {
      recipe.sourceType = item.sourceType as RecipeSourceType;
    }
    if (Array.isArray(item.keywords)) {
      const cleanKeywords = Array.from(
        new Set(
          item.keywords
            .filter((k): k is string => typeof k === 'string')
            .map((k) => k.trim())
            .filter(Boolean),
        ),
      );
      if (cleanKeywords.length > 0) {
        recipe.keywords = cleanKeywords;
      }
    }
    const derivedEq = deriveEquipmentFromSteps(steps);
    if (derivedEq.length > 0) {
      recipe.equipment = derivedEq;
    } else if (Array.isArray(item.equipment)) {
      const cleanEquipment = Array.from(
        new Set(
          item.equipment
            .filter((eq): eq is string => typeof eq === 'string')
            .map((eq) => eq.trim())
            .filter(Boolean),
        ),
      );
      if (cleanEquipment.length > 0) {
        recipe.equipment = cleanEquipment;
      }
    }
    if (typeof item.imageUrl === 'string' && item.imageUrl.trim()) {
      recipe.imageUrl = item.imageUrl.trim();
    }
    if (typeof item.imageIsAiGenerated === 'boolean') {
      recipe.imageIsAiGenerated = item.imageIsAiGenerated;
    }
    if (item.adaptiveConfig && typeof item.adaptiveConfig === 'object' && !Array.isArray(item.adaptiveConfig)) {
      recipe.adaptiveConfig = item.adaptiveConfig as Recipe['adaptiveConfig'];
    }

    validated.push(recipe);
  }

  return { valid: true, recipes: validated };
}
