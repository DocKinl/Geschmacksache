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

export type StepTimeType = 'active' | 'cook' | 'rest';

export interface RecipeStep {
  id: number;
  icon: string;
  title: string;
  text: string;
  timerSec: number | null;
  /** Optional upper bound for approximate ranges (e.g. 30–40 min). */
  timerMaxSec?: number | null;
  /** Whether an interactive timer is enabled in the recipe (defaults to true when timerSec > 0). */
  timerEnabled?: boolean;
  timeType?: StepTimeType;
  timerPerRepeat?: boolean;
  repeat?: number;
  ingredients?: Ingredient[];
  equipment?: string[];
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
  timeType?: StepTimeType;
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

export type RecipeVisibility = 'private' | 'pending' | 'public';
export type RecipeSourceType = 'official' | 'community' | 'restaurant';
export type RecipeCourse =
  | 'starter'
  | 'main'
  | 'side'
  | 'dessert'
  | 'bakery'
  | 'sauce'
  | 'breakfast'
  | 'snack'
  | 'drink';
export type CookingMethod = 'cooking' | 'baking' | 'no-cook';

export interface Recipe {
  id: string;
  title: string;
  subtitle: string;
  baseServings: number;
  servingsLabel: string;
  prepMode: string;
  course?: RecipeCourse;
  cookingMethods?: CookingMethod[];
  keywords?: string[];
  equipment?: string[];
  ingredients: Ingredient[];
  steps: RecipeStep[];
  imageUrl?: string;
  imageIsAiGenerated?: boolean;
  adaptiveConfig?: AdaptiveConfig;
  // Cloud & community metadata (optional for local/starter compatibility)
  ownerId?: string;
  authorDisplayName?: string;
  visibility?: RecipeVisibility;
  basedOnRecipeId?: string;
  // Origin category & prepared optional fields for Restaurant recipes & YouTube videos
  sourceType?: RecipeSourceType;
  restaurantName?: string;
  restaurantLocation?: string;
  restaurantWebsite?: string;
  youtubeUrl?: string;
  createdAt?: string;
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

export interface RecipeDualRating {
  difficulty: number | null; // 0..10 Kochlöffel
  result: number | null; // 0..10 Kochlöffel
  updatedAt?: string;
}

export interface RecipeRatingSummary {
  difficultyAvg: number | null;
  difficultyCount: number;
  resultAvg: number | null;
  resultCount: number;
  myRating: RecipeDualRating | null;
}

export interface RecipeCookedSummary {
  count: number;
  cookedByMe: boolean;
  myCookedCount: number;
}

export interface PublicProfileInfo {
  uid: string;
  displayName: string;
  displayMode: 'alias' | 'real-name' | 'anonymous';
  profileEnabled: boolean;
  allowFollowers: boolean;
  bio?: string;
  location?: string;
  specialty?: string;
  followerCount?: number;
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
  /** Optional upper bound (seconds) for approximate range timers (e.g. 30–40 min). */
  maxDurationSec?: number | null;
  remainingMs: number;
  endTimeMs: number | null; // timestamp when current target (min or max) finishes (only when status === 'running')
  /** 'min' = counting to minimum time; 'max' = passed minimum time, running to max time */
  phase?: 'min' | 'max';
  /** True once the minimum duration chime has fired for a range timer */
  minReached?: boolean;
  status: TimerStatus;
  silenced?: boolean;
  finishedAtMs?: number;
}
