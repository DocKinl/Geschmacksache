import { EquipmentKey, PrepMethod, Recipe, UserPreferences } from '../types/recipe';

export const PREFERENCES_STORAGE_KEY = 'geschmacksache_preferences_v1';

export interface EquipmentOptionMeta {
  key: EquipmentKey;
  label: string;
  description: string;
}

export const EQUIPMENT_OPTIONS: EquipmentOptionMeta[] = [
  {
    key: 'stand-mixer',
    label: 'Küchenmaschine',
    description: 'Mit Knethaken oder Flachrührer für Brot-, Pizza- und Mürbeteig.',
  },
  {
    key: 'hand-mixer',
    label: 'Handrührgerät',
    description: 'Elektrischer Mixer mit Knethaken und Rührbesen.',
  },
  {
    key: 'baking-steel',
    label: 'Backstahl',
    description: 'Massiver Stahl für besonders kräftige Unterhitze bei Brötchen & Brot.',
  },
  {
    key: 'baking-stone',
    label: 'Backstein / Pizzastein',
    description: 'Speicherstein für knusprigen Pizza- und Brotboden.',
  },
  {
    key: 'food-processor',
    label: 'Stabmixer / Zerkleinerer',
    description: 'Für Soßen, Pesto oder schnelles Zerkleinern.',
  },
  {
    key: 'oven-steam',
    label: 'Dampf im Ofen (Schale / Funktion)',
    description: 'Beschwaden mit Dampffunktion, Schale oder Sprühflasche.',
  },
];

export const VALID_EQUIPMENT_KEYS = new Set<EquipmentKey>(
  EQUIPMENT_OPTIONS.map((opt) => opt.key),
);

export const PREP_METHOD_META: Record<PrepMethod, { title: string; subtitle: string; badge: string }> = {
  'by-hand': {
    title: 'Von Hand',
    subtitle: 'Ohne elektrische Maschine – direkt mit den Händen oder Löffel.',
    badge: 'Von Hand',
  },
  'hand-mixer': {
    title: 'Handrührgerät',
    subtitle: 'Bequem mit Knethaken oder Rührbesen.',
    badge: 'Handrührgerät',
  },
  'stand-mixer': {
    title: 'Küchenmaschine',
    subtitle: 'Automatisch mit Knethaken oder Flachrührer.',
    badge: 'Küchenmaschine',
  },
};

export const DEFAULT_PREFERENCES: UserPreferences = {
  equipment: {
    'stand-mixer': false,
    'hand-mixer': true,
    'baking-steel': false,
    'baking-stone': false,
    'food-processor': false,
    'oven-steam': true,
  },
  defaultWorkflow: 'while-cooking',
  preferDryYeast: false,
};

export function loadPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(PREFERENCES_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    const nextEquipment: Record<EquipmentKey, boolean> = {
      ...DEFAULT_PREFERENCES.equipment,
    };

    if (parsed.equipment && typeof parsed.equipment === 'object') {
      for (const opt of EQUIPMENT_OPTIONS) {
        const val = (parsed.equipment as Record<string, unknown>)[opt.key];
        if (typeof val === 'boolean') {
          nextEquipment[opt.key] = val;
        }
      }
    }

    return {
      equipment: nextEquipment,
      defaultWorkflow:
        parsed.defaultWorkflow === 'mise-en-place' || parsed.defaultWorkflow === 'while-cooking'
          ? parsed.defaultWorkflow
          : DEFAULT_PREFERENCES.defaultWorkflow,
      preferDryYeast:
        typeof parsed.preferDryYeast === 'boolean'
          ? parsed.preferDryYeast
          : DEFAULT_PREFERENCES.preferDryYeast,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(preferences: UserPreferences): void {
  try {
    localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(preferences));
  } catch {
    // Ignore storage quota errors
  }
}

export function countEnabledEquipment(preferences: UserPreferences): number {
  return EQUIPMENT_OPTIONS.reduce(
    (sum, opt) => sum + (preferences.equipment[opt.key] ? 1 : 0),
    0,
  );
}

/**
 * Returns only the preparation methods compatible with the user's owned kitchen equipment.
 * Always guarantees at least 'by-hand' when no owned appliance matches.
 */
export function getAvailablePrepMethods(
  recipe: Recipe,
  preferences: UserPreferences = DEFAULT_PREFERENCES,
): PrepMethod[] {
  const configured = recipe.adaptiveConfig?.supportedPrepMethods;
  if (!configured || configured.length === 0) return [];

  const allowed = configured.filter((method) => {
    if (method === 'by-hand') return true;
    return Boolean(preferences.equipment[method]);
  });

  if (allowed.length === 0) {
    return ['by-hand'];
  }
  return Array.from(new Set(allowed));
}
