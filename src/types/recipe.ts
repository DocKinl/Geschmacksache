export interface Ingredient {
  name: string;
  amount: number;
  unit: string;
  note?: string;
  optional?: boolean;
}

export type EquipmentKey =
  | 'stand-mixer'
  | 'hand-mixer'
  | 'baking-steel'
  | 'baking-stone'
  | 'food-processor'
  | 'oven-steam';

export type PrepMethod = 'by-hand' | 'stand-mixer' | 'hand-mixer';

export interface StepEquipmentVariant {
  requires: EquipmentKey;
  title?: string;
  text: string;
  timerSec?: number | null;
  icon?: string;
}

export interface EquipmentSubstitution {
  requires: EquipmentKey;
  originalItem: string;
  fallbackItem: string;
}

export interface RecipeStep {
  id: number;
  icon: string;
  title: string;
  text: string;
  timerSec: number | null;
  repeat?: number;
  imageUrl?: string;
  imageIsAiGenerated?: boolean;
  parallelGroup?: string;
  parallelWith?: number;
  withEquipment?: StepEquipmentVariant[];
  withoutEquipment?: StepEquipmentVariant[];
}

export type YeastType = 'fresh' | 'dry';
export type SchedulePresetKey = 'same-day' | 'next-day' | 'in-two-days';

export interface ScheduleStepOverride {
  stepId: number;
  title?: string;
  text?: string;
  timerSec?: number | null;
  icon?: string;
  omit?: boolean;
}

export interface SchedulePresetConfig {
  key: SchedulePresetKey;
  label: string;
  shortLabel: string;
  description: string;
  yeastFactor?: number;
  stepOverrides?: ScheduleStepOverride[];
}

export interface AdaptiveConfig {
  supportsYeastSwitch?: boolean;
  dryYeastRatio?: number;
  yeastTipStepIds?: number[];
  dryYeastTip?: string;
  defaultSchedule?: SchedulePresetKey;
  schedulePresets?: SchedulePresetConfig[];
  supportedPrepMethods?: PrepMethod[];
  equipmentSubstitutions?: EquipmentSubstitution[];
}

export type WorkflowMode = 'mise-en-place' | 'while-cooking';

export interface UserPreferences {
  equipment: Record<EquipmentKey, boolean>;
  defaultWorkflow: WorkflowMode;
  preferDryYeast: boolean;
}

export interface AdaptiveSelection {
  yeast: YeastType;
  schedule: SchedulePresetKey;
  workflow?: WorkflowMode;
  prepMethod?: PrepMethod;
}

export interface Recipe {
  id: string;
  title: string;
  subtitle: string;
  baseServings: number;
  servingsLabel: string;
  prepMode: string;
  keywords?: string[];
  equipment?: string[];
  ingredients: Ingredient[];
  steps: RecipeStep[];
  imageUrl?: string;
  imageIsAiGenerated?: boolean;
  adaptiveConfig?: AdaptiveConfig;
}

export interface RecipeComment {
  id: string;
  text: string;
  createdAt: string;
  updatedAt?: string;
}

export interface RecipeStats {
  views: number;
  likes: number;
  likedByMe: boolean;
  ratings: number[];
  myRating: number | null;
}

export type TimerStatus = 'running' | 'paused' | 'finished';

export interface ActiveTimer {
  key: string; // `${recipeId}::${stepId}`
  recipeId: string;
  recipeTitle: string;
  stepId: number;
  stepIndex: number; // 0-based index in recipe.steps for quick navigation
  stepTitle: string;
  durationSec: number;
  remainingMs: number;
  endTimeMs: number | null; // timestamp when timer finishes (only when status === 'running')
  status: TimerStatus;
  silenced?: boolean;
  finishedAtMs?: number;
}
