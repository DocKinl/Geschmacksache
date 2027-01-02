import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Search,
  Plus,
  Upload,
  Download,
  X,
  Check,
  Menu,
  Heart,
  Bookmark,
  BookMarked,
  GitBranch,
} from 'lucide-react';
import {
  ActiveTimer,
  AdaptiveSelection,
  CookingMethod,
  PublicProfileInfo,
  Recipe,
  RecipeChangeDraft,
  RecipeChangeItem,
  RecipeComment,
  RecipeCookedSummary,
  RecipeCourse,
  RecipeRatingSummary,
  RecipeSourceType,
  RecipeStats,
  RecipeVisibility,
  UserPreferences,
} from './types/recipe';
import { STARTER_RECIPES, getRecipeCoverImage } from './data/starterRecipes';
import { useTimers, makeTimerKey } from './hooks/useTimers';
import { useWakeLock } from './hooks/useWakeLock';
import { StickyTimerBar } from './components/StickyTimerBar';
import { RecipeCard } from './components/RecipeCard';
import { RecipeDetail } from './components/RecipeDetail';
import { CookMode } from './components/CookMode';
import { IngredientsDrawer } from './components/IngredientsDrawer';
import { RecipeEditorModal } from './components/RecipeEditorModal';
import { JsonImportExportModal, type JsonModalTab } from './components/JsonImportExportModal';
import { NavigationDrawer, type ListScope } from './components/NavigationDrawer';
import { AccountModal } from './components/AccountModal';
import { RecipeAssistantModal } from './components/RecipeAssistantModal';
import { PreferencesModal } from './components/PreferencesModal';
import { AiDisclaimerModal } from './components/AiDisclaimerModal';
import { LegalModal, type LegalTab } from './components/LegalModal';
import { RecipeFinder } from './components/RecipeFinder';
import { ProfileView } from './components/ProfileView';
import { FollowingFeedView } from './components/FollowingFeedView';
import { AboutView } from './components/AboutView';
import { useAuth } from './context/AuthContext';
import {
  fetchUserPreferencesFromCloud,
  saveUserPreferencesToCloud,
} from './lib/userPreferencesCloud';
import {
  deleteRecipeFromCloud,
  fetchRecipesFromCloud,
  saveRecipeToCloud,
  seedStarterRecipesToCloud,
  setRecipeVisibilityInCloud,
} from './lib/recipesCloud';
import {
  EMPTY_RATING_SUMMARY,
  RatingRequiresCloudRecipeError,
  addUserNote,
  deleteUserNote,
  fetchRecipeRatingSummary,
  fetchUserCookbook,
  fetchUserNotesForRecipe,
  fetchUserWatchlist,
  saveRecipeDualRating,
  setCookbookItem,
  setWatchlistItem,
  updateUserNote,
} from './lib/userCommunityCloud';
import {
  EMPTY_COOKED_SUMMARY,
  fetchDiscoverableProfiles,
  fetchFollowingIds,
  fetchPublicProfile,
  fetchRecipeCookedSummary,
  fetchUserCookedIds,
  followUser,
  markRecipeAsCooked,
  unfollowUser,
} from './lib/socialCloud';
import {
  CloudRecipeRequiredError,
  addPublicNote,
  addRecipeChange,
  deletePublicNote,
  deleteRecipeChange,
  fetchRecipeChanges,
  fetchRecipePublicNotes,
  setPublicNoteStatus,
  setRecipeChangeStatus,
  updatePublicNote,
} from './lib/recipeCommunityCloud';
import { computeAnonymizedRecipeChanges } from './utils/recipeDiff';
import geschmackssacheLogo from './assets/images/geschmackssache_logo.jpg';
import {
  applyAdaptiveSelection,
  getDefaultSelection,
  hasAdaptiveSupport,
} from './utils/adaptive';
import {
  EQUIPMENT_OPTIONS,
  countEnabledEquipment,
  loadPreferences,
  savePreferences,
} from './utils/preferences';
import { parseAndValidateRecipesJson, slugifyTitle } from './utils/formatters';
import {
  COOKING_METHOD_META,
  COURSE_META,
  SOURCE_TYPE_META,
  getEffectiveSourceType,
  ingredientMatchesTerm,
} from './utils/recipeHelpers';

const RECIPES_STORAGE_KEY = 'geschmacksache_recipes_v1';
const REPEATS_STORAGE_KEY = 'geschmacksache_repeats_v1';
const STATS_STORAGE_KEY = 'geschmacksache_stats_v1';
const ADAPTIVE_STORAGE_KEY = 'geschmacksache_adaptive_v1';
const PERSONAL_EDITS_STORAGE_KEY = 'geschmacksache_personal_edits_v1';
const REPO_DIRTY_STORAGE_KEY = 'geschmacksache_repo_dirty_v1';

function loadRepoDirtyFlag(): boolean {
  try {
    return localStorage.getItem(REPO_DIRTY_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

const EMPTY_STATS: RecipeStats = {
  views: 0,
  likes: 0,
  likedByMe: false,
  ratings: [],
  myRating: null,
};

type ViewState =
  | { name: 'list' }
  | { name: 'finder' }
  | { name: 'about' }
  | { name: 'following' }
  | { name: 'profile'; uid: string }
  | { name: 'detail'; recipeId: string }
  | { name: 'cook'; recipeId: string; stepIndex: number };

function enrichWithStarterMetadata(loaded: Recipe[]): Recipe[] {
  const starterById = new Map(STARTER_RECIPES.map((s) => [s.id, s]));
  return loaded.map((recipe) => {
    const starter = starterById.get(recipe.id);
    if (!starter) return recipe;
    const starterStepsById = new Map(starter.steps.map((s) => [s.id, s]));
    return {
      ...recipe,
      sourceType: recipe.sourceType ?? starter.sourceType,
      course: recipe.course ?? starter.course,
      cookingMethods:
        recipe.cookingMethods && recipe.cookingMethods.length > 0
          ? recipe.cookingMethods
          : starter.cookingMethods,
      steps: recipe.steps.map((st) => {
        const sStep = starterStepsById.get(st.id);
        if (!sStep) return st;
        return {
          ...st,
          timeType: st.timeType ?? sStep.timeType,
        };
      }),
    };
  });
}

function loadRecipes(): Recipe[] {
  try {
    const raw = localStorage.getItem(RECIPES_STORAGE_KEY);
    if (!raw) return STARTER_RECIPES;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return enrichWithStarterMetadata(parsed as Recipe[]);
    }
    return STARTER_RECIPES;
  } catch {
    return STARTER_RECIPES;
  }
}

function loadRepeats(): Record<string, number> {
  try {
    const raw = localStorage.getItem(REPEATS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function loadStats(): Record<string, RecipeStats> {
  try {
    const raw = localStorage.getItem(STATS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}


function loadAdaptiveSelections(): Record<string, AdaptiveSelection> {
  try {
    const raw = localStorage.getItem(ADAPTIVE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function loadPersonalEdits(): Record<string, Recipe> {
  try {
    const raw = localStorage.getItem(PERSONAL_EDITS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export default function App() {
  useWakeLock();
  const { authReady, currentUser } = useAuth();
  const [recipes, setRecipes] = useState<Recipe[]>(() => loadRecipes());
  const [view, setView] = useState<ViewState>({ name: 'list' });
  const [listScope, setListScope] = useState<ListScope>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSource, setSelectedSource] = useState<RecipeSourceType | null>(null);
  const [selectedCourse, setSelectedCourse] = useState<RecipeCourse | null>(null);
  const [selectedMethod, setSelectedMethod] = useState<CookingMethod | null>(null);
  const [navDrawerOpen, setNavDrawerOpen] = useState(false);

  // Per-recipe selected servings, checked ingredients, repeats, comments, stats, and session adaptive choices
  const [servingsByRecipe, setServingsByRecipe] = useState<Record<string, number>>({});
  const [checkedByRecipe, setCheckedByRecipe] = useState<Record<string, number[]>>({});
  const [completedRepeats, setCompletedRepeats] = useState<Record<string, number>>(() => loadRepeats());
  const [commentsByRecipe, setCommentsByRecipe] = useState<Record<string, RecipeComment[]>>({});
  const [notesLoading, setNotesLoading] = useState(false);
  const [watchlistIds, setWatchlistIds] = useState<string[]>([]);
  const [cookbookIds, setCookbookIds] = useState<string[]>([]);
  const [ratingSummaryByRecipe, setRatingSummaryByRecipe] = useState<
    Record<string, RecipeRatingSummary>
  >({});
  const [ratingLoading, setRatingLoading] = useState(false);
  const [ratingSaving, setRatingSaving] = useState(false);
  const [publicNotesByRecipe, setPublicNotesByRecipe] = useState<
    Record<string, RecipeComment[]>
  >({});
  const [publicNotesLoading, setPublicNotesLoading] = useState(false);
  const [changesByRecipe, setChangesByRecipe] = useState<
    Record<string, RecipeChangeItem[]>
  >({});
  const [changesLoading, setChangesLoading] = useState(false);
  const [cookedSummaryByRecipe, setCookedSummaryByRecipe] = useState<
    Record<string, RecipeCookedSummary>
  >({});
  const [myCookedCounts, setMyCookedCounts] = useState<Record<string, number>>({});
  const [followingIds, setFollowingIds] = useState<string[]>([]);
  const [viewedProfile, setViewedProfile] = useState<PublicProfileInfo | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [discoverProfiles, setDiscoverProfiles] = useState<PublicProfileInfo[]>([]);
  const [discoverLoading, setDiscoverLoading] = useState(false);
  const [followBusyUid, setFollowBusyUid] = useState<string | null>(null);
  const [feedSeenAtIso, setFeedSeenAtIso] = useState<string | null>(null);
  const [previousFeedSeenAtIso, setPreviousFeedSeenAtIso] = useState<string | null>(null);
  const deepLinkHandledRef = useRef(false);
  const [statsByRecipe, setStatsByRecipe] = useState<Record<string, RecipeStats>>(() =>
    loadStats(),
  );
  const [adaptiveByRecipe, setAdaptiveByRecipe] = useState<Record<string, AdaptiveSelection>>(() =>
    loadAdaptiveSelections(),
  );
  const [personalEditsByRecipe, setPersonalEditsByRecipe] = useState<Record<string, Recipe>>(() =>
    loadPersonalEdits(),
  );
  const [preferences, setPreferences] = useState<UserPreferences>(() => loadPreferences());
  const [hasUnpublishedRepoChanges, setHasUnpublishedRepoChanges] = useState<boolean>(() =>
    loadRepoDirtyFlag(),
  );

  // Verified accounts can submit recipes; verified admins can manage & publish all recipes
  const canCreateRecipe = Boolean(currentUser?.emailVerified);
  const canManageRecipes = Boolean(currentUser?.emailVerified && currentUser.isAdmin);
  const [cloudRecipeCount, setCloudRecipeCount] = useState<number | null>(null);
  const [seedingCloud, setSeedingCloud] = useState(false);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantMode, setAssistantMode] = useState<'configure' | 'start'>('configure');
  const [disclaimerOpen, setDisclaimerOpen] = useState(false);
  const [legalModal, setLegalModal] = useState<{ open: boolean; tab: LegalTab }>({
    open: false,
    tab: 'impressum',
  });

  // Modals / Drawers
  const [ingredientsOpen, setIngredientsOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorMode, setEditorMode] = useState<'creator' | 'personal'>('creator');
  const [editingRecipe, setEditingRecipe] = useState<Recipe | null>(null);
  const [jsonModal, setJsonModal] = useState<{ open: boolean; tab: JsonModalTab }>({
    open: false,
    tab: 'github',
  });

  // Subtle toast notification
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(id);
  }, [toast]);


  // Persist app data
  useEffect(() => {
    try {
      localStorage.setItem(RECIPES_STORAGE_KEY, JSON.stringify(recipes));
    } catch {
      // Ignore quota errors
    }
  }, [recipes]);

  useEffect(() => {
    try {
      localStorage.setItem(REPEATS_STORAGE_KEY, JSON.stringify(completedRepeats));
    } catch {
      // Ignore quota errors
    }
  }, [completedRepeats]);

  useEffect(() => {
    try {
      localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(statsByRecipe));
    } catch {
      // Ignore quota errors
    }
  }, [statsByRecipe]);


  useEffect(() => {
    try {
      localStorage.setItem(ADAPTIVE_STORAGE_KEY, JSON.stringify(adaptiveByRecipe));
    } catch {
      // Ignore storage errors
    }
  }, [adaptiveByRecipe]);

  useEffect(() => {
    try {
      localStorage.setItem(PERSONAL_EDITS_STORAGE_KEY, JSON.stringify(personalEditsByRecipe));
    } catch {
      // Ignore storage errors
    }
  }, [personalEditsByRecipe]);

  useEffect(() => {
    savePreferences(preferences);
  }, [preferences]);

  // Load private kitchen equipment & defaults from Firestore when a verified user signs in
  useEffect(() => {
    if (!authReady || !currentUser?.id || !currentUser.emailVerified) return;
    let active = true;
    fetchUserPreferencesFromCloud(currentUser.id)
      .then((cloudPrefs) => {
        if (active && cloudPrefs) {
          setPreferences(cloudPrefs);
        }
      })
      .catch(() => {
        // Error already logged by handleFirestoreError; keep local preferences active
      });
    return () => {
      active = false;
    };
  }, [authReady, currentUser?.id, currentUser?.emailVerified]);

  // Load private Merkliste, Mein Kochbuch, cooked history & Following list when signed in; clear on logout
  useEffect(() => {
    if (!authReady) return;
    if (!currentUser?.id) {
      setWatchlistIds([]);
      setCookbookIds([]);
      setCommentsByRecipe({});
      setMyCookedCounts({});
      setFollowingIds([]);
      setFeedSeenAtIso(null);
      return;
    }
    try {
      const savedSeen = localStorage.getItem(`geschmacksache_feed_seen_${currentUser.id}`);
      setFeedSeenAtIso(savedSeen);
    } catch {
      setFeedSeenAtIso(null);
    }
    let active = true;
    Promise.all([
      fetchUserWatchlist(currentUser.id).catch(() => [] as string[]),
      fetchUserCookbook(currentUser.id).catch(() => [] as string[]),
      fetchUserCookedIds(currentUser.id).catch(() => ({} as Record<string, number>)),
      fetchFollowingIds(currentUser.id).catch(() => [] as string[]),
    ]).then(([wl, cb, ck, fl]) => {
      if (!active) return;
      setWatchlistIds(wl);
      setCookbookIds(cb);
      setMyCookedCounts(ck);
      setFollowingIds(fl);
    });
    return () => {
      active = false;
    };
  }, [authReady, currentUser?.id]);

  // Handle shared recipe (?rezept=<id>) and profile (?profil=<uid>) deep-links on startup
  useEffect(() => {
    if (deepLinkHandledRef.current) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('seite')?.trim() === 'ueber') {
      deepLinkHandledRef.current = true;
      setView({ name: 'about' });
      return;
    }
    const sharedProfileUid = params.get('profil')?.trim();
    if (sharedProfileUid) {
      deepLinkHandledRef.current = true;
      setView({ name: 'profile', uid: sharedProfileUid });
      return;
    }
    if (recipes.length === 0) return;
    const sharedId = params.get('rezept')?.trim();
    if (!sharedId) {
      deepLinkHandledRef.current = true;
      return;
    }
    const found = recipes.find((r) => r.id === sharedId);
    if (found) {
      deepLinkHandledRef.current = true;
      setView({ name: 'detail', recipeId: found.id });
    }
  }, [recipes]);

  useEffect(() => {
    try {
      if (hasUnpublishedRepoChanges) {
        localStorage.setItem(REPO_DIRTY_STORAGE_KEY, '1');
      } else {
        localStorage.removeItem(REPO_DIRTY_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }, [hasUnpublishedRepoChanges]);

  const reloadRecipesFromRepo = useCallback(
    async (showFeedback = false): Promise<boolean> => {
      try {
        const res = await fetch('./data/recipes.json', { cache: 'no-store' });
        if (!res.ok) return false;
        const raw = await res.text();
        const parsed = parseAndValidateRecipesJson(raw);
        if (!parsed.valid || !parsed.recipes || parsed.recipes.length === 0) {
          return false;
        }
        setRecipes(parsed.recipes);
        setHasUnpublishedRepoChanges(false);
        if (showFeedback) {
          showToast(
            `${parsed.recipes.length} Rezept${parsed.recipes.length === 1 ? '' : 'e'} vom Repository geladen`,
          );
        }
        return true;
      } catch {
        return false;
      }
    },
    [showToast],
  );

  // Load recipes from Firestore once auth state is ready; keep local/starter fallback if empty or offline
  useEffect(() => {
    if (!authReady) return;
    let active = true;
    fetchRecipesFromCloud(currentUser)
      .then((res) => {
        if (!active) return;
        setCloudRecipeCount(res.cloudCount);
        if (res.recipes.length > 0) {
          setRecipes(res.recipes);
        } else if (!loadRepoDirtyFlag()) {
          void reloadRecipesFromRepo(false);
        }
      })
      .catch(() => {
        if (!active) return;
        setCloudRecipeCount(null);
        if (!loadRepoDirtyFlag()) {
          void reloadRecipesFromRepo(false);
        }
      });
    return () => {
      active = false;
    };
  }, [authReady, currentUser, reloadRecipesFromRepo]);

  const {
    timers,
    startOrResumeTimer,
    pauseTimer,
    resetTimer,
    silenceTimer,
    getTimerForStep,
    getRemainingMs,
    syncWithRecipes,
  } = useTimers();

  // Layer 1: Personal edits override the displayed base without altering original recipes
  const baseWithPersonalEdits = useMemo(
    () => recipes.map((r) => personalEditsByRecipe[r.id] ?? r),
    [recipes, personalEditsByRecipe],
  );

  // Layer 2: Dynamic assistant + kitchen equipment adaptation on top of the base recipe
  const effectiveRecipes = useMemo(
    () =>
      baseWithPersonalEdits.map((r) => {
        const sel = adaptiveByRecipe[r.id];
        return applyAdaptiveSelection(r, sel, preferences).recipe;
      }),
    [baseWithPersonalEdits, adaptiveByRecipe, preferences],
  );

  useEffect(() => {
    syncWithRecipes(effectiveRecipes);
  }, [effectiveRecipes, syncWithRecipes]);

  const activeRecipe = useMemo(() => {
    if (view.name !== 'detail' && view.name !== 'cook') return null;
    return recipes.find((r) => r.id === view.recipeId) || null;
  }, [recipes, view]);

  const activePersonalBase = useMemo(() => {
    if (!activeRecipe) return null;
    return personalEditsByRecipe[activeRecipe.id] ?? activeRecipe;
  }, [activeRecipe, personalEditsByRecipe]);

  const activeHasPersonalEdit = Boolean(activeRecipe && personalEditsByRecipe[activeRecipe.id]);

  const activeAdaptive = useMemo(() => {
    if (!activePersonalBase) return null;
    const selection =
      adaptiveByRecipe[activePersonalBase.id] ??
      getDefaultSelection(activePersonalBase, preferences);
    return {
      selection,
      hasAssistant: hasAdaptiveSupport(activePersonalBase),
      ...applyAdaptiveSelection(activePersonalBase, selection, preferences),
    };
  }, [activePersonalBase, adaptiveByRecipe, preferences]);

  const effectiveActiveRecipe = activeAdaptive?.recipe ?? activePersonalBase;

  useEffect(() => {
    if ((view.name === 'detail' || view.name === 'cook') && !activeRecipe) {
      setView({ name: 'list' });
    }
  }, [view.name, activeRecipe]);

  // Load account-bound notes & public dual 0–10 Kochlöffel ratings when viewing a recipe detail
  const detailRecipeId = view.name === 'detail' ? view.recipeId : null;
  useEffect(() => {
    if (!detailRecipeId || !authReady) return;
    let active = true;

    setRatingLoading(true);
    fetchRecipeRatingSummary(detailRecipeId, currentUser?.id ?? null)
      .then((summary) => {
        if (active) {
          setRatingSummaryByRecipe((prev) => ({ ...prev, [detailRecipeId]: summary }));
        }
      })
      .catch(() => {
        if (active) {
          setRatingSummaryByRecipe((prev) => ({
            ...prev,
            [detailRecipeId]: prev[detailRecipeId] ?? EMPTY_RATING_SUMMARY,
          }));
        }
      })
      .finally(() => {
        if (active) setRatingLoading(false);
      });

    fetchRecipeCookedSummary(detailRecipeId, currentUser?.id ?? null)
      .then((summary) => {
        if (active) {
          setCookedSummaryByRecipe((prev) => ({ ...prev, [detailRecipeId]: summary }));
        }
      })
      .catch(() => {
        if (active) {
          setCookedSummaryByRecipe((prev) => ({
            ...prev,
            [detailRecipeId]: prev[detailRecipeId] ?? EMPTY_COOKED_SUMMARY,
          }));
        }
      });

    if (currentUser?.id && currentUser.emailVerified) {
      setNotesLoading(true);
      fetchUserNotesForRecipe(currentUser.id, detailRecipeId)
        .then((notes) => {
          if (active) {
            setCommentsByRecipe((prev) => ({ ...prev, [detailRecipeId]: notes }));
          }
        })
        .catch(() => {
          if (active) {
            setCommentsByRecipe((prev) => ({
              ...prev,
              [detailRecipeId]: prev[detailRecipeId] ?? [],
            }));
          }
        })
        .finally(() => {
          if (active) setNotesLoading(false);
        });
    } else {
      setNotesLoading(false);
    }

    const viewerIsAdmin = Boolean(currentUser?.emailVerified && currentUser.isAdmin);
    setPublicNotesLoading(true);
    fetchRecipePublicNotes(detailRecipeId, viewerIsAdmin)
      .then((notes) => {
        if (active) {
          setPublicNotesByRecipe((prev) => ({ ...prev, [detailRecipeId]: notes }));
        }
      })
      .catch(() => {
        if (active) {
          setPublicNotesByRecipe((prev) => ({
            ...prev,
            [detailRecipeId]: prev[detailRecipeId] ?? [],
          }));
        }
      })
      .finally(() => {
        if (active) setPublicNotesLoading(false);
      });

    setChangesLoading(true);
    fetchRecipeChanges(detailRecipeId, viewerIsAdmin)
      .then((list) => {
        if (active) {
          setChangesByRecipe((prev) => ({ ...prev, [detailRecipeId]: list }));
        }
      })
      .catch(() => {
        if (active) {
          setChangesByRecipe((prev) => ({
            ...prev,
            [detailRecipeId]: prev[detailRecipeId] ?? [],
          }));
        }
      })
      .finally(() => {
        if (active) setChangesLoading(false);
      });

    return () => {
      active = false;
    };
  }, [detailRecipeId, authReady, currentUser?.id, currentUser?.emailVerified, currentUser?.isAdmin]);

  // Load opt-in public profile when entering profile view
  const profileViewUid = view.name === 'profile' ? view.uid : null;
  useEffect(() => {
    if (!profileViewUid || !authReady) return;
    let active = true;
    setProfileLoading(true);
    fetchPublicProfile(profileViewUid)
      .then((prof) => {
        if (active) setViewedProfile(prof);
      })
      .catch(() => {
        if (active) setViewedProfile(null);
      })
      .finally(() => {
        if (active) setProfileLoading(false);
      });
    return () => {
      active = false;
    };
  }, [profileViewUid, authReady]);

  // Load opt-in discoverable profiles when opening Following feed
  useEffect(() => {
    if (view.name !== 'following' || !authReady) return;
    let active = true;
    setDiscoverLoading(true);
    fetchDiscoverableProfiles()
      .then((list) => {
        if (active) setDiscoverProfiles(list);
      })
      .catch(() => {
        if (active) setDiscoverProfiles([]);
      })
      .finally(() => {
        if (active) setDiscoverLoading(false);
      });
    return () => {
      active = false;
    };
  }, [view.name, authReady]);

  // Following feed recipes (sorted newest first) + unread badge count
  const followingSet = useMemo(() => new Set(followingIds), [followingIds]);
  const followingFeedRecipes = useMemo(() => {
    if (followingIds.length === 0) return [];
    return effectiveRecipes
      .filter((r) => r.ownerId && followingSet.has(r.ownerId) && (!r.visibility || r.visibility === 'public'))
      .sort((a, b) => {
        const ta = a.createdAt ? Date.parse(a.createdAt) : 0;
        const tb = b.createdAt ? Date.parse(b.createdAt) : 0;
        return tb - ta;
      });
  }, [effectiveRecipes, followingIds.length, followingSet]);

  const unreadFollowingCount = useMemo(() => {
    if (!currentUser?.id || followingFeedRecipes.length === 0) return 0;
    const seenMs = feedSeenAtIso ? Date.parse(feedSeenAtIso) : 0;
    if (!seenMs) return followingFeedRecipes.length;
    return followingFeedRecipes.filter((r) => r.createdAt && Date.parse(r.createdAt) > seenMs).length;
  }, [currentUser?.id, followingFeedRecipes, feedSeenAtIso]);

  const getStats = useCallback(
    (recipeId: string): RecipeStats => statsByRecipe[recipeId] ?? EMPTY_STATS,
    [statsByRecipe],
  );

  // Favorites, Watchlist ("Merkliste"), and Cookbook ("Mein Kochbuch") counts
  const favoritesCount = useMemo(
    () => recipes.filter((r) => statsByRecipe[r.id]?.likedByMe).length,
    [recipes, statsByRecipe],
  );
  const watchlistSet = useMemo(() => new Set(watchlistIds), [watchlistIds]);
  const cookbookSet = useMemo(() => new Set(cookbookIds), [cookbookIds]);
  const watchlistCount = useMemo(
    () => recipes.filter((r) => watchlistSet.has(r.id)).length,
    [recipes, watchlistSet],
  );
  const cookbookCount = useMemo(
    () => recipes.filter((r) => cookbookSet.has(r.id)).length,
    [recipes, cookbookSet],
  );

  // Live counts for main menu categories
  const sourceCounts = useMemo<Record<RecipeSourceType, number>>(() => {
    const counts: Record<RecipeSourceType, number> = {
      official: 0,
      community: 0,
      restaurant: 0,
    };
    effectiveRecipes.forEach((r) => {
      counts[getEffectiveSourceType(r)] += 1;
    });
    return counts;
  }, [effectiveRecipes]);

  const courseCounts = useMemo<Partial<Record<RecipeCourse, number>>>(() => {
    const counts: Partial<Record<RecipeCourse, number>> = {};
    effectiveRecipes.forEach((r) => {
      if (r.course) {
        counts[r.course] = (counts[r.course] ?? 0) + 1;
      }
    });
    return counts;
  }, [effectiveRecipes]);

  const methodCounts = useMemo<Record<CookingMethod, number>>(() => {
    const counts: Record<CookingMethod, number> = {
      cooking: 0,
      baking: 0,
      'no-cook': 0,
    };
    effectiveRecipes.forEach((r) => {
      (r.cookingMethods ?? []).forEach((m) => {
        counts[m] += 1;
      });
    });
    return counts;
  }, [effectiveRecipes]);

  const resetAllFilters = () => {
    setSelectedSource(null);
    setSelectedCourse(null);
    setSelectedMethod(null);
    setListScope('all');
    setSearchQuery('');
  };

  const filteredRecipes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return effectiveRecipes.filter((r) => {
      if (listScope === 'favorites' && !statsByRecipe[r.id]?.likedByMe) {
        return false;
      }
      if (listScope === 'watchlist' && !watchlistSet.has(r.id)) {
        return false;
      }
      if (listScope === 'cookbook' && !cookbookSet.has(r.id)) {
        return false;
      }
      if (selectedSource && getEffectiveSourceType(r) !== selectedSource) {
        return false;
      }
      if (selectedCourse && r.course !== selectedCourse) {
        return false;
      }
      if (selectedMethod && !(r.cookingMethods ?? []).includes(selectedMethod)) {
        return false;
      }

      if (!q) return true;
      const recipeKeywordsLower = (r.keywords ?? []).map((k) => k.toLowerCase());
      return (
        r.title.toLowerCase().includes(q) ||
        r.subtitle.toLowerCase().includes(q) ||
        r.prepMode.toLowerCase().includes(q) ||
        recipeKeywordsLower.some((kw) => kw.includes(q)) ||
        r.ingredients.some((ing) => ingredientMatchesTerm(ing.name, q))
      );
    });
  }, [
    effectiveRecipes,
    searchQuery,
    selectedSource,
    selectedCourse,
    selectedMethod,
    listScope,
    statsByRecipe,
    watchlistSet,
    cookbookSet,
  ]);

  // Open recipe detail and increment view count once per opening
  const handleOpenRecipe = (recipeId: string) => {
    setStatsByRecipe((prev) => {
      const current = prev[recipeId] ?? EMPTY_STATS;
      return {
        ...prev,
        [recipeId]: {
          ...current,
          views: current.views + 1,
        },
      };
    });
    setView({ name: 'detail', recipeId });
    window.scrollTo({ top: 0 });
  };

  const handleToggleLike = (recipeId: string) => {
    setStatsByRecipe((prev) => {
      const current = prev[recipeId] ?? EMPTY_STATS;
      const nextLiked = !current.likedByMe;
      return {
        ...prev,
        [recipeId]: {
          ...current,
          likedByMe: nextLiked,
          likes: Math.max(0, current.likes + (nextLiked ? 1 : -1)),
        },
      };
    });
  };

  const requireVerifiedAccount = (actionLabel: string): boolean => {
    if (!currentUser?.id) {
      showToast(`Bitte melde dich an, um ${actionLabel}.`);
      setAccountModalOpen(true);
      return false;
    }
    if (!currentUser.emailVerified) {
      showToast('Bitte bestätige zuerst deine E-Mail-Adresse im Konto.');
      setAccountModalOpen(true);
      return false;
    }
    return true;
  };

  const handleToggleWatchlist = async (recipeId: string) => {
    if (!requireVerifiedAccount('deine Merkliste zu speichern') || !currentUser?.id) return;
    const wasSaved = watchlistSet.has(recipeId);
    const nextSaved = !wasSaved;
    setWatchlistIds((prev) =>
      nextSaved ? (prev.includes(recipeId) ? prev : [...prev, recipeId]) : prev.filter((id) => id !== recipeId),
    );
    try {
      await setWatchlistItem(currentUser.id, recipeId, nextSaved);
      showToast(nextSaved ? 'Zur Merkliste hinzugefügt' : 'Von der Merkliste entfernt');
    } catch {
      setWatchlistIds((prev) =>
        wasSaved ? (prev.includes(recipeId) ? prev : [...prev, recipeId]) : prev.filter((id) => id !== recipeId),
      );
      showToast('Merkliste konnte nicht gespeichert werden.');
    }
  };

  const handleToggleCookbook = async (recipeId: string) => {
    if (!requireVerifiedAccount('Rezepte in deinem Kochbuch zu speichern') || !currentUser?.id) return;
    const wasSaved = cookbookSet.has(recipeId);
    const nextSaved = !wasSaved;
    setCookbookIds((prev) =>
      nextSaved ? (prev.includes(recipeId) ? prev : [...prev, recipeId]) : prev.filter((id) => id !== recipeId),
    );
    try {
      await setCookbookItem(currentUser.id, recipeId, nextSaved);
      showToast(nextSaved ? 'In deinem Kochbuch gespeichert' : 'Aus deinem Kochbuch entfernt');
    } catch {
      setCookbookIds((prev) =>
        wasSaved ? (prev.includes(recipeId) ? prev : [...prev, recipeId]) : prev.filter((id) => id !== recipeId),
      );
      showToast('Kochbuch konnte nicht aktualisiert werden.');
    }
  };

  const handleShareRecipe = async (recipe: Recipe) => {
    const shareUrl = `${window.location.origin}${window.location.pathname}?rezept=${encodeURIComponent(recipe.id)}`;
    const shareData = {
      title: recipe.title,
      text: recipe.subtitle || `Schau dir „${recipe.title}“ bei Geschmackssache an.`,
      url: shareUrl,
    };

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share(shareData);
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
        // Fallback to clipboard below
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('Rezept-Link kopiert');
    } catch {
      showToast('Link konnte nicht kopiert werden.');
    }
  };

  const handleRateDual = async (
    recipeId: string,
    category: 'difficulty' | 'result',
    value: number | null,
  ) => {
    if (!requireVerifiedAccount('Rezepte mit Kochlöffeln zu bewerten') || !currentUser?.id) return;
    setRatingSaving(true);
    try {
      await saveRecipeDualRating(recipeId, currentUser.id, { [category]: value });
      const refreshed = await fetchRecipeRatingSummary(recipeId, currentUser.id);
      setRatingSummaryByRecipe((prev) => ({ ...prev, [recipeId]: refreshed }));
      const label = category === 'difficulty' ? 'Schwierigkeit' : 'Endergebnis';
      if (value === null) {
        showToast(`${label}-Wertung gelöscht`);
      } else {
        showToast(`${label}: ${value} von 10 Kochlöffeln gespeichert`);
      }
    } catch (error) {
      if (error instanceof RatingRequiresCloudRecipeError) {
        showToast('Dieses Start-Rezept muss zuerst in der Datenbank gespeichert werden.');
      } else {
        showToast('Bewertung konnte nicht gespeichert werden.');
      }
    } finally {
      setRatingSaving(false);
    }
  };

  const handleOpenFollowing = () => {
    setPreviousFeedSeenAtIso(feedSeenAtIso);
    const nowIso = new Date().toISOString();
    setFeedSeenAtIso(nowIso);
    if (currentUser?.id) {
      try {
        localStorage.setItem(`geschmacksache_feed_seen_${currentUser.id}`, nowIso);
      } catch {
        // Ignore storage errors
      }
    }
    setView({ name: 'following' });
    window.scrollTo({ top: 0 });
  };

  const handleOpenProfile = (uid: string) => {
    setView({ name: 'profile', uid });
    window.scrollTo({ top: 0 });
  };

  const handleToggleFollow = async (targetUid: string) => {
    if (!requireVerifiedAccount('anderen Profilen zu folgen') || !currentUser?.id) return;
    if (targetUid === currentUser.id) return;
    const isCurrentlyFollowing = followingSet.has(targetUid);
    setFollowBusyUid(targetUid);
    try {
      if (isCurrentlyFollowing) {
        await unfollowUser(currentUser.id, targetUid);
        setFollowingIds((prev) => prev.filter((id) => id !== targetUid));
        if (viewedProfile?.uid === targetUid) {
          setViewedProfile((prev) =>
            prev ? { ...prev, followerCount: Math.max(0, (prev.followerCount ?? 1) - 1) } : prev,
          );
        }
        showToast('Du folgst diesem Profil nicht mehr');
      } else {
        await followUser(currentUser.id, targetUid);
        setFollowingIds((prev) => (prev.includes(targetUid) ? prev : [...prev, targetUid]));
        if (viewedProfile?.uid === targetUid) {
          setViewedProfile((prev) =>
            prev ? { ...prev, followerCount: (prev.followerCount ?? 0) + 1 } : prev,
          );
        }
        showToast('Du folgst diesem Profil jetzt');
      }
    } catch {
      showToast('Folgen konnte nicht aktualisiert werden (evtl. vom Nutzer deaktiviert).');
    } finally {
      setFollowBusyUid(null);
    }
  };

  const handleShareProfile = async (profile: PublicProfileInfo) => {
    const shareUrl = `${window.location.origin}${window.location.pathname}?profil=${encodeURIComponent(profile.uid)}`;
    const shareData = {
      title: `${profile.displayName} · Geschmackssache`,
      text: `Entdecke die Rezepte von ${profile.displayName} bei Geschmackssache.`,
      url: shareUrl,
    };
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share(shareData);
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('Profil-Link kopiert');
    } catch {
      showToast('Link konnte nicht kopiert werden.');
    }
  };

  const handleSubmitCookFeedback = async (
    recipeId: string,
    payload: {
      difficulty: number | null;
      result: number | null;
      note: string;
      noteIsPublic?: boolean;
    },
  ): Promise<boolean> => {
    if (!requireVerifiedAccount('dein Feedback zu speichern') || !currentUser?.id) return false;
    try {
      // 1. Mark recipe as cooked (private history + public counter when cloud recipe exists)
      const cookedRes = await markRecipeAsCooked(currentUser.id, recipeId);
      setMyCookedCounts((prev) => ({ ...prev, [recipeId]: cookedRes.myCookedCount }));
      const refreshedCooked = await fetchRecipeCookedSummary(recipeId, currentUser.id).catch(
        () => ({
          count: cookedSummaryByRecipe[recipeId]?.count ?? 0,
          cookedByMe: true,
          myCookedCount: cookedRes.myCookedCount,
        }),
      );
      setCookedSummaryByRecipe((prev) => ({
        ...prev,
        [recipeId]: {
          ...refreshedCooked,
          cookedByMe: true,
          myCookedCount: cookedRes.myCookedCount,
        },
      }));

      // 2. Save dual 0–10 Kochlöffel rating (graceful if starter-only recipe isn't in cloud yet)
      if (payload.difficulty !== null || payload.result !== null) {
        try {
          await saveRecipeDualRating(recipeId, currentUser.id, {
            ...(payload.difficulty !== null ? { difficulty: payload.difficulty } : {}),
            ...(payload.result !== null ? { result: payload.result } : {}),
          });
          const refreshedRating = await fetchRecipeRatingSummary(recipeId, currentUser.id);
          setRatingSummaryByRecipe((prev) => ({ ...prev, [recipeId]: refreshedRating }));
        } catch (err) {
          if (!(err instanceof RatingRequiresCloudRecipeError)) {
            showToast('Als gekocht gezählt – Bewertung konnte nicht gespeichert werden.');
          }
        }
      }

      // 3. Save optional private or public note
      if (payload.note.trim()) {
        try {
          if (payload.noteIsPublic) {
            const createdPub = await addPublicNote(
              recipeId,
              currentUser.id,
              currentUser.publicDisplayName || 'Anonym',
              payload.note.trim(),
            );
            setPublicNotesByRecipe((prev) => ({
              ...prev,
              [recipeId]: [createdPub, ...(prev[recipeId] ?? [])],
            }));
          } else {
            const created = await addUserNote(currentUser.id, recipeId, payload.note.trim());
            setCommentsByRecipe((prev) => ({
              ...prev,
              [recipeId]: [{ ...created, isPublic: false }, ...(prev[recipeId] ?? [])],
            }));
          }
        } catch (err) {
          if (err instanceof CloudRecipeRequiredError) {
            // Fallback: keep note safe privately in user's account
            const created = await addUserNote(currentUser.id, recipeId, payload.note.trim()).catch(
              () => null,
            );
            if (created) {
              setCommentsByRecipe((prev) => ({
                ...prev,
                [recipeId]: [{ ...created, isPublic: false }, ...(prev[recipeId] ?? [])],
              }));
              showToast('Rezept noch nicht online – Notiz wurde privat in deinem Konto gespeichert.');
            }
          }
        }
      }

      showToast('Danke! Das Rezept zählt jetzt als „Schon gekocht“.');
      return true;
    } catch {
      showToast('Feedback konnte nicht gespeichert werden.');
      return false;
    }
  };

  const getServings = (recipe: Recipe) => servingsByRecipe[recipe.id] ?? recipe.baseServings;
  const setServings = (recipeId: string, next: number) => {
    setServingsByRecipe((prev) => ({ ...prev, [recipeId]: next }));
  };

  const getCheckedSet = (recipeId: string) => new Set(checkedByRecipe[recipeId] ?? []);
  const toggleIngredient = (recipeId: string, idx: number) => {
    setCheckedByRecipe((prev) => {
      const current = new Set(prev[recipeId] ?? []);
      if (current.has(idx)) current.delete(idx);
      else current.add(idx);
      return { ...prev, [recipeId]: Array.from(current) };
    });
  };
  const resetIngredientChecks = (recipeId: string) => {
    setCheckedByRecipe((prev) => ({ ...prev, [recipeId]: [] }));
  };

  const toggleRepeatRound = (recipeId: string, stepId: number, round: number) => {
    const key = `${recipeId}::${stepId}`;
    setCompletedRepeats((prev) => {
      const current = prev[key] ?? 0;
      const next = round === current ? round - 1 : round;
      return { ...prev, [key]: Math.max(0, next) };
    });
  };

  // Account-bound Private & Opt-in Public Notes CRUD
  const handleAddComment = async (recipeId: string, text: string, isPublic: boolean) => {
    if (!requireVerifiedAccount('Notizen zu speichern') || !currentUser?.id) return;
    try {
      if (isPublic) {
        const created = await addPublicNote(
          recipeId,
          currentUser.id,
          currentUser.publicDisplayName || 'Anonym',
          text,
        );
        setPublicNotesByRecipe((prev) => ({
          ...prev,
          [recipeId]: [created, ...(prev[recipeId] ?? [])],
        }));
        showToast('Öffentliche Notiz geteilt');
      } else {
        const created = await addUserNote(currentUser.id, recipeId, text);
        setCommentsByRecipe((prev) => ({
          ...prev,
          [recipeId]: [{ ...created, isPublic: false }, ...(prev[recipeId] ?? [])],
        }));
        showToast('Private Notiz im Konto gespeichert');
      }
    } catch (error) {
      if (error instanceof CloudRecipeRequiredError) {
        showToast('Dieses Start-Rezept ist noch nicht online – speichere die Notiz bitte privat.');
      } else {
        showToast('Notiz konnte nicht gespeichert werden.');
      }
    }
  };

  const handleUpdateComment = async (recipeId: string, comment: RecipeComment, text: string) => {
    if (!requireVerifiedAccount('Notizen zu bearbeiten') || !currentUser?.id) return;
    const updatedIso = new Date().toISOString();
    try {
      if (comment.isPublic) {
        await updatePublicNote(
          recipeId,
          comment.id,
          currentUser.publicDisplayName || 'Anonym',
          text,
        );
        setPublicNotesByRecipe((prev) => ({
          ...prev,
          [recipeId]: (prev[recipeId] ?? []).map((c) =>
            c.id === comment.id
              ? {
                  ...c,
                  text,
                  authorDisplayName: currentUser.publicDisplayName || 'Anonym',
                  updatedAt: updatedIso,
                }
              : c,
          ),
        }));
      } else {
        await updateUserNote(currentUser.id, recipeId, comment.id, text);
        setCommentsByRecipe((prev) => ({
          ...prev,
          [recipeId]: (prev[recipeId] ?? []).map((c) =>
            c.id === comment.id ? { ...c, text, updatedAt: updatedIso } : c,
          ),
        }));
      }
      showToast('Notiz aktualisiert');
    } catch {
      showToast('Notiz konnte nicht aktualisiert werden.');
    }
  };

  const handleDeleteComment = async (recipeId: string, comment: RecipeComment) => {
    if (!requireVerifiedAccount('Notizen zu löschen') || !currentUser?.id) return;
    try {
      if (comment.isPublic) {
        await deletePublicNote(recipeId, comment.id);
        setPublicNotesByRecipe((prev) => ({
          ...prev,
          [recipeId]: (prev[recipeId] ?? []).filter((c) => c.id !== comment.id),
        }));
      } else {
        await deleteUserNote(currentUser.id, recipeId, comment.id);
        setCommentsByRecipe((prev) => ({
          ...prev,
          [recipeId]: (prev[recipeId] ?? []).filter((c) => c.id !== comment.id),
        }));
      }
      showToast('Notiz gelöscht');
    } catch {
      showToast('Notiz konnte nicht gelöscht werden.');
    }
  };

  const handleToggleCommentVisibility = async (
    recipeId: string,
    comment: RecipeComment,
    nextIsPublic: boolean,
  ) => {
    if (!requireVerifiedAccount('die Sichtbarkeit einer Notiz zu ändern') || !currentUser?.id) return;
    try {
      if (nextIsPublic && !comment.isPublic) {
        // Private -> Public (create public first, then delete private so nothing is ever lost)
        const created = await addPublicNote(
          recipeId,
          currentUser.id,
          currentUser.publicDisplayName || 'Anonym',
          comment.text,
        );
        await deleteUserNote(currentUser.id, recipeId, comment.id);
        setCommentsByRecipe((prev) => ({
          ...prev,
          [recipeId]: (prev[recipeId] ?? []).filter((c) => c.id !== comment.id),
        }));
        setPublicNotesByRecipe((prev) => ({
          ...prev,
          [recipeId]: [created, ...(prev[recipeId] ?? [])],
        }));
        showToast('Notiz ist jetzt öffentlich sichtbar');
      } else if (!nextIsPublic && comment.isPublic) {
        // Public -> Private
        const created = await addUserNote(currentUser.id, recipeId, comment.text);
        await deletePublicNote(recipeId, comment.id);
        setPublicNotesByRecipe((prev) => ({
          ...prev,
          [recipeId]: (prev[recipeId] ?? []).filter((c) => c.id !== comment.id),
        }));
        setCommentsByRecipe((prev) => ({
          ...prev,
          [recipeId]: [{ ...created, isPublic: false }, ...(prev[recipeId] ?? [])],
        }));
        showToast('Notiz ist jetzt wieder privat');
      }
    } catch (error) {
      if (error instanceof CloudRecipeRequiredError) {
        showToast('Dieses Start-Rezept ist noch nicht online – Notiz bleibt privat.');
      } else {
        showToast('Sichtbarkeit konnte nicht geändert werden.');
      }
    }
  };

  const handleToggleHidePublicNote = async (
    recipeId: string,
    noteId: string,
    nextStatus: 'active' | 'hidden',
  ) => {
    if (!canManageRecipes) return;
    try {
      await setPublicNoteStatus(recipeId, noteId, nextStatus);
      setPublicNotesByRecipe((prev) => ({
        ...prev,
        [recipeId]: (prev[recipeId] ?? []).map((n) =>
          n.id === noteId ? { ...n, status: nextStatus } : n,
        ),
      }));
      showToast(nextStatus === 'hidden' ? 'Notiz ausgeblendet' : 'Notiz wieder sichtbar');
    } catch {
      showToast('Status konnte nicht geändert werden.');
    }
  };

  // Anonymized Community Recipe Changes CRUD
  const handleAddCommunityChange = async (
    recipeId: string,
    draft: RecipeChangeDraft,
  ): Promise<boolean> => {
    if (!requireVerifiedAccount('Änderungen anonymisiert zu teilen') || !currentUser?.id) {
      return false;
    }
    try {
      const created = await addRecipeChange(recipeId, currentUser.id, draft);
      setChangesByRecipe((prev) => ({
        ...prev,
        [recipeId]: [created, ...(prev[recipeId] ?? [])],
      }));
      showToast('Änderung anonymisiert geteilt');
      return true;
    } catch (error) {
      if (error instanceof CloudRecipeRequiredError) {
        showToast('Dieses Start-Rezept ist noch nicht in der Datenbank gespeichert.');
      } else {
        showToast('Änderung konnte nicht geteilt werden.');
      }
      return false;
    }
  };

  const handleDeleteCommunityChange = async (recipeId: string, changeId: string) => {
    if (!requireVerifiedAccount('Einträge zu entfernen') || !currentUser?.id) return;
    try {
      await deleteRecipeChange(recipeId, changeId);
      setChangesByRecipe((prev) => ({
        ...prev,
        [recipeId]: (prev[recipeId] ?? []).filter((c) => c.id !== changeId),
      }));
      showToast('Änderung entfernt');
    } catch {
      showToast('Eintrag konnte nicht entfernt werden.');
    }
  };

  const handleToggleHideCommunityChange = async (
    recipeId: string,
    changeId: string,
    nextStatus: 'active' | 'hidden',
  ) => {
    if (!canManageRecipes) return;
    try {
      await setRecipeChangeStatus(recipeId, changeId, nextStatus);
      setChangesByRecipe((prev) => ({
        ...prev,
        [recipeId]: (prev[recipeId] ?? []).map((c) =>
          c.id === changeId ? { ...c, status: nextStatus } : c,
        ),
      }));
      showToast(nextStatus === 'hidden' ? 'Änderung ausgeblendet' : 'Änderung wieder sichtbar');
    } catch {
      showToast('Status konnte nicht geändert werden.');
    }
  };

  // Close admin-only modals if the user signs out of the admin account
  useEffect(() => {
    if (canManageRecipes) return;
    if (editorMode === 'creator') {
      setEditorOpen(false);
      setEditingRecipe(null);
    }
    setJsonModal((prev) => ({ ...prev, open: false }));
  }, [canManageRecipes, editorMode]);

  const clearStaleTimersForAdaptation = (
    baseRecipe: Recipe,
    prevSelection: AdaptiveSelection | undefined,
    nextSelection: AdaptiveSelection | undefined,
    prevPrefs: UserPreferences = preferences,
    nextPrefs: UserPreferences = preferences,
  ): number => {
    const prevSteps = applyAdaptiveSelection(baseRecipe, prevSelection, prevPrefs).recipe.steps;
    const nextSteps = applyAdaptiveSelection(baseRecipe, nextSelection, nextPrefs).recipe.steps;
    const nextById = new Map(nextSteps.map((s) => [s.id, s]));

    let cleared = 0;
    timers
      .filter((t) => t.recipeId === baseRecipe.id)
      .forEach((t) => {
        const prevStep = prevSteps.find((s) => s.id === t.stepId);
        const nextStep = nextById.get(t.stepId);
        if (!nextStep || !nextStep.timerSec || (prevStep && prevStep.timerSec !== nextStep.timerSec)) {
          resetTimer(makeTimerKey(baseRecipe.id, t.stepId));
          cleared++;
        }
      });

    // If currently in Cook Mode, keep the user anchored on the same stepId (or clamp cleanly)
    if (view.name === 'cook' && view.recipeId === baseRecipe.id) {
      const currentStep = prevSteps[Math.min(view.stepIndex, prevSteps.length - 1)];
      const nextIdx = currentStep ? nextSteps.findIndex((s) => s.id === currentStep.id) : 0;
      setView({
        name: 'cook',
        recipeId: baseRecipe.id,
        stepIndex: nextIdx >= 0 ? nextIdx : Math.max(0, Math.min(view.stepIndex, nextSteps.length - 1)),
      });
    }

    return cleared;
  };

  const handleSavePreferences = (nextPrefs: UserPreferences) => {
    let cleared = 0;
    baseWithPersonalEdits.forEach((baseRecipe) => {
      const sel = adaptiveByRecipe[baseRecipe.id];
      cleared += clearStaleTimersForAdaptation(baseRecipe, sel, sel, preferences, nextPrefs);
    });
    setPreferences(nextPrefs);
    if (currentUser?.id && currentUser.emailVerified) {
      saveUserPreferencesToCloud(currentUser.id, nextPrefs).catch(() => {
        // Keep local copy; cloud error is surfaced via handleFirestoreError
      });
    }
    showToast(
      cleared > 0
        ? 'Küchenausstattung gespeichert · betroffene Timer zurückgesetzt'
        : 'Küchenausstattung gespeichert',
    );
  };

  const handleApplyAdaptive = (recipe: Recipe, nextSel: AdaptiveSelection) => {
    const prevSel = adaptiveByRecipe[recipe.id];
    const cleared = clearStaleTimersForAdaptation(recipe, prevSel, nextSel);
    setAdaptiveByRecipe((prev) => ({ ...prev, [recipe.id]: nextSel }));
    const res = applyAdaptiveSelection(recipe, nextSel, preferences);
    if (cleared > 0) {
      showToast(
        `Angepasst (${res.summaryLabel}) · ${cleared} alter Timer zurückgesetzt`,
      );
    } else if (res.isAdapted) {
      showToast(`Angepasst: ${res.summaryLabel}`);
    } else {
      showToast('Original-Rezept aktiv');
    }
  };

  const handleResetAdaptive = (recipe: Recipe) => {
    const prevSel = adaptiveByRecipe[recipe.id];
    const defaultSel = getDefaultSelection(recipe, preferences);
    const cleared = clearStaleTimersForAdaptation(recipe, prevSel, defaultSel);
    setAdaptiveByRecipe((prev) => {
      const next = { ...prev };
      delete next[recipe.id];
      return next;
    });
    if (cleared > 0) {
      showToast('Original-Rezept wiederhergestellt · alter Timer zurückgesetzt');
    } else {
      showToast('Original-Rezept wiederhergestellt');
    }
  };

  const handleSaveAdaptiveVariant = (
    baseRecipe: Recipe,
    adaptedRecipe: Recipe,
    summaryLabel: string,
  ) => {
    const existingIds = new Set(recipes.map((r) => r.id));
    const baseSlug = slugifyTitle(`${baseRecipe.title}-${summaryLabel}`);
    let id = baseSlug;
    let counter = 2;
    while (existingIds.has(id)) {
      id = `${baseSlug}-${counter++}`;
    }

    // Renumber steps strictly 1..N (e.g. if Mise en Place step id=0 was prepended) while keeping parallelWith links valid
    const hasZeroId = adaptedRecipe.steps.some((s) => s.id <= 0);
    const idMap = new Map<number, number>();
    const normalizedSteps = hasZeroId
      ? adaptedRecipe.steps.map((s, idx) => {
          const nextId = idx + 1;
          idMap.set(s.id, nextId);
          return s;
        }).map((s) => ({
          ...s,
          id: idMap.get(s.id) ?? s.id,
          ...(typeof s.parallelWith === 'number'
            ? { parallelWith: idMap.get(s.parallelWith) ?? s.parallelWith }
            : {}),
        }))
      : adaptedRecipe.steps;

    const cover = getRecipeCoverImage(baseRecipe);
    const variant: Recipe = {
      ...adaptedRecipe,
      steps: normalizedSteps,
      id,
      title: `${baseRecipe.title} (${summaryLabel})`,
      imageUrl: cover,
      imageIsAiGenerated: baseRecipe.imageIsAiGenerated,
      // Omit adaptiveConfig on saved snapshot variant so its converted values stay exact
      adaptiveConfig: undefined,
    };

    setRecipes((prev) => [variant, ...prev]);
    setHasUnpublishedRepoChanges(true);
    // Reset adaptive override on original so original stays pristine
    setAdaptiveByRecipe((prev) => {
      const next = { ...prev };
      delete next[baseRecipe.id];
      return next;
    });
    setView({ name: 'detail', recipeId: variant.id });
    showToast(`Variante „${variant.title}“ gespeichert`);
  };

  const handleJumpToTimer = (timer: ActiveTimer) => {
    const recipe = effectiveRecipes.find((r) => r.id === timer.recipeId);
    if (!recipe) return;
    const stepIdx = recipe.steps.findIndex((s) => s.id === timer.stepId);
    setView({
      name: 'cook',
      recipeId: recipe.id,
      stepIndex: stepIdx >= 0 ? stepIdx : 0,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleResumeFromBar = (timer: ActiveTimer) => {
    const recipe = effectiveRecipes.find((r) => r.id === timer.recipeId);
    if (!recipe) return;
    const idx = recipe.steps.findIndex((s) => s.id === timer.stepId);
    if (idx < 0) return;
    startOrResumeTimer(recipe, recipe.steps[idx], idx);
  };

  const handleSaveRecipe = async (saved: Recipe) => {
    let persisted = saved;
    if (currentUser?.emailVerified) {
      try {
        persisted = await saveRecipeToCloud(saved, currentUser);
        setCloudRecipeCount((prev) => (prev === null ? 1 : prev + (recipes.some((r) => r.id === persisted.id) ? 0 : 1)));
      } catch {
        showToast('Speichern in der Datenbank fehlgeschlagen. Bitte prüfe deine Verbindung.');
        return;
      }
    } else {
      setHasUnpublishedRepoChanges(true);
    }

    setRecipes((prev) => {
      const exists = prev.some((r) => r.id === persisted.id);
      if (exists) {
        return prev.map((r) => (r.id === persisted.id ? persisted : r));
      }
      return [persisted, ...prev];
    });
    setEditorOpen(false);
    setEditingRecipe(null);
    setView({ name: 'detail', recipeId: persisted.id });
    showToast(
      persisted.visibility === 'pending'
        ? `„${persisted.title}“ zur Freigabe eingereicht`
        : persisted.visibility === 'private'
          ? `„${persisted.title}“ privat gespeichert`
          : `„${persisted.title}“ in der Datenbank gespeichert`,
    );
  };

  const handleChangeRecipeVisibility = async (recipe: Recipe, nextVisibility: RecipeVisibility) => {
    if (!canManageRecipes) return;
    try {
      await setRecipeVisibilityInCloud(recipe.id, nextVisibility);
      setRecipes((prev) =>
        prev.map((r) => (r.id === recipe.id ? { ...r, visibility: nextVisibility } : r)),
      );
      showToast(
        nextVisibility === 'public'
          ? `„${recipe.title}“ ist jetzt öffentlich sichtbar`
          : `„${recipe.title}“ auf privat gesetzt`,
      );
    } catch {
      showToast('Status konnte nicht aktualisiert werden.');
    }
  };

  const handleSeedStarterRecipes = async () => {
    if (!currentUser || !canManageRecipes || seedingCloud) return;
    setSeedingCloud(true);
    try {
      const written = await seedStarterRecipesToCloud(STARTER_RECIPES, currentUser);
      const refreshed = await fetchRecipesFromCloud(currentUser);
      setCloudRecipeCount(refreshed.cloudCount);
      if (refreshed.recipes.length > 0) {
        setRecipes(refreshed.recipes);
      }
      showToast(
        written > 0
          ? `${written} Starter-Rezept${written === 1 ? '' : 'e'} in Firebase gespeichert`
          : 'Starter-Rezepte sind bereits in der Datenbank vorhanden',
      );
    } catch {
      showToast('Übertragung in die Datenbank fehlgeschlagen.');
    } finally {
      setSeedingCloud(false);
    }
  };

  const handleSavePersonalEdit = (
    originalRecipe: Recipe,
    saved: Recipe,
    options?: { shareAnonymously?: boolean },
  ) => {
    const prevEffective =
      effectiveRecipes.find((r) => r.id === originalRecipe.id) ?? originalRecipe;
    const nextById = new Map(saved.steps.map((s) => [s.id, s]));

    let cleared = 0;
    timers
      .filter((t) => t.recipeId === originalRecipe.id)
      .forEach((t) => {
        const prevStep = prevEffective.steps.find((s) => s.id === t.stepId);
        const nextStep = nextById.get(t.stepId);
        if (
          !nextStep ||
          !nextStep.timerSec ||
          (prevStep && prevStep.timerSec !== nextStep.timerSec)
        ) {
          resetTimer(makeTimerKey(originalRecipe.id, t.stepId));
          cleared++;
        }
      });

    const override: Recipe = {
      ...saved,
      id: originalRecipe.id,
      adaptiveConfig: originalRecipe.adaptiveConfig,
    };
    setPersonalEditsByRecipe((prev) => ({
      ...prev,
      [originalRecipe.id]: override,
    }));
    setEditorOpen(false);
    setEditingRecipe(null);

    // Optional anonymized community change publishing
    const shouldShare =
      Boolean(options?.shareAnonymously) &&
      Boolean(currentUser?.id && currentUser.emailVerified);
    const detectedDiffs = shouldShare
      ? computeAnonymizedRecipeChanges(originalRecipe, override)
      : [];

    if (shouldShare && detectedDiffs.length > 0 && currentUser?.id) {
      const uid = currentUser.id;
      void (async () => {
        const added: RecipeChangeItem[] = [];
        for (const diff of detectedDiffs) {
          try {
            const item = await addRecipeChange(originalRecipe.id, uid, diff);
            added.push(item);
          } catch {
            break;
          }
        }
        if (added.length > 0) {
          setChangesByRecipe((prev) => ({
            ...prev,
            [originalRecipe.id]: [...added, ...(prev[originalRecipe.id] ?? [])],
          }));
          showToast(
            added.length === 1
              ? 'Anpassung gespeichert · 1 Änderung anonymisiert geteilt'
              : `Anpassung gespeichert · ${added.length} Änderungen anonymisiert geteilt`,
          );
        }
      })();
    }

    showToast(
      cleared > 0
        ? 'Eigene Anpassung gespeichert · alter Timer zurückgesetzt'
        : 'Eigene Anpassung gespeichert',
    );
  };

  const handleRestoreOriginalRecipe = (originalRecipe: Recipe) => {
    const prevEffective =
      effectiveRecipes.find((r) => r.id === originalRecipe.id) ?? originalRecipe;
    const nextById = new Map(originalRecipe.steps.map((s) => [s.id, s]));

    let cleared = 0;
    timers
      .filter((t) => t.recipeId === originalRecipe.id)
      .forEach((t) => {
        const prevStep = prevEffective.steps.find((s) => s.id === t.stepId);
        const nextStep = nextById.get(t.stepId);
        if (
          !nextStep ||
          !nextStep.timerSec ||
          (prevStep && prevStep.timerSec !== nextStep.timerSec)
        ) {
          resetTimer(makeTimerKey(originalRecipe.id, t.stepId));
          cleared++;
        }
      });

    setPersonalEditsByRecipe((prev) => {
      const next = { ...prev };
      delete next[originalRecipe.id];
      return next;
    });
    setAdaptiveByRecipe((prev) => {
      const next = { ...prev };
      delete next[originalRecipe.id];
      return next;
    });

    if (view.name === 'cook' && view.recipeId === originalRecipe.id) {
      setView({
        name: 'cook',
        recipeId: originalRecipe.id,
        stepIndex: Math.max(0, Math.min(view.stepIndex, originalRecipe.steps.length - 1)),
      });
    }

    showToast(
      cleared > 0
        ? 'Original-Rezept wiederhergestellt · alter Timer zurückgesetzt'
        : 'Original-Rezept wiederhergestellt',
    );
  };

  const handleDeleteRecipe = async (recipe: Recipe) => {
    if (currentUser?.emailVerified && (canManageRecipes || recipe.ownerId === currentUser.id)) {
      try {
        await deleteRecipeFromCloud(recipe.id);
        setCloudRecipeCount((prev) => (prev && prev > 0 ? prev - 1 : 0));
      } catch {
        showToast('Löschen in der Datenbank fehlgeschlagen.');
        return;
      }
    } else {
      setHasUnpublishedRepoChanges(true);
    }
    setRecipes((prev) => prev.filter((r) => r.id !== recipe.id));
    setPersonalEditsByRecipe((prev) => {
      const next = { ...prev };
      delete next[recipe.id];
      return next;
    });
    setAdaptiveByRecipe((prev) => {
      const next = { ...prev };
      delete next[recipe.id];
      return next;
    });
    setView({ name: 'list' });
    showToast(`„${recipe.title}“ gelöscht`);
  };

  const handleImportRecipes = (incoming: Recipe[], mode: 'merge' | 'replace') => {
    setHasUnpublishedRepoChanges(true);
    if (mode === 'replace') {
      setRecipes(incoming);
      setPersonalEditsByRecipe({});
      setAdaptiveByRecipe({});
      setView({ name: 'list' });
      showToast(`${incoming.length} Rezept${incoming.length === 1 ? '' : 'e'} geladen`);
      return;
    }

    setRecipes((prev) => {
      const map = new Map(prev.map((r) => [r.id, r]));
      incoming.forEach((r) => map.set(r.id, r));
      return Array.from(map.values());
    });
    showToast(`${incoming.length} Rezept${incoming.length === 1 ? '' : 'e'} importiert`);
  };

  const handleResetDefaults = () => {
    setRecipes(STARTER_RECIPES);
    setHasUnpublishedRepoChanges(true);
    setPersonalEditsByRecipe({});
    setAdaptiveByRecipe({});
    setCompletedRepeats({});
    setView({ name: 'list' });
    showToast('Start-Rezepte wiederhergestellt');
  };

  const hasStickyTimerBar = timers.length > 0;
  const hasActiveFilter =
    Boolean(searchQuery.trim()) ||
    selectedSource !== null ||
    selectedCourse !== null ||
    selectedMethod !== null ||
    listScope !== 'all';

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1F1B16] flex flex-col">
      {/* Always-visible Sticky Timer Bar when at least one timer is active/paused/finished */}
      <StickyTimerBar
        timers={timers}
        getRemainingMs={getRemainingMs}
        onJumpToTimer={handleJumpToTimer}
        onPause={pauseTimer}
        onResume={handleResumeFromBar}
        onDismiss={resetTimer}
        onSilence={silenceTimer}
      />

      {/* Main Header with Hamburger Menu Icon top-left */}
      {view.name !== 'cook' && (
        <header className="border-b border-[#E2DDD3] bg-[#FAF8F5]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
            <div className="flex items-center gap-2 min-w-0 shrink-0">
              <button
                type="button"
                onClick={() => setNavDrawerOpen(true)}
                className="min-w-[44px] min-h-[44px] -ml-2 rounded-xl flex items-center justify-center text-[#1F1B16] hover:bg-[#F1EDE6] cursor-pointer transition-colors relative shrink-0"
                aria-label="Menü öffnen"
              >
                <Menu className="w-6 h-6" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setListScope('all');
                  setView({ name: 'list' });
                }}
                className="flex items-center gap-2.5 font-display text-xl sm:text-2xl font-semibold tracking-tight text-[#1F1B16] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <img
                  src={geschmackssacheLogo}
                  alt=""
                  aria-hidden="true"
                  className="w-8 h-8 rounded-lg object-cover border border-black/10 shrink-0"
                />
                <span>Geschmackssache</span>
              </button>
            </div>

            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#5C554C]">
              <button
                type="button"
                onClick={() => {
                  setListScope('all');
                  setView({ name: 'list' });
                }}
                className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  view.name === 'list' && listScope === 'all'
                    ? 'text-[#1F1B16] font-semibold'
                    : 'hover:text-[#1F1B16]'
                }`}
              >
                Rezepte
              </button>
              <button
                type="button"
                onClick={() => {
                  setListScope('favorites');
                  setView({ name: 'list' });
                }}
                className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  view.name === 'list' && listScope === 'favorites'
                    ? 'text-[#1F1B16] font-semibold'
                    : 'hover:text-[#1F1B16]'
                }`}
              >
                Favoriten
              </button>
              <button
                type="button"
                onClick={handleOpenFollowing}
                className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                  view.name === 'following'
                    ? 'text-[#1F1B16] font-semibold'
                    : 'hover:text-[#1F1B16]'
                }`}
              >
                Folge ich
                {unreadFollowingCount > 0 && (
                  <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-[#2D5A3D] text-white tabular-nums leading-none">
                    {unreadFollowingCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setView({ name: 'finder' });
                  window.scrollTo({ top: 0 });
                }}
                className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  view.name === 'finder'
                    ? 'text-[#1F1B16] font-semibold'
                    : 'hover:text-[#1F1B16]'
                }`}
              >
                Rezeptfinder
              </button>
              {canManageRecipes && (
                <>
                  <button
                    type="button"
                    onClick={() => setJsonModal({ open: true, tab: 'github' })}
                    className="hover:text-[#1F1B16] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    GitHub
                  </button>
                  <button
                    type="button"
                    onClick={() => setJsonModal({ open: true, tab: 'import' })}
                    className="hover:text-[#1F1B16] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Importieren
                  </button>
                  <button
                    type="button"
                    onClick={() => setJsonModal({ open: true, tab: 'export' })}
                    className="hover:text-[#1F1B16] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Exportieren
                  </button>
                </>
              )}
            </nav>

            {canCreateRecipe ? (
              <button
                type="button"
                onClick={() => {
                  setEditorMode('creator');
                  setEditingRecipe(null);
                  setEditorOpen(true);
                }}
                className="min-h-[42px] px-4 rounded-xl bg-[#2D5A3D] hover:bg-[#21442D] text-white text-sm font-semibold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span className="hidden sm:inline">Neues Rezept</span>
                <span className="sm:hidden">Neu</span>
              </button>
            ) : (
              <div className="w-[44px] shrink-0 hidden md:block" aria-hidden="true" />
            )}
          </div>
        </header>
      )}

      {/* Views */}
      {view.name === 'list' && (
        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-8 pb-12">
          {canManageRecipes && cloudRecipeCount === 0 && (
            <div className="mb-6 p-4 sm:p-5 rounded-2xl bg-[#EBF2ED] border border-[#C6DCCD] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="text-sm text-[#21442D] leading-relaxed">
                <strong>Deine Firebase-Rezeptdatenbank ist noch leer.</strong> Aktuell werden die
                lokalen Start-Rezepte angezeigt. Du kannst sie jetzt mit einem Klick dauerhaft in
                deiner Datenbank anlegen.
              </div>
              <button
                type="button"
                onClick={handleSeedStarterRecipes}
                disabled={seedingCloud}
                className="min-h-[42px] px-4 rounded-xl bg-[#2D5A3D] hover:bg-[#21442D] disabled:opacity-60 text-white text-sm font-semibold whitespace-nowrap cursor-pointer shrink-0 transition-colors"
              >
                {seedingCloud ? 'Übertrage...' : 'Start-Rezepte speichern'}
              </button>
            </div>
          )}
          {/* Editorial Intro + Search Toolbar */}
          <div className="mb-6 flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
            <div>
              {listScope === 'all' && (
                <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.16em] text-[#2D5A3D] mb-2">
                  Deine Küche · Deine Rezepte · Dein Geschmack
                </p>
              )}
              <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#1F1B16] leading-tight">
                {listScope === 'favorites'
                  ? 'Deine Favoriten'
                  : listScope === 'watchlist'
                    ? 'Deine Merkliste'
                    : listScope === 'cookbook'
                      ? 'Dein Kochbuch'
                      : 'Kochen ist Geschmackssache.'}
              </h1>
              <p className="text-base sm:text-lg text-[#5C554C] mt-2.5 max-w-[54ch]">
                {listScope === 'favorites'
                  ? 'Alle Rezepte, die du mit einem Herz markiert hast.'
                  : listScope === 'watchlist'
                    ? 'Rezepte, die du bald ausprobieren möchtest – gespeichert in deinem Konto.'
                    : listScope === 'cookbook'
                      ? 'Deine persönliche Sammlung – verfügbar auf allen deinen Geräten.'
                      : 'Finde Inspiration. Passe Rezepte an. Koche auf deine Art.'}
              </p>
            </div>

            <div className="w-full lg:w-[380px] shrink-0">
              <div className="relative">
                <Search className="w-5 h-5 text-[#5C554C] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Rezept, Zutat oder Tag suchen..."
                  aria-label="Rezept, Zutat oder Tag suchen"
                  className="w-full min-h-[50px] pl-12 pr-10 rounded-2xl bg-white border border-[#D4CEC3] text-base text-[#1F1B16] placeholder:text-[#8A8277]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="w-8 h-8 flex items-center justify-center rounded-lg text-[#5C554C] hover:bg-[#F1EDE6] absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                    aria-label="Suche löschen"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setView({ name: 'finder' });
                  window.scrollTo({ top: 0 });
                }}
                className="mt-2 ml-1 text-xs font-medium text-[#2D5A3D] hover:underline cursor-pointer"
              >
                Zutaten-Suche im Rezeptfinder öffnen
              </button>
            </div>
          </div>

          {/* Count + Discreet Active Filter Chips + Admin JSON Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6 pb-4 border-b border-[#E2DDD3]">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-sm font-medium text-[#5C554C] tabular-nums">
                {filteredRecipes.length}{' '}
                {filteredRecipes.length === 1 ? 'Rezept' : 'Rezepte'}
                {searchQuery ? ` für „${searchQuery}“` : ''}
              </span>

              {listScope === 'favorites' && (
                <button
                  type="button"
                  onClick={() => setListScope('all')}
                  className="min-h-[30px] px-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#FEE2E2] transition-colors"
                >
                  <Heart className="w-3 h-3 fill-[#B91C1C]" />
                  Favoriten
                  <X className="w-3.5 h-3.5" />
                </button>
              )}

              {listScope === 'watchlist' && (
                <button
                  type="button"
                  onClick={() => setListScope('all')}
                  className="min-h-[30px] px-2.5 rounded-lg bg-[#EBF2ED] border border-[#C6DCCD] text-[#21442D] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#DAE8DE] transition-colors"
                >
                  <Bookmark className="w-3 h-3 fill-[#2D5A3D] text-[#2D5A3D]" />
                  Merkliste
                  <X className="w-3.5 h-3.5" />
                </button>
              )}

              {listScope === 'cookbook' && (
                <button
                  type="button"
                  onClick={() => setListScope('all')}
                  className="min-h-[30px] px-2.5 rounded-lg bg-[#EBF2ED] border border-[#C6DCCD] text-[#21442D] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#DAE8DE] transition-colors"
                >
                  <BookMarked className="w-3 h-3 text-[#2D5A3D]" />
                  Mein Kochbuch
                  <X className="w-3.5 h-3.5" />
                </button>
              )}

              {selectedSource && (
                <button
                  type="button"
                  onClick={() => setSelectedSource(null)}
                  className="min-h-[30px] px-2.5 rounded-lg bg-[#EBF2ED] border border-[#C6DCCD] text-[#21442D] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#DAE8DE] transition-colors"
                >
                  {SOURCE_TYPE_META[selectedSource].label}
                  <X className="w-3.5 h-3.5" />
                </button>
              )}

              {selectedCourse && (
                <button
                  type="button"
                  onClick={() => setSelectedCourse(null)}
                  className="min-h-[30px] px-2.5 rounded-lg bg-[#EBF2ED] border border-[#C6DCCD] text-[#21442D] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#DAE8DE] transition-colors"
                >
                  {COURSE_META[selectedCourse].label}
                  <X className="w-3.5 h-3.5" />
                </button>
              )}

              {selectedMethod && (
                <button
                  type="button"
                  onClick={() => setSelectedMethod(null)}
                  className="min-h-[30px] px-2.5 rounded-lg bg-[#EBF2ED] border border-[#C6DCCD] text-[#21442D] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#DAE8DE] transition-colors"
                >
                  {COOKING_METHOD_META[selectedMethod].label}
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {canManageRecipes && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setJsonModal({ open: true, tab: 'github' })}
                  className="min-h-[42px] px-3.5 rounded-xl bg-[#EBF2ED] border border-[#C6DCCD] hover:bg-[#DAE8DE] text-[#21442D] text-sm font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap transition-colors"
                >
                  <GitBranch className="w-4 h-4" />
                  GitHub-Sync
                </button>
                <button
                  type="button"
                  onClick={() => setJsonModal({ open: true, tab: 'import' })}
                  className="min-h-[42px] px-3.5 rounded-xl bg-white border border-[#E2DDD3] hover:bg-[#F1EDE6] text-[#1F1B16] text-sm font-medium flex items-center gap-2 cursor-pointer whitespace-nowrap transition-colors"
                >
                  <Upload className="w-4 h-4 text-[#5C554C]" />
                  JSON importieren
                </button>
                <button
                  type="button"
                  onClick={() => setJsonModal({ open: true, tab: 'export' })}
                  className="min-h-[42px] px-3.5 rounded-xl bg-white border border-[#E2DDD3] hover:bg-[#F1EDE6] text-[#1F1B16] text-sm font-medium flex items-center gap-2 cursor-pointer whitespace-nowrap transition-colors"
                >
                  <Download className="w-4 h-4 text-[#5C554C]" />
                  JSON exportieren
                </button>
              </div>
            )}
          </div>

          {/* Recipe Grid */}
          {filteredRecipes.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {filteredRecipes.map((recipe) => {
                const orig = recipes.find((r) => r.id === recipe.id);
                const hasEdit = Boolean(personalEditsByRecipe[recipe.id]);
                const hasAdapt = Boolean(
                  orig &&
                    applyAdaptiveSelection(
                      personalEditsByRecipe[recipe.id] ?? orig,
                      adaptiveByRecipe[recipe.id],
                      preferences,
                    ).isAdapted,
                );
                return (
                  <RecipeCard
                    key={recipe.id}
                    recipe={recipe}
                    stats={getStats(recipe.id)}
                    activeTimers={timers.filter((t) => t.recipeId === recipe.id)}
                    isCustomized={hasEdit || hasAdapt}
                    onOpen={() => handleOpenRecipe(recipe.id)}
                    onToggleLike={() => handleToggleLike(recipe.id)}
                  />
                );
              })}
            </div>
          ) : (
            <div className="bg-white rounded-3xl border border-[#E2DDD3] p-12 text-center">
              {listScope === 'favorites' && favoritesCount === 0 ? (
                <>
                  <Heart className="w-10 h-10 text-[#C8C0B4] mx-auto mb-3" />
                  <p className="font-display text-2xl font-semibold text-[#1F1B16]">
                    Noch keine Favoriten markiert
                  </p>
                  <p className="text-sm text-[#5C554C] mt-2">
                    Tippe bei einem Rezept auf das Herz-Symbol, um es hier schnell wiederzufinden.
                  </p>
                  <button
                    type="button"
                    onClick={() => setListScope('all')}
                    className="mt-5 min-h-[46px] px-5 rounded-xl bg-[#2D5A3D] hover:bg-[#21442D] text-sm font-semibold text-white cursor-pointer"
                  >
                    Alle Rezepte anzeigen
                  </button>
                </>
              ) : (listScope === 'watchlist' && watchlistCount === 0) ||
                (listScope === 'cookbook' && cookbookCount === 0) ? (
                <>
                  {listScope === 'watchlist' ? (
                    <Bookmark className="w-10 h-10 text-[#C8C0B4] mx-auto mb-3" />
                  ) : (
                    <BookMarked className="w-10 h-10 text-[#C8C0B4] mx-auto mb-3" />
                  )}
                  <p className="font-display text-2xl font-semibold text-[#1F1B16]">
                    {!currentUser?.id
                      ? 'Bitte melde dich an'
                      : listScope === 'watchlist'
                        ? 'Deine Merkliste ist noch leer'
                        : 'Dein Kochbuch ist noch leer'}
                  </p>
                  <p className="text-sm text-[#5C554C] mt-2 max-w-md mx-auto">
                    {!currentUser?.id
                      ? 'Merkliste und Kochbuch werden ausschließlich in deinem Benutzerkonto gespeichert – so hast du sie auf jedem Gerät dabei.'
                      : listScope === 'watchlist'
                        ? 'Tippe bei einem Rezept auf „Merkliste“, um es dir für später vorzumerken.'
                        : 'Tippe bei einem Rezept auf „In mein Kochbuch“, um es dauerhaft in deiner Sammlung abzulegen.'}
                  </p>
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                    {!currentUser?.id && (
                      <button
                        type="button"
                        onClick={() => setAccountModalOpen(true)}
                        className="min-h-[46px] px-5 rounded-xl bg-[#2D5A3D] hover:bg-[#21442D] text-sm font-semibold text-white cursor-pointer"
                      >
                        Anmelden / Konto
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setListScope('all')}
                      className="min-h-[46px] px-5 rounded-xl bg-[#F1EDE6] hover:bg-[#E2DDD3] text-sm font-semibold text-[#1F1B16] cursor-pointer"
                    >
                      Alle Rezepte anzeigen
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className="font-display text-2xl font-semibold text-[#1F1B16]">
                    Kein Rezept gefunden
                  </p>
                  <p className="text-sm text-[#5C554C] mt-2">
                    {hasActiveFilter
                      ? 'Versuche einen anderen Suchbegriff oder hebe die Filterauswahl auf.'
                      : 'Aktuell sind keine Rezepte vorhanden.'}
                  </p>
                  {hasActiveFilter && (
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      className="mt-5 min-h-[46px] px-5 rounded-xl bg-[#F1EDE6] hover:bg-[#E2DDD3] text-sm font-semibold text-[#1F1B16] cursor-pointer"
                    >
                      Filter zurücksetzen
                    </button>
                  )}
                </>
              )}
            </div>
          )}

          {/* Editorial Background Teaser (Start page only) */}
          {listScope === 'all' && (
            <section
              aria-labelledby="about-geschmackssache-title"
              className="mt-14 pt-12 border-t border-[#E2DDD3]"
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
                <div className="lg:col-span-6">
                  <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.16em] text-[#2D5A3D] mb-2">
                    Die Idee dahinter
                  </p>
                  <h2
                    id="about-geschmackssache-title"
                    className="font-display text-3xl sm:text-4xl font-semibold text-[#1F1B16] leading-tight"
                  >
                    Was steckt hinter Geschmackssache?
                  </h2>
                  <p className="text-base text-[#5C554C] leading-relaxed mt-4 max-w-[50ch]">
                    Jeder Mensch hat seine eigenen Vorlieben, wenn es ums Kochen und Essen geht.
                    Daher haben wir die App so konzipiert, dass sie möglichst individuell anpassbar
                    ist.
                  </p>
                </div>

                <div className="lg:col-span-6 pt-4 border-t border-[#E2DDD3] lg:border-t-0 lg:pt-2 space-y-5">
                  <div>
                    <h3 className="font-display text-xl sm:text-2xl font-semibold text-[#1F1B16]">
                      Die Rezepte sind nur der Anfang
                    </h3>
                    <p className="text-sm sm:text-base text-[#5C554C] leading-relaxed mt-2">
                      Dir gefällt ein Rezept? Super. Aber was ist, wenn du etwas ändern möchtest?
                      Kein Problem. Jedes Rezept kannst du nach deinen Vorlieben anpassen: Zutaten,
                      Mengen, Zeiten, Arbeitsschritte – du hast die volle Kontrolle. Und wenn gar
                      nichts mehr geht, kannst du immer zum Original-Rezept wechseln.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setView({ name: 'about' });
                      window.scrollTo({ top: 0 });
                    }}
                    className="min-h-[44px] px-5 rounded-xl bg-white border border-[#D4CEC3] hover:bg-[#F1EDE6] text-sm font-semibold text-[#1F1B16] inline-flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    Mehr Informationen
                  </button>
                </div>
              </div>
            </section>
          )}
        </main>
      )}

      {view.name === 'finder' && (
        <RecipeFinder
          recipes={effectiveRecipes}
          watchlistIds={watchlistSet}
          cookbookIds={cookbookSet}
          isSignedIn={Boolean(currentUser?.id)}
          getStats={getStats}
          getActiveTimersForRecipe={(recipeId) =>
            timers.filter((t) => t.recipeId === recipeId)
          }
          isCustomized={(recipeId) => {
            const orig = recipes.find((r) => r.id === recipeId);
            const hasEdit = Boolean(personalEditsByRecipe[recipeId]);
            const hasAdapt = Boolean(
              orig &&
                applyAdaptiveSelection(
                  personalEditsByRecipe[recipeId] ?? orig,
                  adaptiveByRecipe[recipeId],
                  preferences,
                ).isAdapted,
            );
            return hasEdit || hasAdapt;
          }}
          onBack={() => setView({ name: 'list' })}
          onOpenAccount={() => setAccountModalOpen(true)}
          onOpenRecipe={handleOpenRecipe}
          onToggleLike={handleToggleLike}
        />
      )}

      {view.name === 'detail' &&
        activeRecipe &&
        activePersonalBase &&
        effectiveActiveRecipe &&
        activeAdaptive && (
          <main className="flex-1">
            <RecipeDetail
              recipe={effectiveActiveRecipe}
              servings={getServings(activeRecipe)}
              onChangeServings={(next) => setServings(activeRecipe.id, next)}
              checkedIngredients={getCheckedSet(activeRecipe.id)}
              onToggleIngredient={(idx) => toggleIngredient(activeRecipe.id, idx)}
              onBack={() => setView({ name: 'list' })}
              onStartCookMode={(stepIdx) => {
                setView({ name: 'cook', recipeId: activeRecipe.id, stepIndex: stepIdx });
                window.scrollTo({ top: 0 });
              }}
              onStartWithQuestions={() => {
                setAssistantMode('start');
                setAssistantOpen(true);
              }}
              canEditRecipe={Boolean(
                canManageRecipes ||
                  (currentUser?.emailVerified && activeRecipe.ownerId === currentUser.id),
              )}
              canModerateVisibility={canManageRecipes}
              onChangeVisibility={(nextVis) => handleChangeRecipeVisibility(activeRecipe, nextVis)}
              onEdit={() => {
                setEditorMode('creator');
                setEditingRecipe(activeRecipe);
                setEditorOpen(true);
              }}
              onDelete={() => handleDeleteRecipe(activeRecipe)}
              comments={commentsByRecipe[activeRecipe.id] ?? []}
              publicNotes={publicNotesByRecipe[activeRecipe.id] ?? []}
              publicNotesLoading={publicNotesLoading}
              publicDisplayName={currentUser?.publicDisplayName || 'Anonym'}
              currentUserId={currentUser?.id ?? null}
              isAdmin={canManageRecipes}
              notesSignedIn={Boolean(currentUser?.id)}
              notesEmailVerified={Boolean(currentUser?.emailVerified)}
              notesLoading={notesLoading}
              onOpenAccount={() => setAccountModalOpen(true)}
              onAddComment={(text, isPublic) => {
                void handleAddComment(activeRecipe.id, text, isPublic);
              }}
              onUpdateComment={(comment, text) => {
                void handleUpdateComment(activeRecipe.id, comment, text);
              }}
              onDeleteComment={(comment) => {
                void handleDeleteComment(activeRecipe.id, comment);
              }}
              onToggleCommentVisibility={(comment, nextIsPublic) => {
                void handleToggleCommentVisibility(activeRecipe.id, comment, nextIsPublic);
              }}
              onToggleHidePublicNote={(noteId, nextStatus) => {
                void handleToggleHidePublicNote(activeRecipe.id, noteId, nextStatus);
              }}
              communityChanges={changesByRecipe[activeRecipe.id] ?? []}
              changesLoading={changesLoading}
              onAddCommunityChange={(draft) => handleAddCommunityChange(activeRecipe.id, draft)}
              onDeleteCommunityChange={(changeId) =>
                handleDeleteCommunityChange(activeRecipe.id, changeId)
              }
              onToggleHideCommunityChange={(changeId, nextStatus) =>
                handleToggleHideCommunityChange(activeRecipe.id, changeId, nextStatus)
              }
              stats={getStats(activeRecipe.id)}
              onToggleLike={() => handleToggleLike(activeRecipe.id)}
              ratingSummary={ratingSummaryByRecipe[activeRecipe.id] ?? EMPTY_RATING_SUMMARY}
              ratingLoading={ratingLoading}
              ratingSaving={ratingSaving}
              onRateDual={(category, val) => {
                void handleRateDual(activeRecipe.id, category, val);
              }}
              cookedSummary={{
                count: cookedSummaryByRecipe[activeRecipe.id]?.count ?? 0,
                cookedByMe: Boolean(
                  cookedSummaryByRecipe[activeRecipe.id]?.cookedByMe ||
                    myCookedCounts[activeRecipe.id],
                ),
                myCookedCount:
                  myCookedCounts[activeRecipe.id] ??
                  cookedSummaryByRecipe[activeRecipe.id]?.myCookedCount ??
                  0,
              }}
              onOpenAuthorProfile={handleOpenProfile}
              isWatchlisted={watchlistSet.has(activeRecipe.id)}
              onToggleWatchlist={() => {
                void handleToggleWatchlist(activeRecipe.id);
              }}
              inCookbook={cookbookSet.has(activeRecipe.id)}
              onToggleCookbook={() => {
                void handleToggleCookbook(activeRecipe.id);
              }}
              onShare={() => {
                void handleShareRecipe(activeRecipe);
              }}
              getTimerForStep={getTimerForStep}
              getRemainingMs={getRemainingMs}
              hasAssistant={activeAdaptive.hasAssistant}
              isAdapted={activeAdaptive.isAdapted}
              adaptiveSummary={activeAdaptive.summaryLabel}
              onOpenAssistant={() => {
                setAssistantMode('configure');
                setAssistantOpen(true);
              }}
              onResetAdaptive={() => handleResetAdaptive(activePersonalBase)}
              hasPersonalEdit={activeHasPersonalEdit}
              onEditPersonal={() => {
                setEditorMode('personal');
                setEditingRecipe(activePersonalBase);
                setEditorOpen(true);
              }}
              onRestoreOriginal={() => handleRestoreOriginalRecipe(activeRecipe)}
            />
          </main>
        )}

      {view.name === 'cook' && activeRecipe && effectiveActiveRecipe && activeAdaptive && (
        <CookMode
          recipe={effectiveActiveRecipe}
          stepIndex={view.stepIndex}
          onChangeStep={(nextIdx) => {
            setView({ name: 'cook', recipeId: activeRecipe.id, stepIndex: nextIdx });
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onExit={() => {
            setView({ name: 'detail', recipeId: activeRecipe.id });
            window.scrollTo({ top: 0 });
          }}
          onOpenIngredients={() => setIngredientsOpen(true)}
          getTimerForStep={getTimerForStep}
          getRemainingMs={getRemainingMs}
          onStartTimer={startOrResumeTimer}
          onPauseTimer={pauseTimer}
          onResetTimer={resetTimer}
          onSilenceTimer={silenceTimer}
          completedRepeats={completedRepeats}
          onToggleRepeat={toggleRepeatRound}
          hasStickyTimerBar={hasStickyTimerBar}
          hasAssistant={activeAdaptive.hasAssistant}
          isAdapted={activeAdaptive.isAdapted}
          adaptiveSummary={activeAdaptive.summaryLabel}
          onOpenAssistant={() => {
            setAssistantMode('configure');
            setAssistantOpen(true);
          }}
          onResetAdaptive={() =>
            handleResetAdaptive(activePersonalBase ?? activeRecipe)
          }
          existingRating={ratingSummaryByRecipe[activeRecipe.id]?.myRating ?? null}
          isSignedIn={Boolean(currentUser?.id)}
          isEmailVerified={Boolean(currentUser?.emailVerified)}
          onOpenAccount={() => setAccountModalOpen(true)}
          onSubmitCookFeedback={(payload) => handleSubmitCookFeedback(activeRecipe.id, payload)}
        />
      )}

      {view.name === 'following' && (
        <FollowingFeedView
          isSignedIn={Boolean(currentUser?.id)}
          isEmailVerified={Boolean(currentUser?.emailVerified)}
          currentUid={currentUser?.id ?? null}
          followingIds={followingIds}
          feedRecipes={followingFeedRecipes}
          previousSeenAtIso={previousFeedSeenAtIso}
          discoverProfiles={discoverProfiles}
          discoverLoading={discoverLoading}
          followBusyUid={followBusyUid}
          getStats={getStats}
          getActiveTimersForRecipe={(recipeId) => timers.filter((t) => t.recipeId === recipeId)}
          isCustomized={(recipeId) => {
            const orig = recipes.find((r) => r.id === recipeId);
            const hasEdit = Boolean(personalEditsByRecipe[recipeId]);
            const hasAdapt = Boolean(
              orig &&
                applyAdaptiveSelection(
                  personalEditsByRecipe[recipeId] ?? orig,
                  adaptiveByRecipe[recipeId],
                  preferences,
                ).isAdapted,
            );
            return hasEdit || hasAdapt;
          }}
          onBack={() => setView({ name: 'list' })}
          onOpenRecipe={handleOpenRecipe}
          onToggleLike={handleToggleLike}
          onOpenProfile={handleOpenProfile}
          onToggleFollow={(uid) => {
            void handleToggleFollow(uid);
          }}
          onOpenAccount={() => setAccountModalOpen(true)}
        />
      )}

      {view.name === 'profile' && (
        <ProfileView
          profile={viewedProfile}
          isLoading={profileLoading}
          isOwnProfile={Boolean(currentUser?.id && currentUser.id === view.uid)}
          isFollowing={followingSet.has(view.uid)}
          followBusy={followBusyUid === view.uid}
          recipes={effectiveRecipes.filter((r) => r.ownerId === view.uid)}
          getStats={getStats}
          getActiveTimersForRecipe={(recipeId) => timers.filter((t) => t.recipeId === recipeId)}
          isCustomized={(recipeId) => {
            const orig = recipes.find((r) => r.id === recipeId);
            const hasEdit = Boolean(personalEditsByRecipe[recipeId]);
            const hasAdapt = Boolean(
              orig &&
                applyAdaptiveSelection(
                  personalEditsByRecipe[recipeId] ?? orig,
                  adaptiveByRecipe[recipeId],
                  preferences,
                ).isAdapted,
            );
            return hasEdit || hasAdapt;
          }}
          onBack={() => setView({ name: 'list' })}
          onOpenRecipe={handleOpenRecipe}
          onToggleLike={handleToggleLike}
          onToggleFollow={() => {
            void handleToggleFollow(view.uid);
          }}
          onShareProfile={() => {
            if (viewedProfile) {
              void handleShareProfile(viewedProfile);
            }
          }}
          onOpenAccount={() => setAccountModalOpen(true)}
        />
      )}

      {view.name === 'about' && (
        <AboutView
          onBack={() => {
            setView({ name: 'list' });
            window.scrollTo({ top: 0 });
          }}
          onOpenFinder={() => {
            setView({ name: 'finder' });
            window.scrollTo({ top: 0 });
          }}
        />
      )}

      {/* Quiet Footer */}
      {view.name !== 'cook' && (
        <footer className="mt-auto border-t border-[#E2DDD3] bg-[#FAF8F5] print:hidden">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 flex flex-col items-start sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4 text-xs text-[#6B6257]">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src={geschmackssacheLogo}
                alt=""
                aria-hidden="true"
                className="w-6 h-6 rounded-md object-cover border border-black/10 shrink-0"
              />
              <div className="min-w-0">
                <span className="font-semibold text-[#1F1B16] block leading-tight">
                  Geschmackssache
                </span>
                <span className="block text-[10px] uppercase tracking-[0.12em] text-[#6B6257] mt-0.5 truncate">
                  Deine Küche · Deine Rezepte · Dein Geschmack
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 -ml-2.5 sm:ml-0 sm:gap-3 sm:shrink-0">
              {canManageRecipes && (
                <span className="text-xs text-[#6B6257] hidden sm:inline">Admin-Konto aktiv</span>
              )}
              <button
                type="button"
                onClick={() => {
                  setView({ name: 'about' });
                  window.scrollTo({ top: 0 });
                }}
                className="min-h-[36px] px-2.5 rounded-lg text-xs text-[#6B6257] hover:text-[#1F1B16] hover:bg-[#F1EDE6] transition-colors cursor-pointer whitespace-nowrap"
              >
                Was ist Geschmackssache?
              </button>
              <button
                type="button"
                onClick={() => setDisclaimerOpen(true)}
                className="min-h-[36px] px-2.5 rounded-lg text-xs text-[#6B6257] hover:text-[#1F1B16] hover:bg-[#F1EDE6] transition-colors cursor-pointer whitespace-nowrap"
              >
                Hinweis zu KI
              </button>
            </div>
          </div>
        </footer>
      )}

      {/* Left-Side Slide-Over Navigation Drawer */}
      <NavigationDrawer
        open={navDrawerOpen}
        onClose={() => setNavDrawerOpen(false)}
        activeView={view.name}
        scope={listScope}
        onSelectScope={(nextScope) => {
          setListScope(nextScope);
          setSelectedSource(null);
          setSelectedCourse(null);
          setSelectedMethod(null);
          setView({ name: 'list' });
        }}
        onOpenFinder={() => {
          setView({ name: 'finder' });
          window.scrollTo({ top: 0 });
        }}
        onOpenFollowing={handleOpenFollowing}
        unreadFollowingCount={unreadFollowingCount}
        totalCount={recipes.length}
        favoritesCount={favoritesCount}
        watchlistCount={watchlistCount}
        cookbookCount={cookbookCount}
        filteredCount={filteredRecipes.length}
        selectedSource={selectedSource}
        onSelectSource={(src) => {
          setSelectedSource(src);
          setView({ name: 'list' });
          window.scrollTo({ top: 0 });
        }}
        sourceCounts={sourceCounts}
        selectedCourse={selectedCourse}
        onSelectCourse={(c) => {
          setSelectedCourse(c);
          setView({ name: 'list' });
          window.scrollTo({ top: 0 });
        }}
        courseCounts={courseCounts}
        selectedMethod={selectedMethod}
        onSelectMethod={(m) => {
          setSelectedMethod(m);
          setView({ name: 'list' });
          window.scrollTo({ top: 0 });
        }}
        methodCounts={methodCounts}
        onResetFilters={resetAllFilters}
        onOpenPreferences={() => setPreferencesOpen(true)}
        enabledEquipmentCount={countEnabledEquipment(preferences)}
        totalEquipmentCount={EQUIPMENT_OPTIONS.length}
        onOpenAccount={() => setAccountModalOpen(true)}
        onOpenAbout={() => {
          setView({ name: 'about' });
          window.scrollTo({ top: 0 });
        }}
        onOpenLegal={(tab) => setLegalModal({ open: true, tab })}
      />

      {/* Kitchen Equipment & Preferences Modal */}
      <PreferencesModal
        open={preferencesOpen}
        preferences={preferences}
        onClose={() => setPreferencesOpen(false)}
        onSave={handleSavePreferences}
      />

      {/* Prepared Account / Login Modal */}
      <AccountModal
        open={accountModalOpen}
        onClose={() => setAccountModalOpen(false)}
        onOpenOwnProfile={handleOpenProfile}
      />

      {/* Ingredients Drawer (in Cook Mode – uses adapted ingredients) */}
      {activeRecipe && effectiveActiveRecipe && (
        <IngredientsDrawer
          open={ingredientsOpen}
          onClose={() => setIngredientsOpen(false)}
          recipe={effectiveActiveRecipe}
          servings={getServings(activeRecipe)}
          onChangeServings={(next) => setServings(activeRecipe.id, next)}
          checkedIndices={getCheckedSet(activeRecipe.id)}
          onToggleIngredient={(idx) => toggleIngredient(activeRecipe.id, idx)}
          onResetChecks={() => resetIngredientChecks(activeRecipe.id)}
        />
      )}

      {/* Dynamic Recipe Assistant / Pre-Cook Start Modal */}
      {activeRecipe && activePersonalBase && activeAdaptive && (
        <RecipeAssistantModal
          open={assistantOpen}
          mode={assistantMode}
          recipe={activePersonalBase}
          servings={getServings(activeRecipe)}
          currentSelection={activeAdaptive.selection}
          preferences={preferences}
          onClose={() => setAssistantOpen(false)}
          onApply={(nextSel) => {
            handleApplyAdaptive(activePersonalBase, nextSel);
            if (assistantMode === 'start') {
              setView({ name: 'cook', recipeId: activeRecipe.id, stepIndex: 0 });
              window.scrollTo({ top: 0 });
            }
          }}
          onReset={() => handleResetAdaptive(activePersonalBase)}
          onOpenPreferences={() => setPreferencesOpen(true)}
          onSaveAsVariant={(adapted, label) =>
            handleSaveAdaptiveVariant(activePersonalBase, adapted, label)
          }
        />
      )}

      {/* Recipe Editor Modal (creator mode for verified users/admins, personal mode for local overrides) */}
      {(editorMode === 'personal' || canCreateRecipe) && (
        <RecipeEditorModal
          open={editorOpen}
          mode={editorMode}
          canPublishPublic={canManageRecipes}
          canShareAnonymously={Boolean(currentUser?.id && currentUser.emailVerified)}
          initialRecipe={editingRecipe}
          existingIds={recipes.map((r) => r.id)}
          onClose={() => {
            setEditorOpen(false);
            setEditingRecipe(null);
          }}
          onSave={(saved, options) => {
            if (editorMode === 'personal' && activeRecipe) {
              handleSavePersonalEdit(activeRecipe, saved, options);
            } else {
              void handleSaveRecipe(saved);
            }
          }}
        />
      )}

      {/* JSON Import / Export Modal (only reachable for verified admin accounts) */}
      {canManageRecipes && (
        <JsonImportExportModal
          open={jsonModal.open}
          initialTab={jsonModal.tab}
          recipes={recipes}
          onClose={() => setJsonModal((prev) => ({ ...prev, open: false }))}
          onImport={handleImportRecipes}
          onResetDefaults={handleResetDefaults}
          onReloadFromRepo={() => reloadRecipesFromRepo(true)}
          hasUnpublishedChanges={hasUnpublishedRepoChanges}
          onCommittedToRepo={() => setHasUnpublishedRepoChanges(false)}
        />
      )}

      {/* AI Transparency Disclaimer Modal */}
      <AiDisclaimerModal open={disclaimerOpen} onClose={() => setDisclaimerOpen(false)} />

      {/* Impressum & Datenschutzerklärung Modal */}
      <LegalModal
        open={legalModal.open}
        tab={legalModal.tab}
        onChangeTab={(tab) => setLegalModal((prev) => ({ ...prev, tab }))}
        onClose={() => setLegalModal((prev) => ({ ...prev, open: false }))}
      />

      {/* Quiet Toast Feedback */}
      {toast && (
        <div
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[60] px-5 py-3 rounded-2xl bg-[#1F1B16] text-white text-sm font-medium shadow-xl flex items-center gap-2 whitespace-nowrap pointer-events-none"
          role="status"
          aria-live="polite"
        >
          <Check className="w-4 h-4 text-[#86EFAC]" />
          {toast}
        </div>
      )}
    </div>
  );
}
