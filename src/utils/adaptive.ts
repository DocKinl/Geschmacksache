import {
  AdaptiveSelection,
  Ingredient,
  PrepMethod,
  Recipe,
  RecipeStep,
  SchedulePresetConfig,
  SchedulePresetKey,
  UserPreferences,
  WorkflowMode,
  YeastType,
} from '../types/recipe';
import {
  DEFAULT_PREFERENCES,
  PREP_METHOD_META,
  getAvailablePrepMethods,
} from './preferences';

const YEAST_NAME_REGEX = /(frisch\s*hefe|trocken\s*hefe|\bhefe\b)/i;
const YEAST_EXCLUDE_REGEX = /(hefe\s*flocken|hefe\s*extrakt)/i;

const PREP_METHOD_EQUIPMENT = new Set<string>(['stand-mixer', 'hand-mixer']);

export function isYeastIngredient(ing: Ingredient): boolean {
  if (!ing.name) return false;
  if (YEAST_EXCLUDE_REGEX.test(ing.name)) return false;
  return YEAST_NAME_REGEX.test(ing.name);
}

/**
 * Returns true if the recipe configures yeast switching and/or schedule presets.
 */
export function hasYeastOrScheduleSupport(recipe: Recipe): boolean {
  const cfg = recipe.adaptiveConfig;
  if (!cfg) return false;
  const hasYeast = Boolean(cfg.supportsYeastSwitch && recipe.ingredients.some(isYeastIngredient));
  const hasSchedules = Boolean(cfg.schedulePresets && cfg.schedulePresets.length > 0);
  return hasYeast || hasSchedules;
}

/**
 * Every recipe supports the start/workflow question (Mise en Place vs. Direkt loskochen).
 */
export function hasAdaptiveSupport(_recipe: Recipe): boolean {
  return true;
}

export function getDefaultSelection(
  recipe: Recipe,
  preferences: UserPreferences = DEFAULT_PREFERENCES,
): AdaptiveSelection {
  const cfg = recipe.adaptiveConfig;
  const defaultSchedule: SchedulePresetKey =
    cfg?.defaultSchedule ||
    cfg?.schedulePresets?.[0]?.key ||
    'next-day';
  const canSwitchYeast = Boolean(
    cfg?.supportsYeastSwitch && recipe.ingredients.some(isYeastIngredient),
  );
  const availableMethods = getAvailablePrepMethods(recipe, preferences);
  const defaultMethod: PrepMethod = availableMethods.includes('by-hand')
    ? 'by-hand'
    : (availableMethods[0] ?? 'by-hand');

  return {
    yeast: canSwitchYeast && preferences.preferDryYeast ? 'dry' : 'fresh',
    schedule: defaultSchedule,
    workflow: preferences.defaultWorkflow ?? 'while-cooking',
    prepMethod: defaultMethod,
  };
}

export function roundSmartAmount(val: number): number {
  if (val <= 0) return 0;
  // Keep 1 decimal place for small yeast amounts so 4 * (1/3) -> 1.3 g cleanly
  const rounded = Math.round(val * 10) / 10;
  return rounded > 0 ? rounded : 0.1;
}

export interface AdaptiveResult {
  recipe: Recipe;
  isAdapted: boolean;
  yeastChanged: boolean;
  scheduleChanged: boolean;
  workflowChanged: boolean;
  prepMethodChanged: boolean;
  equipmentChanged: boolean;
  yeastAdjustedBySchedule: boolean;
  effectivePrepMethod: PrepMethod;
  availablePrepMethods: PrepMethod[];
  substitutedEquipment: string[];
  activePreset?: SchedulePresetConfig;
  summaryParts: string[];
  summaryLabel: string;
  omittedStepIds: number[];
  timerChangedStepIds: number[];
}

function buildMiseEnPlaceStep(
  equipment: string[] | undefined,
  ingredients: Ingredient[],
): RecipeStep {
  const parts: string[] = [];

  if (equipment && equipment.length > 0) {
    parts.push(`Utensilien bereitstellen: ${equipment.join(', ')}.`);
  }

  const requiredNames = ingredients
    .filter((ing) => !ing.optional && ing.name.trim())
    .map((ing) => ing.name.trim());
  const optionalNames = ingredients
    .filter((ing) => ing.optional && ing.name.trim())
    .map((ing) => ing.name.trim());

  if (requiredNames.length > 0) {
    parts.push(`Zutaten abwiegen & griffbereit stellen: ${requiredNames.join(', ')}.`);
  }
  if (optionalNames.length > 0) {
    parts.push(`Optional bereitlegen: ${optionalNames.join(', ')}.`);
  }

  parts.push(
    'Erst wenn alles abgewogen und griffbereit steht, mit dem nächsten Schritt starten – so arbeitest du entspannt ohne Hektik.',
  );

  return {
    id: 0,
    icon: 'Scale',
    title: 'Alles vorbereiten (Mise en Place)',
    text: parts.join('\n\n'),
    timerSec: null,
  };
}

/**
 * Pure transformation: returns a new Recipe instance adjusted for yeast type, schedule preset,
 * workflow preference (Mise en Place vs. Direkt loskochen), preparation method, and the user's
 * owned kitchen equipment. Never mutates the original recipe.
 */
export function applyAdaptiveSelection(
  original: Recipe,
  selection: AdaptiveSelection | undefined,
  preferences: UserPreferences = DEFAULT_PREFERENCES,
): AdaptiveResult {
  const cfg = original.adaptiveConfig;
  const availablePrepMethods = getAvailablePrepMethods(original, preferences);
  const defaultSel = getDefaultSelection(original, preferences);

  // Enforce strict equipment filter: if user doesn't own e.g. stand-mixer, never use it
  const requestedPrepMethod = selection?.prepMethod;
  const effectivePrepMethod: PrepMethod =
    requestedPrepMethod && availablePrepMethods.includes(requestedPrepMethod)
      ? requestedPrepMethod
      : availablePrepMethods.includes('by-hand')
        ? 'by-hand'
        : (availablePrepMethods[0] ?? 'by-hand');

  const prepMethodChanged =
    availablePrepMethods.length > 0 && effectivePrepMethod !== 'by-hand';

  const workflow: WorkflowMode =
    selection?.workflow ?? preferences.defaultWorkflow ?? 'while-cooking';
  const workflowChanged = workflow === 'mise-en-place';

  const hasYeastOrSchedule = hasYeastOrScheduleSupport(original);
  const canSwitchYeast = Boolean(
    hasYeastOrSchedule && cfg?.supportsYeastSwitch && original.ingredients.some(isYeastIngredient),
  );
  const yeast: YeastType = canSwitchYeast ? (selection?.yeast ?? defaultSel.yeast) : 'fresh';
  const preset = hasYeastOrSchedule
    ? cfg?.schedulePresets?.find((p) => p.key === (selection?.schedule ?? defaultSel.schedule))
    : undefined;
  const baseScheduleKey: SchedulePresetKey =
    cfg?.defaultSchedule || cfg?.schedulePresets?.[0]?.key || 'next-day';

  const yeastChanged = canSwitchYeast && yeast !== 'fresh';
  const scheduleChanged = Boolean(preset && preset.key !== baseScheduleKey);

  // 1. Substitute equipment entries for appliances the user does not own
  const substitutedEquipment: string[] = [];
  let nextEquipment = original.equipment;
  if (original.equipment && original.equipment.length > 0 && cfg?.equipmentSubstitutions?.length) {
    let didSub = false;
    const mapped = original.equipment.map((item) => {
      const lower = item.toLowerCase();
      for (const sub of cfg.equipmentSubstitutions ?? []) {
        if (!preferences.equipment[sub.requires]) {
          const target = sub.originalItem.toLowerCase();
          if (lower === target || lower.includes(target)) {
            didSub = true;
            substitutedEquipment.push(sub.fallbackItem);
            return sub.fallbackItem;
          }
        }
      }
      return item;
    });
    if (didSub) {
      nextEquipment = Array.from(new Set(mapped));
    }
  }

  const dryRatio = cfg?.dryYeastRatio ?? 1 / 3;
  const scheduleYeastFactor = preset?.yeastFactor ?? 1;
  const yeastAdjustedBySchedule = Math.abs(scheduleYeastFactor - 1) > 0.001;

  // 2. Transform ingredients (never touch amount === 0)
  const nextIngredients: Ingredient[] =
    yeastChanged || yeastAdjustedBySchedule
      ? original.ingredients.map((ing) => {
          if (!isYeastIngredient(ing) || ing.amount === 0) return ing;

          let amount = ing.amount * scheduleYeastFactor;
          let name = ing.name;
          const notes: string[] = ing.note ? [ing.note] : [];

          if (yeast === 'dry') {
            amount = amount * dryRatio;
            name = ing.name.replace(/frisch\s*hefe/i, 'Trockenhefe');
            if (!/trockenhefe/i.test(name)) {
              name = 'Trockenhefe';
            }
            notes.push('ca. 1/3 statt Frischhefe');
          }

          if (yeastAdjustedBySchedule) {
            notes.push(
              scheduleYeastFactor < 1
                ? 'für lange Gare dezent reduziert'
                : 'für schnelle Gare erhöht',
            );
          }

          return {
            ...ing,
            name,
            amount: roundSmartAmount(amount),
            note: notes.length > 0 ? notes.join(' · ') : undefined,
          };
        })
      : original.ingredients;

  // 3. Transform steps (schedule overrides, yeast tips, and equipment variants)
  const omittedStepIds: number[] = [];
  const timerChangedStepIds: number[] = [];
  let stepEquipmentModified = false;

  const overrideMap = new Map(
    (yeastChanged || scheduleChanged ? preset?.stepOverrides ?? [] : []).map((ov) => [
      ov.stepId,
      ov,
    ]),
  );
  const tipStepIds = new Set(yeastChanged ? cfg?.yeastTipStepIds ?? [] : []);
  const dryTip =
    cfg?.dryYeastTip ||
    'Hinweis (Trockenhefe): Trockenhefe direkt unter das Mehl mischen oder kurz in etwas lauwarmem Wasser aktivieren.';

  if (yeastChanged && yeast === 'dry' && tipStepIds.size === 0) {
    const firstYeastStep = original.steps.find((s) => /hefe/i.test(`${s.title} ${s.text}`));
    if (firstYeastStep) tipStepIds.add(firstYeastStep.id);
  }

  let nextSteps: RecipeStep[] = [];
  for (const step of original.steps) {
    const ov = overrideMap.get(step.id);
    if (ov?.omit) {
      omittedStepIds.push(step.id);
      continue;
    }

    let updated: RecipeStep = { ...step };

    if (ov) {
      if (ov.title !== undefined) updated.title = ov.title;
      if (ov.text !== undefined) updated.text = ov.text;
      if (ov.icon !== undefined) updated.icon = ov.icon;
      if (ov.timerSec !== undefined) {
        if (updated.timerSec !== ov.timerSec) {
          timerChangedStepIds.push(step.id);
        }
        updated.timerSec = ov.timerSec;
      }
      if (ov.timeType !== undefined) {
        updated.timeType = ov.timeType;
      }
    }

    // Apply withoutEquipment fallback when user lacks the required appliance
    let appliedWithoutVariant = false;
    if (step.withoutEquipment && step.withoutEquipment.length > 0) {
      const missingVariant = step.withoutEquipment.find(
        (v) => !preferences.equipment[v.requires],
      );
      if (missingVariant) {
        appliedWithoutVariant = true;
        stepEquipmentModified = true;
        if (missingVariant.title !== undefined) updated.title = missingVariant.title;
        updated.text = missingVariant.text;
        if (missingVariant.icon !== undefined) updated.icon = missingVariant.icon;
        if (missingVariant.timerSec !== undefined) {
          if (updated.timerSec !== missingVariant.timerSec) {
            timerChangedStepIds.push(step.id);
          }
          updated.timerSec = missingVariant.timerSec;
        }
      }
    }

    // Apply withEquipment variant when user owns the appliance (and selected that prep method for mixers)
    if (!appliedWithoutVariant && step.withEquipment && step.withEquipment.length > 0) {
      const ownedVariant = step.withEquipment.find((v) => {
        if (!preferences.equipment[v.requires]) return false;
        if (PREP_METHOD_EQUIPMENT.has(v.requires)) {
          return effectivePrepMethod === v.requires;
        }
        return true;
      });
      if (ownedVariant) {
        stepEquipmentModified = true;
        if (ownedVariant.title !== undefined) updated.title = ownedVariant.title;
        updated.text = ownedVariant.text;
        if (ownedVariant.icon !== undefined) updated.icon = ownedVariant.icon;
        if (ownedVariant.timerSec !== undefined) {
          if (updated.timerSec !== ownedVariant.timerSec) {
            timerChangedStepIds.push(step.id);
          }
          updated.timerSec = ownedVariant.timerSec;
        }
      }
    }

    if (yeastChanged && yeast === 'dry' && tipStepIds.has(step.id)) {
      updated.text = `${updated.text}\n\n${dryTip}`;
    }

    nextSteps.push(updated);
  }

  // 4. Prepend tailored Mise en Place step (using substituted equipment!) without renumbering existing IDs
  if (workflow === 'mise-en-place') {
    const prepStep = buildMiseEnPlaceStep(nextEquipment, nextIngredients);
    nextSteps = [prepStep, ...nextSteps];
  }

  const equipmentChanged = substitutedEquipment.length > 0 || stepEquipmentModified;
  const nextPrepMode =
    prepMethodChanged && PREP_METHOD_META[effectivePrepMethod]
      ? PREP_METHOD_META[effectivePrepMethod].badge
      : original.prepMode;

  const isAdapted =
    yeastChanged || scheduleChanged || workflowChanged || prepMethodChanged || equipmentChanged;

  if (!isAdapted) {
    return {
      recipe: original,
      isAdapted: false,
      yeastChanged: false,
      scheduleChanged: false,
      workflowChanged: false,
      prepMethodChanged: false,
      equipmentChanged: false,
      yeastAdjustedBySchedule: false,
      effectivePrepMethod,
      availablePrepMethods,
      substitutedEquipment: [],
      activePreset: preset,
      summaryParts: [],
      summaryLabel: '',
      omittedStepIds: [],
      timerChangedStepIds: [],
    };
  }

  const summaryParts: string[] = [];
  if (prepMethodChanged) {
    summaryParts.push(PREP_METHOD_META[effectivePrepMethod].badge);
  }
  if (canSwitchYeast && (yeastChanged || scheduleChanged)) {
    summaryParts.push(yeast === 'dry' ? 'Trockenhefe' : 'Frischhefe');
  }
  if (preset && (yeastChanged || scheduleChanged)) {
    summaryParts.push(preset.shortLabel);
  }
  if (workflow === 'mise-en-place') {
    summaryParts.push('Mise en Place');
  }
  if (substitutedEquipment.length > 0 && summaryParts.length === 0) {
    summaryParts.push('An Ausstattung angepasst');
  }

  const nextRecipe: Recipe = {
    ...original,
    prepMode: nextPrepMode,
    equipment: nextEquipment,
    ingredients: nextIngredients,
    steps: nextSteps,
  };

  return {
    recipe: nextRecipe,
    isAdapted: true,
    yeastChanged,
    scheduleChanged,
    workflowChanged,
    prepMethodChanged,
    equipmentChanged,
    yeastAdjustedBySchedule,
    effectivePrepMethod,
    availablePrepMethods,
    substitutedEquipment,
    activePreset: preset,
    summaryParts,
    summaryLabel: summaryParts.join(' · ') || 'Angepasst',
    omittedStepIds,
    timerChangedStepIds,
  };
}
