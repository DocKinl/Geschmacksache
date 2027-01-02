import { useState, useMemo } from 'react';
import {
  Search,
  Plus,
  Minus,
  X,
  RotateCcw,
  ArrowLeft,
  Bookmark,
  BookOpen,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  ActiveTimer,
  CookingMethod,
  Recipe,
  RecipeCourse,
  RecipeSourceType,
  RecipeStats,
} from '../types/recipe';
import { RecipeCard } from './RecipeCard';
import {
  ALL_COOKING_METHODS,
  COOKING_METHOD_META,
  CORE_COURSES,
  COURSE_META,
  SOURCE_TYPE_META,
  SOURCE_TYPE_ORDER,
  evaluateRecipeFinderMatch,
  getEffectiveSourceType,
  getRecipeTimeBreakdown,
  ingredientMatchesTerm,
} from '../utils/recipeHelpers';

interface RecipeFinderProps {
  recipes: Recipe[];
  watchlistIds: Set<string>;
  cookbookIds: Set<string>;
  isSignedIn: boolean;
  getStats: (recipeId: string) => RecipeStats;
  getActiveTimersForRecipe: (recipeId: string) => ActiveTimer[];
  isCustomized: (recipeId: string) => boolean;
  onBack: () => void;
  onOpenAccount: () => void;
  onOpenRecipe: (recipeId: string) => void;
  onToggleLike: (recipeId: string) => void;
}

const MAX_ACTIVE_OPTIONS: { label: string; value: number | null }[] = [
  { label: 'Beliebig', value: null },
  { label: '≤ 15 Min.', value: 15 * 60 },
  { label: '≤ 30 Min.', value: 30 * 60 },
  { label: '≤ 60 Min.', value: 60 * 60 },
];

export function RecipeFinder({
  recipes,
  watchlistIds,
  cookbookIds,
  isSignedIn,
  getStats,
  getActiveTimersForRecipe,
  isCustomized,
  onBack,
  onOpenAccount,
  onOpenRecipe,
  onToggleLike,
}: RecipeFinderProps) {
  const [query, setQuery] = useState('');
  const [includeInput, setIncludeInput] = useState('');
  const [includeTerms, setIncludeTerms] = useState<string[]>([]);
  const [excludeInput, setExcludeInput] = useState('');
  const [excludeTerms, setExcludeTerms] = useState<string[]>([]);
  const [maxActiveSec, setMaxActiveSec] = useState<number | null>(null);
  const [selectedSource, setSelectedSource] = useState<RecipeSourceType | null>(null);
  const [selectedCourse, setSelectedCourse] = useState<RecipeCourse | null>(null);
  const [selectedMethod, setSelectedMethod] = useState<CookingMethod | null>(null);
  const [selectedKeywords, setSelectedKeywords] = useState<string[]>([]);
  const [onlyWatchlist, setOnlyWatchlist] = useState(false);
  const [onlyCookbook, setOnlyCookbook] = useState(false);
  const [mobileOptionsOpen, setMobileOptionsOpen] = useState(false);

  const watchlistCount = useMemo(
    () => recipes.filter((r) => watchlistIds.has(r.id)).length,
    [recipes, watchlistIds],
  );
  const cookbookCount = useMemo(
    () => recipes.filter((r) => cookbookIds.has(r.id)).length,
    [recipes, cookbookIds],
  );

  // Collect all unique keywords across recipes (moved from sidebar into Rezeptfinder)
  const allKeywords = useMemo(() => {
    const map = new Map<string, string>();
    recipes.forEach((r) => {
      (r.keywords ?? []).forEach((kw) => {
        const trimmed = kw.trim();
        if (!trimmed) return;
        const lower = trimmed.toLowerCase();
        if (!map.has(lower)) map.set(lower, trimmed);
      });
    });
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'de'));
  }, [recipes]);

  // Suggest common ingredients from existing recipes for one-tap filtering
  const suggestedIngredients = useMemo(() => {
    const counts = new Map<string, { label: string; count: number }>();
    recipes.forEach((r) => {
      const seenInRecipe = new Set<string>();
      r.ingredients.forEach((ing) => {
        const clean = ing.name.split('(')[0].trim();
        if (!clean || clean.includes('/')) return;
        const lower = clean.toLowerCase();
        if (seenInRecipe.has(lower)) return;
        seenInRecipe.add(lower);
        const prev = counts.get(lower);
        counts.set(lower, { label: prev?.label ?? clean, count: (prev?.count ?? 0) + 1 });
      });
    });
    return Array.from(counts.values())
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'de'))
      .slice(0, 10)
      .map((item) => item.label);
  }, [recipes]);

  const sourceHasRestaurant = useMemo(
    () => recipes.some((r) => getEffectiveSourceType(r) === 'restaurant'),
    [recipes],
  );

  const visibleSources = SOURCE_TYPE_ORDER.filter(
    (st) => st !== 'restaurant' || sourceHasRestaurant || selectedSource === 'restaurant',
  );

  const visibleCourses = useMemo(() => {
    const extra = new Set<RecipeCourse>();
    recipes.forEach((r) => {
      if (r.course && !CORE_COURSES.includes(r.course)) extra.add(r.course);
    });
    return [...CORE_COURSES, ...Array.from(extra)];
  }, [recipes]);

  const commitIncludeTerm = (raw?: string) => {
    const source = raw ?? includeInput;
    const parts = source
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    setIncludeTerms((prev) => {
      const seen = new Set(prev.map((p) => p.toLowerCase()));
      const next = [...prev];
      parts.forEach((part) => {
        if (!seen.has(part.toLowerCase())) {
          seen.add(part.toLowerCase());
          next.push(part);
        }
      });
      return next;
    });
    if (raw === undefined) setIncludeInput('');
  };

  const commitExcludeTerm = () => {
    const parts = excludeInput
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    setExcludeTerms((prev) => {
      const seen = new Set(prev.map((p) => p.toLowerCase()));
      const next = [...prev];
      parts.forEach((part) => {
        if (!seen.has(part.toLowerCase())) {
          seen.add(part.toLowerCase());
          next.push(part);
        }
      });
      return next;
    });
    setExcludeInput('');
  };

  const toggleKeyword = (kw: string) => {
    setSelectedKeywords((prev) => {
      const exists = prev.some((k) => k.toLowerCase() === kw.toLowerCase());
      return exists
        ? prev.filter((k) => k.toLowerCase() !== kw.toLowerCase())
        : [...prev, kw];
    });
  };

  const activeWatchlist = isSignedIn && onlyWatchlist;
  const activeCookbook = isSignedIn && onlyCookbook;

  const advancedFilterCount =
    (maxActiveSec !== null ? 1 : 0) +
    (selectedSource !== null ? 1 : 0) +
    (selectedCourse !== null ? 1 : 0) +
    (selectedMethod !== null ? 1 : 0) +
    (activeWatchlist ? 1 : 0) +
    (activeCookbook ? 1 : 0) +
    selectedKeywords.length;

  const hasAnyFilter =
    Boolean(query.trim()) ||
    includeTerms.length > 0 ||
    excludeTerms.length > 0 ||
    maxActiveSec !== null ||
    selectedSource !== null ||
    selectedCourse !== null ||
    selectedMethod !== null ||
    selectedKeywords.length > 0 ||
    activeWatchlist ||
    activeCookbook;

  const resetAll = () => {
    setQuery('');
    setIncludeInput('');
    setIncludeTerms([]);
    setExcludeInput('');
    setExcludeTerms([]);
    setMaxActiveSec(null);
    setSelectedSource(null);
    setSelectedCourse(null);
    setSelectedMethod(null);
    setSelectedKeywords([]);
    setOnlyWatchlist(false);
    setOnlyCookbook(false);
  };

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const selectedKwLower = selectedKeywords.map((k) => k.toLowerCase());

    const scored = recipes
      .map((recipe) => {
        if (activeWatchlist || activeCookbook) {
          const matchesWatchlist = activeWatchlist && watchlistIds.has(recipe.id);
          const matchesCookbook = activeCookbook && cookbookIds.has(recipe.id);
          if (!matchesWatchlist && !matchesCookbook) {
            return null;
          }
        }
        if (selectedSource && getEffectiveSourceType(recipe) !== selectedSource) {
          return null;
        }
        if (selectedCourse && recipe.course !== selectedCourse) {
          return null;
        }
        if (selectedMethod && !(recipe.cookingMethods ?? []).includes(selectedMethod)) {
          return null;
        }

        const recipeKeywordsLower = (recipe.keywords ?? []).map((k) => k.toLowerCase());
        if (selectedKwLower.length > 0 && !selectedKwLower.every((kw) => recipeKeywordsLower.includes(kw))) {
          return null;
        }

        const times = getRecipeTimeBreakdown(recipe);
        if (maxActiveSec !== null && times.activeSec > maxActiveSec) {
          return null;
        }

        if (q) {
          const matchesText =
            recipe.title.toLowerCase().includes(q) ||
            recipe.subtitle.toLowerCase().includes(q) ||
            recipeKeywordsLower.some((kw) => kw.includes(q)) ||
            recipe.ingredients.some((ing) => ingredientMatchesTerm(ing.name, q));
          if (!matchesText) return null;
        }

        const match = evaluateRecipeFinderMatch(recipe, includeTerms, excludeTerms);
        if (match.excludedHit) return null;
        if (includeTerms.length > 0 && match.matchedTerms.length === 0) return null;

        return { recipe, match, times };
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

    // Sort by best ingredient match, then fewest missing required ingredients, then shortest active time
    scored.sort((a, b) => {
      if (includeTerms.length > 0) {
        if (b.match.matchRatio !== a.match.matchRatio) {
          return b.match.matchRatio - a.match.matchRatio;
        }
        if (a.match.missingIngredients.length !== b.match.missingIngredients.length) {
          return a.match.missingIngredients.length - b.match.missingIngredients.length;
        }
      }
      return a.times.activeSec - b.times.activeSec;
    });

    return scored;
  }, [
    recipes,
    watchlistIds,
    cookbookIds,
    activeWatchlist,
    activeCookbook,
    query,
    includeTerms,
    excludeTerms,
    maxActiveSec,
    selectedSource,
    selectedCourse,
    selectedMethod,
    selectedKeywords,
  ]);

  const formatMatchSummary = (
    match: ReturnType<typeof evaluateRecipeFinderMatch>,
  ): string | undefined => {
    if (includeTerms.length === 0) return undefined;
    const base = `${match.matchedTerms.length} von ${includeTerms.length} gesuchten Zutaten`;
    if (match.missingIngredients.length === 0) {
      return `${base} · Alle Pflichtzutaten da`;
    }
    const previewMissing = match.missingIngredients
      .slice(0, 3)
      .map((i) => i.name.split('(')[0].trim())
      .join(', ');
    const moreCount = Math.max(0, match.missingIngredients.length - 3);
    return `${base} · Fehlt noch: ${previewMissing}${moreCount > 0 ? ` (+${moreCount})` : ''}`;
  };

  return (
    <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-6 pb-16">
      <div className="mb-5">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[40px] px-2 -ml-2 rounded-xl inline-flex items-center gap-1.5 text-sm font-medium text-[#5C554C] hover:text-[#1F1B16] hover:bg-[#F1EDE6] cursor-pointer transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Zur Übersicht
        </button>
      </div>

      {/* Intro */}
      <div className="mb-8 max-w-3xl">
        <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#1F1B16] leading-tight">
          Rezeptfinder
        </h1>
        <p className="text-base sm:text-lg text-[#5C554C] mt-2.5 leading-relaxed">
          Finde Rezepte nach Zutaten, die du zu Hause hast, schließe unerwünschte Zutaten aus und
          filtere nach echter Arbeitszeit. Synonyme wie <em>Sahne / Schlagobers</em> oder{' '}
          <em>Tomaten / Paradeiser</em> werden automatisch erkannt.
        </p>
      </div>

      {/* Search Controls Surface (single elevation) */}
      <section className="bg-white rounded-3xl border border-[#E2DDD3] p-5 sm:p-7 mb-8 space-y-6">
        {/* Free text + Include + Exclude */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <label className="block">
            <span className="text-sm font-semibold text-[#1F1B16] block mb-2">
              Freitext-Suche
            </span>
            <div className="relative">
              <Search className="w-4 h-4 text-[#5C554C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Titel, Zutat oder Schlagwort..."
                className="w-full min-h-[46px] pl-10 pr-3 rounded-xl bg-[#FAF8F5] border border-[#D4CEC3] text-sm text-[#1F1B16]"
              />
            </div>
          </label>

          <div>
            <label htmlFor="finder-include" className="text-sm font-semibold text-[#1F1B16] block mb-2">
              Mit folgenden Zutaten
            </label>
            <div className="flex items-center gap-2">
              <input
                id="finder-include"
                type="text"
                value={includeInput}
                onChange={(e) => setIncludeInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    commitIncludeTerm();
                  }
                }}
                placeholder="z. B. Mehl, Tomaten..."
                className="flex-1 min-h-[46px] px-3.5 rounded-xl bg-[#FAF8F5] border border-[#D4CEC3] text-sm text-[#1F1B16]"
              />
              <button
                type="button"
                onClick={() => commitIncludeTerm()}
                className="min-h-[46px] px-3.5 rounded-xl bg-[#2D5A3D] hover:bg-[#21442D] text-white text-sm font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                aria-label="Zutat hinzufügen"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
            {includeTerms.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {includeTerms.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => setIncludeTerms((prev) => prev.filter((t) => t !== term))}
                    className="min-h-[30px] px-2.5 rounded-lg bg-[#EBF2ED] text-[#21442D] text-xs font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[#DAE8DE]"
                  >
                    {term}
                    <X className="w-3 h-3" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <label htmlFor="finder-exclude" className="text-sm font-semibold text-[#1F1B16] block mb-2">
              Ohne folgende Zutaten
            </label>
            <div className="flex items-center gap-2">
              <input
                id="finder-exclude"
                type="text"
                value={excludeInput}
                onChange={(e) => setExcludeInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    commitExcludeTerm();
                  }
                }}
                placeholder="z. B. Hefe, Ei, Knoblauch..."
                className="flex-1 min-h-[46px] px-3.5 rounded-xl bg-[#FAF8F5] border border-[#D4CEC3] text-sm text-[#1F1B16]"
              />
              <button
                type="button"
                onClick={commitExcludeTerm}
                className="min-h-[46px] px-3.5 rounded-xl bg-[#991B1B] hover:bg-[#7F1D1D] text-white text-sm font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
                aria-label="Zutat ausschließen"
              >
                <Minus className="w-4 h-4" />
              </button>
            </div>
            {excludeTerms.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {excludeTerms.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => setExcludeTerms((prev) => prev.filter((t) => t !== term))}
                    className="min-h-[30px] px-2.5 rounded-lg bg-[#FEF2F2] text-[#991B1B] text-xs font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[#FEE2E2]"
                  >
                    ohne {term}
                    <X className="w-3 h-3" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Mobile-only toggle for everything from "Häufige Zutaten" onward */}
        <div className="md:hidden pt-3 border-t border-[#F1EDE6]">
          <button
            type="button"
            onClick={() => setMobileOptionsOpen((prev) => !prev)}
            aria-expanded={mobileOptionsOpen}
            aria-controls="finder-more-options"
            className="w-full min-h-[44px] px-4 rounded-xl bg-[#FAF8F5] border border-[#D4CEC3] hover:bg-[#F1EDE6] text-sm font-semibold text-[#1F1B16] flex items-center justify-between gap-2 cursor-pointer transition-colors"
          >
            <span className="inline-flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-[#2D5A3D]" />
              <span>
                Weitere Optionen
                {advancedFilterCount > 0 && (
                  <span className="ml-1.5 text-xs font-mono text-[#2D5A3D] tabular-nums">
                    ({advancedFilterCount})
                  </span>
                )}
              </span>
            </span>
            {mobileOptionsOpen ? (
              <ChevronUp className="w-4 h-4 text-[#5C554C]" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#5C554C]" />
            )}
          </button>
        </div>

        {/* Collapsible on mobile, always visible on tablet/desktop */}
        <div
          id="finder-more-options"
          className={`${mobileOptionsOpen ? 'block' : 'hidden'} md:block space-y-6`}
        >
          {/* Quick-pick ingredient suggestions */}
          {suggestedIngredients.length > 0 && (
            <div className="md:pt-4 md:border-t md:border-[#F1EDE6]">
              <span className="text-xs font-medium text-[#6B6257] block mb-2">
                Häufige Zutaten schnell hinzufügen
              </span>
              <div className="flex flex-wrap gap-2">
                {suggestedIngredients.map((ing) => {
                  const alreadyAdded = includeTerms.some(
                    (t) => t.toLowerCase() === ing.toLowerCase(),
                  );
                  return (
                    <button
                      key={ing}
                      type="button"
                      onClick={() => {
                        if (alreadyAdded) {
                          setIncludeTerms((prev) =>
                            prev.filter((t) => t.toLowerCase() !== ing.toLowerCase()),
                          );
                        } else {
                          commitIncludeTerm(ing);
                        }
                      }}
                      aria-pressed={alreadyAdded}
                      className={`min-h-[34px] px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        alreadyAdded
                          ? 'bg-[#2D5A3D] text-white'
                          : 'bg-[#FAF8F5] border border-[#E2DDD3] text-[#1F1B16] hover:bg-[#F1EDE6]'
                      }`}
                    >
                      {ing}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Facet Filters Row */}
          <div className="pt-5 border-t border-[#E2DDD3] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="block">
              <span className="text-xs font-semibold text-[#6B6257] block mb-1.5">
                Max. Arbeitszeit
              </span>
              <select
                value={maxActiveSec === null ? '' : String(maxActiveSec)}
                onChange={(e) =>
                  setMaxActiveSec(e.target.value ? Number(e.target.value) : null)
                }
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#FAF8F5] border border-[#D4CEC3] text-sm text-[#1F1B16]"
              >
                {MAX_ACTIVE_OPTIONS.map((opt) => (
                  <option key={opt.label} value={opt.value === null ? '' : String(opt.value)}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-[#6B6257] block mb-1.5">Herkunft</span>
              <select
                value={selectedSource ?? ''}
                onChange={(e) =>
                  setSelectedSource((e.target.value as RecipeSourceType) || null)
                }
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#FAF8F5] border border-[#D4CEC3] text-sm text-[#1F1B16]"
              >
                <option value="">Alle</option>
                {visibleSources.map((st) => (
                  <option key={st} value={st}>
                    {SOURCE_TYPE_META[st].label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-[#6B6257] block mb-1.5">Kategorie</span>
              <select
                value={selectedCourse ?? ''}
                onChange={(e) =>
                  setSelectedCourse((e.target.value as RecipeCourse) || null)
                }
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#FAF8F5] border border-[#D4CEC3] text-sm text-[#1F1B16]"
              >
                <option value="">Alle</option>
                {visibleCourses.map((c) => (
                  <option key={c} value={c}>
                    {COURSE_META[c].label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-[#6B6257] block mb-1.5">Zubereitung</span>
              <select
                value={selectedMethod ?? ''}
                onChange={(e) =>
                  setSelectedMethod((e.target.value as CookingMethod) || null)
                }
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#FAF8F5] border border-[#D4CEC3] text-sm text-[#1F1B16]"
              >
                <option value="">Alle</option>
                {ALL_COOKING_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {COOKING_METHOD_META[m].label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Personal Lists Filter Row */}
          <div className="pt-4 border-t border-[#F1EDE6]">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <span className="text-xs font-semibold text-[#6B6257]">Meine Listen</span>
              {activeWatchlist && activeCookbook && (
                <span className="text-xs text-[#5C554C]">
                  Zeigt Treffer aus beiden Listen
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                aria-pressed={activeWatchlist}
                onClick={() => {
                  if (!isSignedIn) {
                    onOpenAccount();
                    return;
                  }
                  setOnlyWatchlist((prev) => !prev);
                }}
                className={`min-h-[40px] px-3.5 rounded-xl text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer ${
                  activeWatchlist
                    ? 'bg-[#2D5A3D] text-white'
                    : 'bg-[#FAF8F5] border border-[#E2DDD3] text-[#1F1B16] hover:bg-[#F1EDE6]'
                }`}
              >
                <Bookmark className={`w-4 h-4 shrink-0 ${activeWatchlist ? 'fill-white' : 'text-[#2D5A3D]'}`} />
                <span>Auf meiner Merkliste</span>
                {isSignedIn && (
                  <span
                    className={`text-xs font-mono tabular-nums ${
                      activeWatchlist ? 'text-white/85' : 'text-[#6B6257]'
                    }`}
                  >
                    {watchlistCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                aria-pressed={activeCookbook}
                onClick={() => {
                  if (!isSignedIn) {
                    onOpenAccount();
                    return;
                  }
                  setOnlyCookbook((prev) => !prev);
                }}
                className={`min-h-[40px] px-3.5 rounded-xl text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer ${
                  activeCookbook
                    ? 'bg-[#2D5A3D] text-white'
                    : 'bg-[#FAF8F5] border border-[#E2DDD3] text-[#1F1B16] hover:bg-[#F1EDE6]'
                }`}
              >
                <BookOpen className={`w-4 h-4 shrink-0 ${activeCookbook ? 'text-white' : 'text-[#2D5A3D]'}`} />
                <span>In meinem Kochbuch</span>
                {isSignedIn && (
                  <span
                    className={`text-xs font-mono tabular-nums ${
                      activeCookbook ? 'text-white/85' : 'text-[#6B6257]'
                    }`}
                  >
                    {cookbookCount}
                  </span>
                )}
              </button>

              {!isSignedIn && (
                <span className="text-xs text-[#6B6257]">
                  Zum Filtern nach deinen Listen bitte anmelden.
                </span>
              )}
            </div>
          </div>

          {/* Keywords (relocated from main sidebar menu) */}
          {allKeywords.length > 0 && (
            <div className="pt-4 border-t border-[#F1EDE6]">
              <span className="text-xs font-semibold text-[#6B6257] block mb-2">Schlagwörter</span>
              <div className="flex flex-wrap gap-2">
                {allKeywords.map((kw) => {
                  const active = selectedKeywords.some(
                    (sel) => sel.toLowerCase() === kw.toLowerCase(),
                  );
                  return (
                    <button
                      key={kw}
                      type="button"
                      onClick={() => toggleKeyword(kw)}
                      aria-pressed={active}
                      className={`min-h-[34px] px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#2D5A3D] text-white'
                          : 'bg-[#FAF8F5] border border-[#E2DDD3] text-[#1F1B16] hover:bg-[#F1EDE6]'
                      }`}
                    >
                      {kw}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Result Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6 pb-4 border-b border-[#E2DDD3]">
        <span className="text-sm font-medium text-[#5C554C] tabular-nums">
          {results.length} {results.length === 1 ? 'Treffer' : 'Treffer'}
          {includeTerms.length > 0 ? ' · sortiert nach Zutaten-Übereinstimmung' : ''}
        </span>
        {hasAnyFilter && (
          <button
            type="button"
            onClick={resetAll}
            className="min-h-[36px] px-3 rounded-xl bg-[#F1EDE6] hover:bg-[#E2DDD3] text-xs font-semibold text-[#1F1B16] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Alles zurücksetzen
          </button>
        )}
      </div>

      {/* Results Grid */}
      {results.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {results.map(({ recipe, match }) => (
            <RecipeCard
              key={recipe.id}
              recipe={recipe}
              stats={getStats(recipe.id)}
              activeTimers={getActiveTimersForRecipe(recipe.id)}
              isCustomized={isCustomized(recipe.id)}
              matchSummary={formatMatchSummary(match)}
              onOpen={() => onOpenRecipe(recipe.id)}
              onToggleLike={() => onToggleLike(recipe.id)}
            />
          ))}
        </div>
      ) : (
        <div className="py-16 px-6 text-center bg-white rounded-3xl border border-[#E2DDD3]">
          <p className="font-display text-2xl font-semibold text-[#1F1B16]">
            Keine passenden Rezepte gefunden
          </p>
          <p className="text-sm text-[#5C554C] mt-2 max-w-md mx-auto">
            Entferne eine Zutat oder lockere die Filter, um wieder passende Inspirationen zu sehen.
          </p>
          <button
            type="button"
            onClick={resetAll}
            className="mt-5 min-h-[44px] px-5 rounded-xl bg-[#1F1B16] hover:bg-[#352F27] text-white text-sm font-semibold cursor-pointer"
          >
            Filter zurücksetzen
          </button>
        </div>
      )}
    </main>
  );
}
