import { useState, useEffect, useMemo } from 'react';
import {
  X,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  ChevronDown,
  ChevronUp,
  AlertCircle,
} from 'lucide-react';
import {
  CookingMethod,
  Ingredient,
  Recipe,
  RecipeCourse,
  RecipeNutritionOverride,
  RecipeSourceType,
  RecipeStep,
  RecipeVisibility,
  StepEquipmentVariant,
  StepTimeType,
} from '../types/recipe';
import { calculateRecipeNutrition, formatKcal, formatMacroGrams } from '../utils/nutrition';
import { STEP_ICON_OPTIONS, getStepIcon } from '../utils/icons';
import {
  formatDurationRange,
  formatScaledAmount,
  slugifyTitle,
  splitSeconds,
} from '../utils/formatters';
import {
  ALL_COOKING_METHODS,
  ALL_COURSES,
  COOKING_METHOD_META,
  COURSE_META,
  SOURCE_TYPE_META,
  SOURCE_TYPE_ORDER,
  aggregateIngredients,
  formatCompactDurationRange,
  getRecipeTimeBreakdown,
  hasStepIngredients,
  inferStepTimeType,
} from '../utils/recipeHelpers';

interface RecipeEditorModalProps {
  open: boolean;
  initialRecipe: Recipe | null; // null = create new
  existingIds: string[];
  mode?: 'creator' | 'personal';
  canPublishPublic?: boolean;
  canShareAnonymously?: boolean;
  onClose: () => void;
  onSave: (recipe: Recipe, options?: { shareAnonymously?: boolean }) => void;
}

interface DraftIngredient {
  name: string;
  amount: string;
  unit: string;
  note: string;
  optional: boolean;
}

interface DraftStep {
  id: number;
  icon: string;
  title: string;
  text: string;
  hours: string;
  minutes: string;
  seconds: string;
  isRange: boolean;
  maxHours: string;
  maxMinutes: string;
  maxSeconds: string;
  timerEnabled: boolean;
  timeType: StepTimeType | '';
  repeat: string;
  timerPerRepeat: boolean;
  ingredients: DraftIngredient[];
  equipmentInput: string;
  equipment: string[];
  imageUrl: string;
  imageIsAiGenerated?: boolean;
  parallelGroup?: string;
  parallelWith?: number;
  withEquipment?: StepEquipmentVariant[];
  withoutEquipment?: StepEquipmentVariant[];
}

function toDraftIngredient(ing: Ingredient): DraftIngredient {
  return {
    name: ing.name,
    amount: ing.amount === 0 ? '' : String(ing.amount),
    unit: ing.unit,
    note: ing.note || '',
    optional: Boolean(ing.optional),
  };
}

function toDraftStep(step: RecipeStep): DraftStep {
  const { hours, minutes, seconds } = splitSeconds(step.timerSec);
  const hasRange = Boolean(
    step.timerSec && step.timerMaxSec && step.timerMaxSec > step.timerSec,
  );
  const maxSplit = splitSeconds(hasRange ? step.timerMaxSec ?? null : null);
  return {
    id: step.id,
    icon: step.icon || 'Utensils',
    title: step.title,
    text: step.text,
    hours: hours > 0 ? String(hours) : '',
    minutes: minutes > 0 ? String(minutes) : '',
    seconds: seconds > 0 ? String(seconds) : '',
    isRange: hasRange,
    maxHours: maxSplit.hours > 0 ? String(maxSplit.hours) : '',
    maxMinutes: maxSplit.minutes > 0 ? String(maxSplit.minutes) : '',
    maxSeconds: maxSplit.seconds > 0 ? String(maxSplit.seconds) : '',
    timerEnabled: step.timerEnabled !== false,
    timeType: inferStepTimeType(step),
    repeat: step.repeat && step.repeat > 1 ? String(step.repeat) : '',
    timerPerRepeat: Boolean(step.timerPerRepeat),
    ingredients: (step.ingredients ?? []).map(toDraftIngredient),
    equipmentInput: '',
    equipment: step.equipment ? [...step.equipment] : [],
    imageUrl: step.imageUrl || '',
    imageIsAiGenerated: step.imageIsAiGenerated,
    parallelGroup: step.parallelGroup,
    parallelWith: step.parallelWith,
    withEquipment: step.withEquipment,
    withoutEquipment: step.withoutEquipment,
  };
}

function parseDraftIngredients(list: DraftIngredient[]): {
  items: Ingredient[];
  error?: string;
} {
  const items: Ingredient[] = [];
  for (const ing of list) {
    if (!ing.name.trim()) continue;
    const amtRaw = ing.amount.trim().replace(',', '.');
    const amt = amtRaw === '' ? 0 : Number(amtRaw);
    if (!Number.isFinite(amt) || amt < 0) {
      return {
        items: [],
        error: `Zutat „${ing.name.trim()}“: Bitte eine gültige Menge (Zahl ≥ 0) eingeben.`,
      };
    }
    const obj: Ingredient = {
      name: ing.name.trim(),
      amount: amt,
      unit: ing.unit.trim() || (amt === 0 ? 'n.B.' : ''),
    };
    if (ing.note.trim()) obj.note = ing.note.trim();
    if (ing.optional) obj.optional = true;
    items.push(obj);
  }
  return { items };
}

function commitEquipmentDraft(step: DraftStep): string[] {
  const pending = step.equipmentInput
    .split(',')
    .map((e) => e.trim())
    .filter(Boolean);
  if (pending.length === 0) return step.equipment;
  const seen = new Set(step.equipment.map((e) => e.toLowerCase()));
  const next = [...step.equipment];
  for (const item of pending) {
    if (!seen.has(item.toLowerCase())) {
      seen.add(item.toLowerCase());
      next.push(item);
    }
  }
  return next;
}

export function RecipeEditorModal({
  open,
  initialRecipe,
  existingIds,
  mode = 'creator',
  canPublishPublic = false,
  canShareAnonymously = false,
  onClose,
  onSave,
}: RecipeEditorModalProps) {
  const isPersonal = mode === 'personal';
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [baseServings, setBaseServings] = useState('4');
  const [servingsLabel, setServingsLabel] = useState('Portionen');
  const [prepMode, setPrepMode] = useState('Von Hand');
  const [sourceType, setSourceType] = useState<RecipeSourceType>(
    canPublishPublic ? 'official' : 'community',
  );
  const [course, setCourse] = useState<RecipeCourse | ''>('main');
  const [cookingMethods, setCookingMethods] = useState<CookingMethod[]>(['cooking']);
  const [visibility, setVisibility] = useState<RecipeVisibility>(
    canPublishPublic ? 'public' : 'private',
  );
  const [keywordsText, setKeywordsText] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [imageIsAiGenerated, setImageIsAiGenerated] = useState(false);
  const [steps, setSteps] = useState<DraftStep[]>([]);
  const [migratedLegacyNotice, setMigratedLegacyNotice] = useState(false);
  const [openIconPickerIdx, setOpenIconPickerIdx] = useState<number | null>(null);
  const [shareAnonymously, setShareAnonymously] = useState(true);
  const [manualNutritionEnabled, setManualNutritionEnabled] = useState(false);
  const [nutDraft, setNutDraft] = useState({
    kcal: '',
    protein: '',
    carbs: '',
    sugar: '',
    fat: '',
    saturatedFat: '',
    fiber: '',
    salt: '',
    note: '',
  });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setOpenIconPickerIdx(null);
    setMigratedLegacyNotice(false);
    setShareAnonymously(true);

    if (initialRecipe) {
      setTitle(initialRecipe.title);
      setSubtitle(initialRecipe.subtitle);
      setBaseServings(String(initialRecipe.baseServings));
      setServingsLabel(initialRecipe.servingsLabel);
      setPrepMode(initialRecipe.prepMode);
      setSourceType(
        initialRecipe.sourceType ?? (canPublishPublic ? 'official' : 'community'),
      );
      setCourse(initialRecipe.course ?? '');
      setCookingMethods(
        initialRecipe.cookingMethods && initialRecipe.cookingMethods.length > 0
          ? [...initialRecipe.cookingMethods]
          : [],
      );
      setVisibility(initialRecipe.visibility ?? (canPublishPublic ? 'public' : 'private'));
      setKeywordsText((initialRecipe.keywords ?? []).join(', '));
      setImageUrl(initialRecipe.imageUrl || '');
      setImageIsAiGenerated(Boolean(initialRecipe.imageIsAiGenerated));
      if (initialRecipe.nutrition) {
        const n = initialRecipe.nutrition;
        const fmt = (v: number) => String(v).replace('.', ',');
        setManualNutritionEnabled(true);
        setNutDraft({
          kcal: fmt(n.kcal),
          protein: fmt(n.protein),
          carbs: fmt(n.carbs),
          sugar: fmt(n.sugar),
          fat: fmt(n.fat),
          saturatedFat: fmt(n.saturatedFat),
          fiber: fmt(n.fiber),
          salt: fmt(n.salt),
          note: n.note || '',
        });
      } else {
        setManualNutritionEnabled(false);
        setNutDraft({
          kcal: '',
          protein: '',
          carbs: '',
          sugar: '',
          fat: '',
          saturatedFat: '',
          fiber: '',
          salt: '',
          note: '',
        });
      }

      const draftSteps = initialRecipe.steps.map(toDraftStep);
      const alreadyStepBased = hasStepIngredients(initialRecipe);
      const hasAnyStepEq = initialRecipe.steps.some(
        (s) => Array.isArray(s.equipment) && s.equipment.length > 0,
      );

      if (draftSteps.length > 0 && (!alreadyStepBased || !hasAnyStepEq)) {
        let didMigrate = false;
        if (!alreadyStepBased && initialRecipe.ingredients.length > 0) {
          draftSteps[0].ingredients = initialRecipe.ingredients.map(toDraftIngredient);
          didMigrate = true;
        }
        if (!hasAnyStepEq && (initialRecipe.equipment ?? []).length > 0) {
          draftSteps[0].equipment = [...(initialRecipe.equipment ?? [])];
          didMigrate = true;
        }
        setMigratedLegacyNotice(didMigrate);
      }
      setSteps(draftSteps);
    } else {
      setTitle('');
      setSubtitle('');
      setBaseServings('4');
      setServingsLabel('Portionen');
      setPrepMode('Von Hand');
      setSourceType(canPublishPublic ? 'official' : 'community');
      setCourse('main');
      setCookingMethods(['cooking']);
      setVisibility(canPublishPublic ? 'public' : 'private');
      setKeywordsText('');
      setImageUrl('');
      setImageIsAiGenerated(false);
      setManualNutritionEnabled(false);
      setNutDraft({
        kcal: '',
        protein: '',
        carbs: '',
        sugar: '',
        fat: '',
        saturatedFat: '',
        fiber: '',
        salt: '',
        note: '',
      });
      setSteps([
        {
          id: 1,
          icon: 'Utensils',
          title: '',
          text: '',
          hours: '',
          minutes: '',
          seconds: '',
          isRange: false,
          maxHours: '',
          maxMinutes: '',
          maxSeconds: '',
          timerEnabled: true,
          timeType: '',
          repeat: '',
          timerPerRepeat: false,
          ingredients: [{ name: '', amount: '', unit: 'g', note: '', optional: false }],
          equipmentInput: '',
          equipment: [],
          imageUrl: '',
        },
      ]);
    }
  }, [open, initialRecipe, canPublishPublic]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const liveSummary = useMemo(() => {
    const allIngs: Ingredient[] = [];
    const seenEq = new Set<string>();
    const allEq: string[] = [];
    const previewSteps: RecipeStep[] = [];

    steps.forEach((st, idx) => {
      const parsedIng = parseDraftIngredients(st.ingredients).items;
      allIngs.push(...parsedIng);

      for (const eq of commitEquipmentDraft(st)) {
        const lower = eq.toLowerCase();
        if (!seenEq.has(lower)) {
          seenEq.add(lower);
          allEq.push(eq);
        }
      }

      const h = Math.max(0, Number(st.hours) || 0);
      const m = Math.max(0, Number(st.minutes) || 0);
      const s = Math.max(0, Number(st.seconds) || 0);
      const totalSec = Math.round(h * 3600 + m * 60 + s);
      const maxH = Math.max(0, Number(st.maxHours) || 0);
      const maxM = Math.max(0, Number(st.maxMinutes) || 0);
      const maxS = Math.max(0, Number(st.maxSeconds) || 0);
      const maxTotalSec = st.isRange ? Math.round(maxH * 3600 + maxM * 60 + maxS) : 0;
      const rep = Math.round(Number(st.repeat) || 0);
      previewSteps.push({
        id: st.id || idx + 1,
        icon: st.icon || 'Utensils',
        title: st.title,
        text: st.text,
        timerSec: totalSec > 0 ? totalSec : null,
        timerMaxSec: totalSec > 0 && maxTotalSec > totalSec ? maxTotalSec : null,
        timerEnabled: st.timerEnabled,
        timeType: st.timeType || 'active',
        repeat: rep > 1 ? rep : undefined,
        timerPerRepeat: st.timerPerRepeat || undefined,
        parallelGroup: st.parallelGroup,
      });
    });

    const ingredients = aggregateIngredients(allIngs);
    const dummyRecipe: Recipe = {
      id: 'preview',
      title: '',
      subtitle: '',
      baseServings: Number(baseServings.replace(',', '.')) || 1,
      servingsLabel: servingsLabel || 'Portionen',
      prepMode: prepMode || 'Von Hand',
      cookingMethods,
      ingredients,
      steps: previewSteps,
    };
    const times = getRecipeTimeBreakdown(dummyRecipe);

    return { ingredients, equipment: allEq, times };
  }, [steps, baseServings, servingsLabel, prepMode, cookingMethods]);

  if (!open) return null;

  const toggleCookingMethod = (method: CookingMethod) => {
    setCookingMethods((prev) =>
      prev.includes(method) ? prev.filter((m) => m !== method) : [...prev, method],
    );
  };

  const updateStep = (idx: number, patch: Partial<DraftStep>) => {
    setSteps((prev) => prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)));
  };

  const addStep = () => {
    const maxId = steps.reduce((m, s) => Math.max(m, s.id), 0);
    setSteps((prev) => [
      ...prev,
      {
        id: maxId + 1,
        icon: 'Utensils',
        title: '',
        text: '',
        hours: '',
        minutes: '',
        seconds: '',
        isRange: false,
        maxHours: '',
        maxMinutes: '',
        maxSeconds: '',
        timerEnabled: true,
        timeType: '',
        repeat: '',
        timerPerRepeat: false,
        ingredients: [],
        equipmentInput: '',
        equipment: [],
        imageUrl: '',
      },
    ]);
  };

  const removeStep = (idx: number) => {
    setSteps((prev) => prev.filter((_, i) => i !== idx));
    if (openIconPickerIdx === idx) setOpenIconPickerIdx(null);
  };

  const moveStep = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= steps.length) return;
    setSteps((prev) => {
      const next = [...prev];
      const temp = next[idx];
      next[idx] = next[target];
      next[target] = temp;
      return next;
    });
    setOpenIconPickerIdx(null);
  };

  const addStepIngredient = (stepIdx: number) => {
    setSteps((prev) =>
      prev.map((st, i) =>
        i === stepIdx
          ? {
              ...st,
              ingredients: [
                ...st.ingredients,
                { name: '', amount: '', unit: 'g', note: '', optional: false },
              ],
            }
          : st,
      ),
    );
  };

  const updateStepIngredient = (
    stepIdx: number,
    ingIdx: number,
    patch: Partial<DraftIngredient>,
  ) => {
    setSteps((prev) =>
      prev.map((st, i) =>
        i === stepIdx
          ? {
              ...st,
              ingredients: st.ingredients.map((ing, j) =>
                j === ingIdx ? { ...ing, ...patch } : ing,
              ),
            }
          : st,
      ),
    );
  };

  const removeStepIngredient = (stepIdx: number, ingIdx: number) => {
    setSteps((prev) =>
      prev.map((st, i) =>
        i === stepIdx
          ? { ...st, ingredients: st.ingredients.filter((_, j) => j !== ingIdx) }
          : st,
      ),
    );
  };

  const addEquipmentToStep = (stepIdx: number) => {
    setSteps((prev) =>
      prev.map((st, i) =>
        i === stepIdx
          ? { ...st, equipment: commitEquipmentDraft(st), equipmentInput: '' }
          : st,
      ),
    );
  };

  const removeEquipmentFromStep = (stepIdx: number, eqName: string) => {
    setSteps((prev) =>
      prev.map((st, i) =>
        i === stepIdx
          ? { ...st, equipment: st.equipment.filter((e) => e !== eqName) }
          : st,
      ),
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Bitte gib einen Rezepttitel ein.');
      return;
    }

    const parsedServings = Number(baseServings.replace(',', '.'));
    if (!Number.isFinite(parsedServings) || parsedServings <= 0) {
      setError('Die Basis-Portionszahl muss größer als 0 sein.');
      return;
    }

    const cleanSteps: RecipeStep[] = [];
    const allStepIngredients: Ingredient[] = [];
    const seenEq = new Set<string>();
    const derivedEquipment: string[] = [];
    const seenIds = new Set<number>();
    let nextFallbackId = 1;

    for (let i = 0; i < steps.length; i++) {
      const st = steps[i];
      const hasContent =
        st.title.trim() ||
        st.text.trim() ||
        st.ingredients.some((ing) => ing.name.trim()) ||
        st.equipment.length > 0 ||
        st.equipmentInput.trim();
      if (!hasContent) continue;

      if (!st.title.trim()) {
        setError(`Schritt #${i + 1}: Bitte einen Titel angeben.`);
        return;
      }
      if (!st.text.trim()) {
        setError(`Schritt „${st.title}“: Bitte eine Beschreibung angeben.`);
        return;
      }

      const parsedStepIngs = parseDraftIngredients(st.ingredients);
      if (parsedStepIngs.error) {
        setError(`Schritt „${st.title}“ – ${parsedStepIngs.error}`);
        return;
      }

      const stepEq = commitEquipmentDraft(st);
      for (const eq of stepEq) {
        const lower = eq.toLowerCase();
        if (!seenEq.has(lower)) {
          seenEq.add(lower);
          derivedEquipment.push(eq);
        }
      }

      allStepIngredients.push(...parsedStepIngs.items);

      if (!st.timeType) {
        setError(
          `Schritt „${st.title.trim()}“: Bitte wähle Arbeitszeit, Koch-/Backzeit oder Ruhezeit aus.`,
        );
        return;
      }

      const h = Math.max(0, Number(st.hours) || 0);
      const m = Math.max(0, Number(st.minutes) || 0);
      const s = Math.max(0, Number(st.seconds) || 0);
      const totalSec = Math.round(h * 3600 + m * 60 + s);

      let timerMaxSec: number | null = null;
      if (st.isRange) {
        const maxH = Math.max(0, Number(st.maxHours) || 0);
        const maxM = Math.max(0, Number(st.maxMinutes) || 0);
        const maxS = Math.max(0, Number(st.maxSeconds) || 0);
        const maxTotalSec = Math.round(maxH * 3600 + maxM * 60 + maxS);
        if (totalSec <= 0) {
          setError(
            `Schritt „${st.title.trim()}“: Bitte gib eine Mindestzeit ein, wenn du eine Zeitspanne angibst.`,
          );
          return;
        }
        if (maxTotalSec > 0 && maxTotalSec <= totalSec) {
          setError(
            `Schritt „${st.title.trim()}“: Die Maximalzeit („Bis“) muss größer als die Mindestzeit sein.`,
          );
          return;
        }
        if (maxTotalSec > totalSec) {
          timerMaxSec = maxTotalSec;
        }
      }

      let stepId = st.id;
      while (seenIds.has(stepId)) {
        stepId = nextFallbackId++;
      }
      seenIds.add(stepId);

      const obj: RecipeStep = {
        id: stepId,
        icon: st.icon || 'Utensils',
        title: st.title.trim(),
        text: st.text.trim(),
        timerSec: totalSec > 0 ? totalSec : null,
        timeType: st.timeType,
      };
      if (totalSec > 0) {
        if (timerMaxSec) obj.timerMaxSec = timerMaxSec;
        if (!st.timerEnabled) obj.timerEnabled = false;
      }

      const rep = Math.round(Number(st.repeat) || 0);
      if (rep > 1) {
        obj.repeat = rep;
        if (st.timerPerRepeat) obj.timerPerRepeat = true;
      }
      if (parsedStepIngs.items.length > 0) {
        obj.ingredients = parsedStepIngs.items;
      }
      if (stepEq.length > 0) {
        obj.equipment = stepEq;
      }
      if (st.imageUrl.trim()) obj.imageUrl = st.imageUrl.trim();
      if (typeof st.imageIsAiGenerated === 'boolean') {
        obj.imageIsAiGenerated = st.imageIsAiGenerated;
      }
      if (st.parallelGroup) obj.parallelGroup = st.parallelGroup;
      if (typeof st.parallelWith === 'number') obj.parallelWith = st.parallelWith;
      if (st.withEquipment && st.withEquipment.length > 0) {
        obj.withEquipment = st.withEquipment;
      }
      if (st.withoutEquipment && st.withoutEquipment.length > 0) {
        obj.withoutEquipment = st.withoutEquipment;
      }
      cleanSteps.push(obj);
    }

    if (cleanSteps.length === 0) {
      setError('Bitte füge mindestens einen Arbeitsschritt hinzu.');
      return;
    }

    const derivedIngredients = aggregateIngredients(allStepIngredients);
    if (derivedIngredients.length === 0) {
      setError('Bitte gib in mindestens einem Arbeitsschritt eine Zutat an.');
      return;
    }

    let id = initialRecipe?.id;
    if (!id) {
      const baseSlug = slugifyTitle(cleanTitle);
      id = baseSlug;
      let counter = 2;
      while (existingIds.includes(id)) {
        id = `${baseSlug}-${counter++}`;
      }
    }

    const cleanKeywords = Array.from(
      new Set(
        keywordsText
          .split(',')
          .map((k) => k.trim())
          .filter(Boolean),
      ),
    );

    const saved: Recipe = {
      id,
      title: cleanTitle,
      subtitle: subtitle.trim(),
      baseServings: parsedServings,
      servingsLabel: servingsLabel.trim() || 'Portionen',
      prepMode: prepMode.trim() || 'Von Hand',
      ingredients: derivedIngredients,
      steps: cleanSteps,
    };

    if (course) {
      saved.course = course;
    }
    if (cookingMethods.length > 0) {
      saved.cookingMethods = cookingMethods;
    }
    if (cleanKeywords.length > 0) {
      saved.keywords = cleanKeywords;
    }
    if (derivedEquipment.length > 0) {
      saved.equipment = derivedEquipment;
    }
    if (imageUrl.trim()) {
      saved.imageUrl = imageUrl.trim();
    }
    if (imageIsAiGenerated) {
      saved.imageIsAiGenerated = true;
    } else if (initialRecipe?.imageIsAiGenerated === true) {
      saved.imageIsAiGenerated = false;
    }
    if (initialRecipe?.adaptiveConfig) {
      saved.adaptiveConfig = initialRecipe.adaptiveConfig;
    }
    if (!isPersonal) {
      saved.visibility = visibility;
      saved.sourceType = canPublishPublic
        ? sourceType
        : initialRecipe?.sourceType ?? 'community';
      if (initialRecipe?.ownerId) saved.ownerId = initialRecipe.ownerId;
      if (initialRecipe?.authorDisplayName) saved.authorDisplayName = initialRecipe.authorDisplayName;
      if (initialRecipe?.basedOnRecipeId) saved.basedOnRecipeId = initialRecipe.basedOnRecipeId;
      if (initialRecipe?.restaurantName) saved.restaurantName = initialRecipe.restaurantName;
      if (initialRecipe?.restaurantLocation) saved.restaurantLocation = initialRecipe.restaurantLocation;
      if (initialRecipe?.restaurantWebsite) saved.restaurantWebsite = initialRecipe.restaurantWebsite;
      if (initialRecipe?.youtubeUrl) saved.youtubeUrl = initialRecipe.youtubeUrl;
    } else if (initialRecipe?.sourceType) {
      saved.sourceType = initialRecipe.sourceType;
    }

    if (manualNutritionEnabled) {
      const parseNum = (raw: string, fallback = 0): number | null => {
        const cleaned = raw.trim().replace(',', '.');
        if (!cleaned) return fallback;
        const n = Number(cleaned);
        if (!Number.isFinite(n) || n < 0) return null;
        return Math.round(n * 10) / 10;
      };
      const kcal = parseNum(nutDraft.kcal);
      const protein = parseNum(nutDraft.protein);
      const carbs = parseNum(nutDraft.carbs);
      const sugar = parseNum(nutDraft.sugar);
      const fat = parseNum(nutDraft.fat);
      const saturatedFat = parseNum(nutDraft.saturatedFat);
      const fiber = parseNum(nutDraft.fiber);
      const salt = parseNum(nutDraft.salt);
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
        setError('Bitte gib bei den Nährwerten nur gültige Zahlen (≥ 0) ein.');
        return;
      }
      const note = nutDraft.note.trim().slice(0, 200);
      const override: RecipeNutritionOverride = {
        basis: 'per-serving',
        kcal,
        protein,
        carbs,
        sugar,
        fat,
        saturatedFat,
        fiber,
        salt,
        ...(note ? { note } : {}),
      };
      saved.nutrition = override;
    }

    onSave(saved, isPersonal ? { shareAnonymously: canShareAnonymously && shareAnonymously } : undefined);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={
        isPersonal ? 'Eigene Anpassung' : initialRecipe ? 'Rezept bearbeiten' : 'Neues Rezept'
      }
    >
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-3xl max-h-[94vh] bg-[#FAF8F5] rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 bg-white border-b border-[#E2DDD3] flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-2xl font-semibold text-[#1F1B16]">
              {isPersonal ? 'Eigene Anpassung' : initialRecipe ? 'Rezept bearbeiten' : 'Neues Rezept'}
            </h2>
            {isPersonal && initialRecipe ? (
              <p className="text-xs text-[#5C554C] truncate mt-0.5">{initialRecipe.title}</p>
            ) : (
              <p className="text-xs text-[#5C554C] mt-0.5">
                Zutatenliste, Ausstattung und Zeiten werden automatisch aus den Arbeitsschritten berechnet.
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[#F1EDE6] hover:bg-[#E2DDD3] flex items-center justify-center text-[#1F1B16] cursor-pointer shrink-0"
            aria-label="Schließen"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-6 space-y-8">
          {isPersonal && (
            <div className="p-4 rounded-2xl bg-[#EBF2ED] border border-[#C6DCCD] text-[#21442D] text-sm leading-relaxed">
              Deine Änderungen werden lokal auf diesem Gerät gespeichert. Das ursprüngliche Rezept
              bleibt unverändert und kann jederzeit wiederhergestellt werden.
            </div>
          )}

          {migratedLegacyNotice && (
            <div className="p-4 rounded-2xl bg-[#F3EFE8] border border-[#E2DDD3] text-[#4A433B] text-sm leading-relaxed">
              Bisherige Zutaten und Ausstattung wurden vorerst in <strong>Schritt 1</strong> übernommen.
              Du kannst sie beim Bearbeiten einfach auf die passenden Arbeitsschritte verteilen.
            </div>
          )}

          {error && (
            <div className="p-4 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-sm font-medium flex items-start gap-2.5">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Basisdaten & Kategorien */}
          <section className="space-y-4">
            <h3 className="font-display text-lg font-semibold text-[#1F1B16]">Grunddaten</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block sm:col-span-2">
                <span className="text-sm font-medium text-[#1F1B16] block mb-1.5">Titel *</span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="z. B. Bauernbrot aus dem Topf"
                  className="w-full min-h-[48px] px-4 rounded-xl bg-white border border-[#D4CEC3] text-[#1F1B16] text-base"
                />
              </label>

              <label className="block sm:col-span-2">
                <span className="text-sm font-medium text-[#1F1B16] block mb-1.5">Kurzbeschreibung</span>
                <input
                  type="text"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder="z. B. Saftige Krume, kräftige Kruste"
                  className="w-full min-h-[48px] px-4 rounded-xl bg-white border border-[#D4CEC3] text-[#1F1B16] text-base"
                />
              </label>

              <label className="block">
                <span className="text-sm font-medium text-[#1F1B16] block mb-1.5">Kategorie</span>
                <select
                  value={course}
                  onChange={(e) => setCourse(e.target.value as RecipeCourse | '')}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-white border border-[#D4CEC3] text-[#1F1B16] text-base"
                >
                  <option value="">Ohne Zuordnung</option>
                  {ALL_COURSES.map((c) => (
                    <option key={c} value={c}>
                      {COURSE_META[c].label}
                    </option>
                  ))}
                </select>
              </label>

              {!isPersonal && (
                <label className="block">
                  <span className="text-sm font-medium text-[#1F1B16] block mb-1.5">Herkunft</span>
                  {canPublishPublic ? (
                    <select
                      value={sourceType}
                      onChange={(e) => setSourceType(e.target.value as RecipeSourceType)}
                      className="w-full min-h-[48px] px-4 rounded-xl bg-white border border-[#D4CEC3] text-[#1F1B16] text-base"
                    >
                      {SOURCE_TYPE_ORDER.map((st) => (
                        <option key={st} value={st}>
                          {SOURCE_TYPE_META[st].label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="w-full min-h-[48px] px-4 rounded-xl bg-[#F3EFE8] border border-[#E2DDD3] text-[#4A433B] text-base flex items-center">
                      {SOURCE_TYPE_META.community.label}
                    </div>
                  )}
                </label>
              )}

              <div className="sm:col-span-2">
                <span className="text-sm font-medium text-[#1F1B16] block mb-1.5">
                  Art (Mehrfachauswahl möglich)
                </span>
                <div className="flex flex-wrap gap-2">
                  {ALL_COOKING_METHODS.map((m) => {
                    const active = cookingMethods.includes(m);
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => toggleCookingMethod(m)}
                        aria-pressed={active}
                        className={`min-h-[42px] px-4 rounded-xl text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-[#2D5A3D] text-white'
                            : 'bg-white border border-[#D4CEC3] text-[#1F1B16] hover:bg-[#F1EDE6]'
                        }`}
                      >
                        {COOKING_METHOD_META[m].label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="block">
                <span className="text-sm font-medium text-[#1F1B16] block mb-1.5">Basis-Menge *</span>
                <input
                  type="number"
                  min="1"
                  step="any"
                  value={baseServings}
                  onChange={(e) => setBaseServings(e.target.value)}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-white border border-[#D4CEC3] text-[#1F1B16] text-base tabular-nums"
                />
              </label>

              <label className="block">
                <span className="text-sm font-medium text-[#1F1B16] block mb-1.5">Einheit (Label)</span>
                <input
                  type="text"
                  value={servingsLabel}
                  onChange={(e) => setServingsLabel(e.target.value)}
                  placeholder="Stück, Portionen, Teiglinge..."
                  className="w-full min-h-[48px] px-4 rounded-xl bg-white border border-[#D4CEC3] text-[#1F1B16] text-base"
                />
              </label>

              <label className="block">
                <span className="text-sm font-medium text-[#1F1B16] block mb-1.5">Arbeitsweise</span>
                <input
                  type="text"
                  value={prepMode}
                  onChange={(e) => setPrepMode(e.target.value)}
                  placeholder="Von Hand, Küchenmaschine, Ofen..."
                  className="w-full min-h-[48px] px-4 rounded-xl bg-white border border-[#D4CEC3] text-[#1F1B16] text-base"
                />
              </label>

              <label className="block">
                <span className="text-sm font-medium text-[#1F1B16] block mb-1.5">
                  Titelbild-URL (optional)
                </span>
                <input
                  type="text"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full min-h-[48px] px-4 rounded-xl bg-white border border-[#D4CEC3] text-[#1F1B16] text-base"
                />
                <span className="mt-2 flex items-center gap-2 text-xs text-[#5C554C] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={imageIsAiGenerated}
                    onChange={(e) => setImageIsAiGenerated(e.target.checked)}
                    className="w-4 h-4 accent-[#2D5A3D] rounded cursor-pointer"
                  />
                  Dieses Bild wurde mit KI erstellt
                </span>
              </label>

              <label className="block sm:col-span-2">
                <span className="text-sm font-medium text-[#1F1B16] block mb-1.5">
                  Schlagwörter für den Rezeptfinder (optional, Komma-getrennt)
                </span>
                <input
                  type="text"
                  value={keywordsText}
                  onChange={(e) => setKeywordsText(e.target.value)}
                  placeholder="z. B. Schnell, Kalte Gare, Familienessen"
                  className="w-full min-h-[48px] px-4 rounded-xl bg-white border border-[#D4CEC3] text-[#1F1B16] text-base"
                />
              </label>

              {!isPersonal && (
                <label className="block sm:col-span-2">
                  <span className="text-sm font-medium text-[#1F1B16] block mb-1.5">
                    Sichtbarkeit in der Datenbank
                  </span>
                  <select
                    value={visibility}
                    onChange={(e) => setVisibility(e.target.value as RecipeVisibility)}
                    className="w-full min-h-[48px] px-4 rounded-xl bg-white border border-[#D4CEC3] text-[#1F1B16] text-base"
                  >
                    <option value="private">Privat (nur für mich sichtbar)</option>
                    <option value="pending">Zur Freigabe einreichen</option>
                    {(canPublishPublic || initialRecipe?.visibility === 'public') && (
                      <option value="public">Öffentlich (für alle sichtbar)</option>
                    )}
                  </select>
                </label>
              )}
            </div>
          </section>

          {/* Arbeitsschritte (einzige Eingabequelle für Zutaten, Ausstattung & Zeiten) */}
          <section className="space-y-4 pt-5 border-t border-[#E2DDD3]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#1F1B16]">
                  Arbeitsschritte
                </h3>
                <p className="text-xs text-[#5C554C] mt-0.5">
                  Gib Zutaten, Ausstattung und Zeit direkt im jeweiligen Schritt an.
                </p>
              </div>
              <button
                type="button"
                onClick={addStep}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#EBF2ED] hover:bg-[#DAE8DE] text-[#2D5A3D] text-sm font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Schritt
              </button>
            </div>

            <div className="space-y-5">
              {steps.map((st, idx) => {
                const SelectedIcon = getStepIcon(st.icon);
                const pickerOpen = openIconPickerIdx === idx;
                const repeatNum = Math.round(Number(st.repeat) || 0);

                return (
                  <div
                    key={`${st.id}-${idx}`}
                    className="p-4 sm:p-5 bg-white rounded-2xl border border-[#E2DDD3] space-y-4"
                  >
                    {/* Step header */}
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#5C554C] tabular-nums">
                        Schritt {idx + 1}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveStep(idx, -1)}
                          disabled={idx === 0}
                          className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-[#F1EDE6] disabled:opacity-30 flex items-center justify-center cursor-pointer"
                          aria-label="Nach oben"
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveStep(idx, 1)}
                          disabled={idx === steps.length - 1}
                          className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-[#F1EDE6] disabled:opacity-30 flex items-center justify-center cursor-pointer"
                          aria-label="Nach unten"
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeStep(idx)}
                          className="min-w-[36px] min-h-[36px] rounded-lg text-[#5C554C] hover:text-[#991B1B] hover:bg-[#FEF2F2] flex items-center justify-center cursor-pointer"
                          aria-label="Schritt entfernen"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Icon + Title */}
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setOpenIconPickerIdx(pickerOpen ? null : idx)}
                        className="min-h-[48px] px-3 rounded-xl bg-[#EBF2ED] text-[#2D5A3D] flex items-center gap-1.5 cursor-pointer shrink-0"
                        title="Symbol wählen"
                      >
                        <SelectedIcon className="w-5 h-5" />
                        {pickerOpen ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </button>

                      <input
                        type="text"
                        value={st.title}
                        onChange={(e) => updateStep(idx, { title: e.target.value })}
                        placeholder="Schritt-Titel, z. B. Teig falten"
                        className="flex-1 min-h-[48px] px-3.5 rounded-xl border border-[#D4CEC3] text-sm font-medium"
                      />
                    </div>

                    {pickerOpen && (
                      <div className="grid grid-cols-4 sm:grid-cols-5 gap-2 p-2.5 bg-[#FAF8F5] rounded-xl border border-[#E2DDD3]">
                        {STEP_ICON_OPTIONS.map((opt) => {
                          const OptIcon = opt.component;
                          const isSelected = st.icon === opt.name;
                          return (
                            <button
                              key={opt.name}
                              type="button"
                              onClick={() => {
                                updateStep(idx, { icon: opt.name });
                                setOpenIconPickerIdx(null);
                              }}
                              className={`p-2 rounded-xl flex flex-col items-center gap-1 text-center cursor-pointer transition-colors ${
                                isSelected
                                  ? 'bg-[#2D5A3D] text-white'
                                  : 'bg-white hover:bg-[#EBF2ED] text-[#1F1B16]'
                              }`}
                            >
                              <OptIcon className="w-5 h-5" />
                              <span className="text-[10px] leading-tight line-clamp-1">
                                {opt.name}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Description */}
                    <textarea
                      value={st.text}
                      onChange={(e) => updateStep(idx, { text: e.target.value })}
                      rows={3}
                      placeholder="Anweisung für diesen Schritt..."
                      className="w-full p-3.5 rounded-xl border border-[#D4CEC3] text-sm leading-relaxed resize-y"
                    />

                    {/* Time type (required) + Duration / Range + Timer toggle + Repeats */}
                    {(() => {
                      const stepMinSec = Math.round(
                        Math.max(0, Number(st.hours) || 0) * 3600 +
                          Math.max(0, Number(st.minutes) || 0) * 60 +
                          Math.max(0, Number(st.seconds) || 0),
                      );
                      const stepMaxSec = st.isRange
                        ? Math.round(
                            Math.max(0, Number(st.maxHours) || 0) * 3600 +
                              Math.max(0, Number(st.maxMinutes) || 0) * 60 +
                              Math.max(0, Number(st.maxSeconds) || 0),
                          )
                        : 0;
                      const isLongRest = st.timeType === 'rest' && stepMinSec >= 2 * 3600;
                      const hasValidRange = stepMinSec > 0 && stepMaxSec > stepMinSec;
                      const timeTypeOptions: { value: StepTimeType; label: string }[] = [
                        { value: 'active', label: 'Arbeitszeit' },
                        { value: 'cook', label: 'Koch-/Backzeit' },
                        { value: 'rest', label: 'Ruhezeit' },
                      ];

                      return (
                        <div className="space-y-3 pt-2 border-t border-[#F1EDE6]">
                          {/* Required Time Category */}
                          <div>
                            <span className="text-xs font-semibold text-[#4A433B] block mb-1.5">
                              Zeit-Art * <span className="font-normal text-[#6B6257]">(eine Auswahl erforderlich)</span>
                            </span>
                            <div
                              className="grid grid-cols-3 gap-2"
                              role="radiogroup"
                              aria-label="Zeit-Art wählen"
                            >
                              {timeTypeOptions.map((opt) => {
                                const selected = st.timeType === opt.value;
                                return (
                                  <button
                                    key={opt.value}
                                    type="button"
                                    role="radio"
                                    aria-checked={selected}
                                    onClick={() => updateStep(idx, { timeType: opt.value })}
                                    className={`min-h-[42px] px-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                                      selected
                                        ? 'bg-[#2D5A3D] text-white border border-[#2D5A3D]'
                                        : 'bg-[#FAF8F5] text-[#1F1B16] border border-[#D4CEC3] hover:bg-[#F1EDE6]'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Duration (Min / Exact) */}
                          <div className="space-y-2">
                            <span className="text-xs text-[#5C554C] block">
                              {st.isRange ? 'Dauer von (Mindestzeit / 1. Alarm)' : 'Dauer (optional)'}
                            </span>
                            <div className="grid grid-cols-3 gap-2.5 max-w-sm">
                              <label className="block">
                                <span className="text-[11px] text-[#6B6257] block mb-1">Std.</span>
                                <input
                                  type="number"
                                  min="0"
                                  value={st.hours}
                                  onChange={(e) => updateStep(idx, { hours: e.target.value })}
                                  placeholder="0"
                                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#D4CEC3] text-sm font-mono tabular-nums"
                                />
                              </label>
                              <label className="block">
                                <span className="text-[11px] text-[#6B6257] block mb-1">Min.</span>
                                <input
                                  type="number"
                                  min="0"
                                  value={st.minutes}
                                  onChange={(e) => updateStep(idx, { minutes: e.target.value })}
                                  placeholder="0"
                                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#D4CEC3] text-sm font-mono tabular-nums"
                                />
                              </label>
                              <label className="block">
                                <span className="text-[11px] text-[#6B6257] block mb-1">Sek.</span>
                                <input
                                  type="number"
                                  min="0"
                                  max="59"
                                  value={st.seconds}
                                  onChange={(e) => updateStep(idx, { seconds: e.target.value })}
                                  placeholder="0"
                                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#D4CEC3] text-sm font-mono tabular-nums"
                                />
                              </label>
                            </div>
                          </div>

                          {/* Approximate range toggle & max inputs */}
                          {stepMinSec > 0 && (
                            <div className="space-y-2.5 rounded-xl bg-[#FAF8F5] border border-[#E2DDD3] p-3">
                              <label className="flex items-center gap-2.5 text-xs font-medium text-[#1F1B16] cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  checked={st.isRange}
                                  onChange={(e) =>
                                    updateStep(idx, { isRange: e.target.checked })
                                  }
                                  className="w-4 h-4 accent-[#2D5A3D] rounded cursor-pointer"
                                />
                                Ungefähre Zeitspanne (z. B. 30–40 Min.)
                              </label>

                              {st.isRange && (
                                <div className="space-y-2 pl-6">
                                  <span className="text-[11px] text-[#5C554C] block">
                                    Bis (Maximalzeit / 2. Alarm)
                                  </span>
                                  <div className="grid grid-cols-3 gap-2.5 max-w-sm">
                                    <label className="block">
                                      <span className="text-[11px] text-[#6B6257] block mb-1">Std.</span>
                                      <input
                                        type="number"
                                        min="0"
                                        value={st.maxHours}
                                        onChange={(e) =>
                                          updateStep(idx, { maxHours: e.target.value })
                                        }
                                        placeholder="0"
                                        className="w-full min-h-[40px] px-3 rounded-xl bg-white border border-[#D4CEC3] text-sm font-mono tabular-nums"
                                      />
                                    </label>
                                    <label className="block">
                                      <span className="text-[11px] text-[#6B6257] block mb-1">Min.</span>
                                      <input
                                        type="number"
                                        min="0"
                                        value={st.maxMinutes}
                                        onChange={(e) =>
                                          updateStep(idx, { maxMinutes: e.target.value })
                                        }
                                        placeholder="0"
                                        className="w-full min-h-[40px] px-3 rounded-xl bg-white border border-[#D4CEC3] text-sm font-mono tabular-nums"
                                      />
                                    </label>
                                    <label className="block">
                                      <span className="text-[11px] text-[#6B6257] block mb-1">Sek.</span>
                                      <input
                                        type="number"
                                        min="0"
                                        max="59"
                                        value={st.maxSeconds}
                                        onChange={(e) =>
                                          updateStep(idx, { maxSeconds: e.target.value })
                                        }
                                        placeholder="0"
                                        className="w-full min-h-[40px] px-3 rounded-xl bg-white border border-[#D4CEC3] text-sm font-mono tabular-nums"
                                      />
                                    </label>
                                  </div>
                                  {hasValidRange && (
                                    <p className="text-[11px] text-[#2D5A3D] leading-relaxed">
                                      Anzeige: <strong>{formatDurationRange(stepMinSec, stepMaxSec)}</strong> – klingelt
                                      zuerst nach {formatDurationRange(stepMinSec)}, läuft weiter bis{' '}
                                      {formatDurationRange(stepMaxSec)} und klingelt dann erneut.
                                    </p>
                                  )}
                                </div>
                              )}

                              {/* Enable / hide interactive timer */}
                              <div className="pt-2 border-t border-[#E9E4DB] space-y-1">
                                <label className="flex items-center gap-2.5 text-xs font-medium text-[#1F1B16] cursor-pointer select-none">
                                  <input
                                    type="checkbox"
                                    checked={st.timerEnabled}
                                    onChange={(e) =>
                                      updateStep(idx, { timerEnabled: e.target.checked })
                                    }
                                    className="w-4 h-4 accent-[#2D5A3D] rounded cursor-pointer"
                                  />
                                  Timer im Rezept aktivieren
                                </label>
                                {isLongRest && (
                                  <p className="text-[11px] text-[#6B6257] pl-6 leading-relaxed">
                                    Hinweis: Bei langen Ruhezeiten über mehrere Stunden kannst du den Timer
                                    ausblenden – die Dauer bleibt in der Rezeptübersicht trotzdem sichtbar.
                                  </p>
                                )}
                              </div>
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-4">
                            <label className="flex items-center gap-2 text-xs text-[#5C554C]">
                              <span>Durchgänge:</span>
                              <input
                                type="number"
                                min="0"
                                value={st.repeat}
                                onChange={(e) => updateStep(idx, { repeat: e.target.value })}
                                placeholder="optional"
                                className="w-24 min-h-[36px] px-2.5 rounded-lg border border-[#D4CEC3] text-xs font-mono tabular-nums"
                              />
                            </label>
                            {repeatNum > 1 && (
                              <label className="flex items-center gap-2 text-xs text-[#5C554C] cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={st.timerPerRepeat}
                                  onChange={(e) =>
                                    updateStep(idx, { timerPerRepeat: e.target.checked })
                                  }
                                  className="w-4 h-4 accent-[#2D5A3D] rounded"
                                />
                                Timer-Zeit gilt je Durchgang
                              </label>
                            )}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Step Ingredients */}
                    <div className="pt-3 border-t border-[#F1EDE6] space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#4A433B]">
                          Zutaten in diesem Schritt
                        </span>
                        <button
                          type="button"
                          onClick={() => addStepIngredient(idx)}
                          className="min-h-[34px] px-2.5 rounded-lg bg-[#F1EDE6] hover:bg-[#E2DDD3] text-[#1F1B16] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Zutat
                        </button>
                      </div>

                      {st.ingredients.length > 0 && (
                        <div className="space-y-2">
                          {st.ingredients.map((ing, ingIdx) => (
                            <div
                              key={ingIdx}
                              className="py-2 border-b border-[#F1EDE6] last:border-b-0 space-y-2"
                            >
                              <div className="grid grid-cols-12 gap-2">
                                <input
                                  type="text"
                                  value={ing.name}
                                  onChange={(e) =>
                                    updateStepIngredient(idx, ingIdx, { name: e.target.value })
                                  }
                                  placeholder="Zutat, z. B. Weizenmehl"
                                  className="col-span-12 sm:col-span-5 min-h-[40px] px-3 rounded-lg border border-[#D4CEC3] bg-[#FAF8F5] text-sm"
                                />
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  value={ing.amount}
                                  onChange={(e) =>
                                    updateStepIngredient(idx, ingIdx, { amount: e.target.value })
                                  }
                                  placeholder="Menge"
                                  className="col-span-5 sm:col-span-3 min-h-[40px] px-3 rounded-lg border border-[#D4CEC3] bg-[#FAF8F5] text-sm font-mono tabular-nums"
                                />
                                <input
                                  type="text"
                                  value={ing.unit}
                                  onChange={(e) =>
                                    updateStepIngredient(idx, ingIdx, { unit: e.target.value })
                                  }
                                  placeholder="g / ml / TL"
                                  className="col-span-5 sm:col-span-3 min-h-[40px] px-3 rounded-lg border border-[#D4CEC3] bg-[#FAF8F5] text-sm"
                                />
                                <button
                                  type="button"
                                  onClick={() => removeStepIngredient(idx, ingIdx)}
                                  className="col-span-2 sm:col-span-1 min-h-[40px] rounded-lg text-[#5C554C] hover:text-[#991B1B] hover:bg-[#FEF2F2] flex items-center justify-center cursor-pointer"
                                  aria-label="Zutat entfernen"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                              <div className="flex flex-wrap items-center gap-3">
                                <input
                                  type="text"
                                  value={ing.note}
                                  onChange={(e) =>
                                    updateStepIngredient(idx, ingIdx, { note: e.target.value })
                                  }
                                  placeholder="Notiz (optional, z. B. kalt)"
                                  className="flex-1 min-w-[140px] min-h-[34px] px-2.5 rounded-lg border border-[#E2DDD3] bg-[#FAF8F5] text-xs"
                                />
                                <label className="flex items-center gap-1.5 text-xs text-[#5C554C] cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={ing.optional}
                                    onChange={(e) =>
                                      updateStepIngredient(idx, ingIdx, {
                                        optional: e.target.checked,
                                      })
                                    }
                                    className="w-4 h-4 accent-[#2D5A3D] rounded"
                                  />
                                  Optional
                                </label>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Step Equipment */}
                    <div className="pt-3 border-t border-[#F1EDE6] space-y-2">
                      <span className="text-xs font-semibold text-[#4A433B] block">
                        Ausstattung in diesem Schritt
                      </span>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={st.equipmentInput}
                          onChange={(e) => updateStep(idx, { equipmentInput: e.target.value })}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ',') {
                              e.preventDefault();
                              addEquipmentToStep(idx);
                            }
                          }}
                          placeholder="z. B. Große Schüssel, Backpapier (Enter zum Hinzufügen)"
                          className="flex-1 min-h-[38px] px-3 rounded-lg border border-[#D4CEC3] bg-[#FAF8F5] text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => addEquipmentToStep(idx)}
                          className="min-h-[38px] px-3 rounded-lg bg-[#F1EDE6] hover:bg-[#E2DDD3] text-xs font-semibold text-[#1F1B16] cursor-pointer whitespace-nowrap"
                        >
                          + Gerät
                        </button>
                      </div>
                      {st.equipment.length > 0 && (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-[#4A433B] pt-1">
                          {st.equipment.map((eq) => (
                            <span
                              key={eq}
                              className="inline-flex items-center gap-1 bg-[#F3EFE8] px-2.5 py-1 rounded-lg"
                            >
                              {eq}
                              <button
                                type="button"
                                onClick={() => removeEquipmentFromStep(idx, eq)}
                                className="text-[#6B6257] hover:text-[#991B1B] cursor-pointer"
                                aria-label={`${eq} entfernen`}
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <input
                      type="url"
                      value={st.imageUrl}
                      onChange={(e) => updateStep(idx, { imageUrl: e.target.value })}
                      placeholder="Optionales Schritt-Bild (URL)"
                      className="w-full min-h-[38px] px-3 rounded-lg border border-[#E2DDD3] bg-[#FAF8F5] text-xs"
                    />
                  </div>
                );
              })}
            </div>
          </section>

          {/* Automatisch abgeleitete Übersicht (read-only) */}
          <section className="pt-5 border-t border-[#E2DDD3] space-y-4">
            <div>
              <h3 className="font-display text-lg font-semibold text-[#1F1B16]">
                Automatisch abgeleitet
              </h3>
              <p className="text-xs text-[#5C554C] mt-0.5">
                Berechnet aus deinen Arbeitsschritten – doppelte Zutaten werden automatisch summiert.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-4 py-3 border-y border-[#E2DDD3] text-sm">
              <div>
                <span className="text-xs text-[#6B6257] block">Arbeitszeit</span>
                <span className="font-semibold text-[#1F1B16] tabular-nums">
                  {formatCompactDurationRange(liveSummary.times.activeSec, liveSummary.times.activeMaxSec)}
                </span>
              </div>
              <div>
                <span className="text-xs text-[#6B6257] block">{liveSummary.times.cookLabel}</span>
                <span className="font-semibold text-[#1F1B16] tabular-nums">
                  {formatCompactDurationRange(liveSummary.times.cookSec, liveSummary.times.cookMaxSec)}
                </span>
              </div>
              <div>
                <span className="text-xs text-[#6B6257] block">Ruhezeit</span>
                <span className="font-semibold text-[#1F1B16] tabular-nums">
                  {formatCompactDurationRange(liveSummary.times.restSec, liveSummary.times.restMaxSec)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-sm">
              <div>
                <p className="text-xs font-semibold text-[#4A433B] mb-2">
                  Zutaten ({liveSummary.ingredients.length})
                </p>
                {liveSummary.ingredients.length > 0 ? (
                  <ul className="space-y-1 text-[#1F1B16]">
                    {liveSummary.ingredients.map((ing, i) => (
                      <li key={i} className="flex items-baseline justify-between gap-2">
                        <span className="truncate">
                          {ing.name}
                          {ing.optional ? ' (optional)' : ''}
                        </span>
                        <span className="font-mono text-xs text-[#5C554C] tabular-nums shrink-0">
                          {ing.amount > 0
                            ? `${formatScaledAmount(ing.amount, 1, 1)} ${ing.unit}`.trim()
                            : ing.unit || 'n.B.'}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-[#6B6257]">
                    Noch keine Zutaten in den Schritten eingetragen.
                  </p>
                )}
              </div>

              <div>
                <p className="text-xs font-semibold text-[#4A433B] mb-2">
                  Ausstattung ({liveSummary.equipment.length})
                </p>
                {liveSummary.equipment.length > 0 ? (
                  <p className="text-sm text-[#1F1B16] leading-relaxed">
                    {liveSummary.equipment.join(' · ')}
                  </p>
                ) : (
                  <p className="text-xs text-[#6B6257]">
                    Noch keine Ausstattung in den Schritten eingetragen.
                  </p>
                )}
              </div>
            </div>
            {/* Live Nutrition Preview & Optional Manual Override */}
            {(() => {
              const parsedServings = Number(baseServings.replace(',', '.'));
              const safeServ = Number.isFinite(parsedServings) && parsedServings > 0 ? parsedServings : 4;
              const est = calculateRecipeNutrition(liveSummary.ingredients, safeServ, safeServ);
              const prefillFromEstimate = () => {
                const fmt = (v: number, dec = 1) =>
                  (Math.round(v * Math.pow(10, dec)) / Math.pow(10, dec)).toString().replace('.', ',');
                setNutDraft((prev) => ({
                  ...prev,
                  kcal: fmt(est.estimatedPerServing.kcal, 0),
                  protein: fmt(est.estimatedPerServing.protein),
                  carbs: fmt(est.estimatedPerServing.carbs),
                  sugar: fmt(est.estimatedPerServing.sugar),
                  fat: fmt(est.estimatedPerServing.fat),
                  saturatedFat: fmt(est.estimatedPerServing.saturatedFat),
                  fiber: fmt(est.estimatedPerServing.fiber),
                  salt: fmt(est.estimatedPerServing.salt),
                }));
              };

              return (
                <div className="pt-4 border-t border-[#E2DDD3] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs text-[#4A433B]">
                      <span className="font-semibold text-[#1F1B16]">Nährwerte (pro Portion): </span>
                      {est.hasData ? (
                        <span className="tabular-nums">
                          ca. {formatKcal(est.estimatedPerServing.kcal)} kcal · E{' '}
                          {formatMacroGrams(est.estimatedPerServing.protein)} · KH{' '}
                          {formatMacroGrams(est.estimatedPerServing.carbs)} · F{' '}
                          {formatMacroGrams(est.estimatedPerServing.fat)}
                        </span>
                      ) : (
                        <span className="text-[#6B6257]">
                          Werden automatisch berechnet, sobald Zutaten erfasst sind.
                        </span>
                      )}
                    </div>

                    <label className="inline-flex items-center gap-2 text-xs font-medium text-[#1F1B16] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={manualNutritionEnabled}
                        onChange={(e) => {
                          const next = e.target.checked;
                          setManualNutritionEnabled(next);
                          if (next && !nutDraft.kcal && est.hasData) {
                            prefillFromEstimate();
                          }
                        }}
                        className="w-4 h-4 rounded border-[#C8C0B4] accent-[#2D5A3D] cursor-pointer"
                      />
                      Manuell überschreiben
                    </label>
                  </div>

                  {manualNutritionEnabled && (
                    <div className="p-4 rounded-2xl bg-white border border-[#E2DDD3] space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs text-[#5C554C]">
                          Optional: Eigene Werte pro Portion (z. B. laut Verpackung).
                        </p>
                        {est.hasData && (
                          <button
                            type="button"
                            onClick={prefillFromEstimate}
                            className="text-xs font-semibold text-[#2D5A3D] hover:underline cursor-pointer"
                          >
                            Schätzwerte übernehmen
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                        {(
                          [
                            ['kcal', 'Kalorien (kcal)'],
                            ['protein', 'Eiweiß (g)'],
                            ['carbs', 'Kohlenhydrate (g)'],
                            ['sugar', 'davon Zucker (g)'],
                            ['fat', 'Fett (g)'],
                            ['saturatedFat', 'ges. Fettsäuren (g)'],
                            ['fiber', 'Ballaststoffe (g)'],
                            ['salt', 'Salz (g)'],
                          ] as const
                        ).map(([key, label]) => (
                          <label key={key} className="block space-y-1">
                            <span className="text-[#4A433B] font-medium block">{label}</span>
                            <input
                              type="text"
                              inputMode="decimal"
                              value={nutDraft[key]}
                              onChange={(e) =>
                                setNutDraft((prev) => ({ ...prev, [key]: e.target.value }))
                              }
                              placeholder="0"
                              className="w-full min-h-[38px] px-2.5 rounded-xl bg-[#FAF8F5] border border-[#D4CEC3] text-sm font-mono text-[#1F1B16] tabular-nums"
                            />
                          </label>
                        ))}
                      </div>

                      <label className="block space-y-1 text-xs">
                        <span className="text-[#4A433B] font-medium block">
                          Hinweis zur Angabe (optional)
                        </span>
                        <input
                          type="text"
                          maxLength={200}
                          value={nutDraft.note}
                          onChange={(e) =>
                            setNutDraft((prev) => ({ ...prev, note: e.target.value }))
                          }
                          placeholder="z. B. ohne optionale Glasur"
                          className="w-full min-h-[38px] px-3 rounded-xl bg-[#FAF8F5] border border-[#D4CEC3] text-xs text-[#1F1B16]"
                        />
                      </label>
                    </div>
                  )}
                </div>
              );
            })()}
          </section>
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-4 pb-safe bg-white border-t border-[#E2DDD3] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shrink-0">
          {isPersonal && canShareAnonymously ? (
            <label className="flex items-start gap-2.5 text-xs text-[#4A433B] cursor-pointer select-none max-w-md">
              <input
                type="checkbox"
                checked={shareAnonymously}
                onChange={(e) => setShareAnonymously(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-[#C8C0B4] accent-[#2D5A3D] cursor-pointer shrink-0"
              />
              <span>
                <strong className="text-[#1F1B16]">Anonymisiert mit der Community teilen</strong>
                <span className="block text-[11px] text-[#5C554C]">
                  Zutaten-, Mengen-, Zeit- &amp; Ausstattungsänderungen erscheinen ohne deinen Namen.
                </span>
              </span>
            </label>
          ) : (
            <span />
          )}
          <div className="flex items-center justify-end gap-3 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] px-5 rounded-xl bg-[#F1EDE6] hover:bg-[#E2DDD3] text-[#1F1B16] font-semibold text-sm cursor-pointer"
            >
              Abbrechen
            </button>
            <button
              type="submit"
              className="min-h-[48px] px-6 rounded-xl bg-[#2D5A3D] hover:bg-[#21442D] text-white font-semibold text-sm cursor-pointer"
            >
              {isPersonal ? 'Änderungen speichern' : 'Speichern'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
