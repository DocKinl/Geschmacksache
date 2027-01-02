import { useEffect } from 'react';
import {
  X,
  BookOpen,
  Heart,
  Search,
  RotateCcw,
  User,
  ChefHat,
  Scale,
  ShieldCheck,
  Bookmark,
  BookMarked,
  Bell,
  Info,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { CookingMethod, RecipeCourse, RecipeSourceType } from '../types/recipe';
import type { LegalTab } from './LegalModal';
import {
  ALL_COOKING_METHODS,
  COOKING_METHOD_META,
  CORE_COURSES,
  COURSE_META,
  SOURCE_TYPE_META,
  SOURCE_TYPE_ORDER,
} from '../utils/recipeHelpers';
import geschmackssacheLogo from '../assets/images/geschmackssache_logo.jpg';

export type ListScope = 'all' | 'favorites' | 'watchlist' | 'cookbook';

interface NavigationDrawerProps {
  open: boolean;
  onClose: () => void;
  activeView: 'list' | 'detail' | 'cook' | 'finder' | 'profile' | 'following' | 'about';
  scope: ListScope;
  onSelectScope: (scope: ListScope) => void;
  onOpenFinder: () => void;
  onOpenFollowing: () => void;
  unreadFollowingCount: number;
  totalCount: number;
  favoritesCount: number;
  watchlistCount: number;
  cookbookCount: number;
  filteredCount: number;
  selectedSource: RecipeSourceType | null;
  onSelectSource: (source: RecipeSourceType | null) => void;
  sourceCounts: Record<RecipeSourceType, number>;
  selectedCourse: RecipeCourse | null;
  onSelectCourse: (course: RecipeCourse | null) => void;
  courseCounts: Partial<Record<RecipeCourse, number>>;
  selectedMethod: CookingMethod | null;
  onSelectMethod: (method: CookingMethod | null) => void;
  methodCounts: Record<CookingMethod, number>;
  onResetFilters: () => void;
  onOpenPreferences: () => void;
  enabledEquipmentCount: number;
  totalEquipmentCount: number;
  onOpenAccount: () => void;
  onOpenAbout: () => void;
  onOpenLegal: (tab: LegalTab) => void;
}

export function NavigationDrawer({
  open,
  onClose,
  activeView,
  scope,
  onSelectScope,
  onOpenFinder,
  onOpenFollowing,
  unreadFollowingCount,
  totalCount,
  favoritesCount,
  watchlistCount,
  cookbookCount,
  filteredCount,
  selectedSource,
  onSelectSource,
  sourceCounts,
  selectedCourse,
  onSelectCourse,
  courseCounts,
  selectedMethod,
  onSelectMethod,
  methodCounts,
  onResetFilters,
  onOpenPreferences,
  enabledEquipmentCount,
  totalEquipmentCount,
  onOpenAccount,
  onOpenAbout,
  onOpenLegal,
}: NavigationDrawerProps) {
  const { currentUser } = useAuth();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const hasAnyFilter =
    scope !== 'all' ||
    selectedSource !== null ||
    selectedCourse !== null ||
    selectedMethod !== null;

  // Hide empty Restaurant-Rezept category until at least one exists
  const visibleSources = SOURCE_TYPE_ORDER.filter(
    (st) => st !== 'restaurant' || sourceCounts.restaurant > 0 || selectedSource === 'restaurant',
  );

  // Show core courses plus any extra course that actually contains recipes
  const extraPopulatedCourses = (Object.keys(courseCounts) as RecipeCourse[]).filter(
    (c) => !CORE_COURSES.includes(c) && (courseCounts[c] ?? 0) > 0,
  );
  const visibleCourses = [...CORE_COURSES, ...extraPopulatedCourses];

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch justify-start bg-black/45 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Navigation und Kategorien"
    >
      <aside
        className="w-full max-w-[330px] h-full bg-[#FAF8F5] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 bg-white border-b border-[#E2DDD3] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={geschmackssacheLogo}
              alt=""
              aria-hidden="true"
              className="w-7 h-7 rounded-lg object-cover border border-black/10 shrink-0"
            />
            <span className="font-display text-xl font-semibold text-[#1F1B16] truncate">
              Geschmackssache
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[#F1EDE6] hover:bg-[#E2DDD3] flex items-center justify-center text-[#1F1B16] cursor-pointer transition-colors"
            aria-label="Menü schließen"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 py-5 space-y-6">
          {/* Primary Views: Rezepte / Favoriten / Rezeptfinder */}
          <nav aria-label="Bereiche" className="space-y-1.5">
            <button
              type="button"
              onClick={() => {
                onSelectScope('all');
                onClose();
              }}
              className={`w-full min-h-[48px] px-4 rounded-2xl flex items-center justify-between gap-3 text-left text-sm font-semibold transition-colors cursor-pointer ${
                activeView === 'list' && scope === 'all' && !selectedSource && !selectedCourse && !selectedMethod
                  ? 'bg-[#2D5A3D] text-white'
                  : 'text-[#1F1B16] hover:bg-[#F1EDE6]'
              }`}
            >
              <span className="flex items-center gap-3">
                <BookOpen className="w-4 h-4 shrink-0" />
                Alle Rezepte
              </span>
              <span
                className={`font-mono text-xs tabular-nums ${
                  activeView === 'list' && scope === 'all' && !selectedSource && !selectedCourse && !selectedMethod
                    ? 'text-white/90'
                    : 'text-[#5C554C]'
                }`}
              >
                {totalCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectScope('favorites');
                onClose();
              }}
              className={`w-full min-h-[48px] px-4 rounded-2xl flex items-center justify-between gap-3 text-left text-sm font-semibold transition-colors cursor-pointer ${
                activeView === 'list' && scope === 'favorites'
                  ? 'bg-[#2D5A3D] text-white'
                  : 'text-[#1F1B16] hover:bg-[#F1EDE6]'
              }`}
            >
              <span className="flex items-center gap-3">
                <Heart
                  className={`w-4 h-4 shrink-0 ${
                    activeView === 'list' && scope === 'favorites' ? 'fill-white text-white' : ''
                  }`}
                />
                Favoriten
              </span>
              <span
                className={`font-mono text-xs tabular-nums ${
                  activeView === 'list' && scope === 'favorites' ? 'text-white/90' : 'text-[#5C554C]'
                }`}
              >
                {favoritesCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectScope('watchlist');
                onClose();
              }}
              className={`w-full min-h-[48px] px-4 rounded-2xl flex items-center justify-between gap-3 text-left text-sm font-semibold transition-colors cursor-pointer ${
                activeView === 'list' && scope === 'watchlist'
                  ? 'bg-[#2D5A3D] text-white'
                  : 'text-[#1F1B16] hover:bg-[#F1EDE6]'
              }`}
            >
              <span className="flex items-center gap-3">
                <Bookmark
                  className={`w-4 h-4 shrink-0 ${
                    activeView === 'list' && scope === 'watchlist' ? 'fill-white text-white' : ''
                  }`}
                />
                Merkliste
              </span>
              <span
                className={`font-mono text-xs tabular-nums ${
                  activeView === 'list' && scope === 'watchlist' ? 'text-white/90' : 'text-[#5C554C]'
                }`}
              >
                {watchlistCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectScope('cookbook');
                onClose();
              }}
              className={`w-full min-h-[48px] px-4 rounded-2xl flex items-center justify-between gap-3 text-left text-sm font-semibold transition-colors cursor-pointer ${
                activeView === 'list' && scope === 'cookbook'
                  ? 'bg-[#2D5A3D] text-white'
                  : 'text-[#1F1B16] hover:bg-[#F1EDE6]'
              }`}
            >
              <span className="flex items-center gap-3">
                <BookMarked
                  className={`w-4 h-4 shrink-0 ${
                    activeView === 'list' && scope === 'cookbook' ? 'fill-white text-white' : ''
                  }`}
                />
                Mein Kochbuch
              </span>
              <span
                className={`font-mono text-xs tabular-nums ${
                  activeView === 'list' && scope === 'cookbook' ? 'text-white/90' : 'text-[#5C554C]'
                }`}
              >
                {cookbookCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onOpenFollowing();
                onClose();
              }}
              className={`w-full min-h-[48px] px-4 rounded-2xl flex items-center justify-between gap-3 text-left text-sm font-semibold transition-colors cursor-pointer ${
                activeView === 'following'
                  ? 'bg-[#2D5A3D] text-white'
                  : 'text-[#1F1B16] hover:bg-[#F1EDE6]'
              }`}
            >
              <span className="flex items-center gap-3">
                <Bell className="w-4 h-4 shrink-0" />
                Folge ich
              </span>
              {unreadFollowingCount > 0 && (
                <span
                  className={`font-mono text-xs font-semibold px-2 py-0.5 rounded-full tabular-nums ${
                    activeView === 'following'
                      ? 'bg-white text-[#2D5A3D]'
                      : 'bg-[#2D5A3D] text-white'
                  }`}
                >
                  {unreadFollowingCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                onOpenFinder();
                onClose();
              }}
              className={`w-full min-h-[48px] px-4 rounded-2xl flex items-center justify-between gap-3 text-left text-sm font-semibold transition-colors cursor-pointer ${
                activeView === 'finder'
                  ? 'bg-[#2D5A3D] text-white'
                  : 'text-[#1F1B16] hover:bg-[#F1EDE6]'
              }`}
            >
              <span className="flex items-center gap-3">
                <Search className="w-4 h-4 shrink-0" />
                Rezeptfinder
              </span>
            </button>
          </nav>

          {/* Herkunft */}
          <section className="pt-5 border-t border-[#E2DDD3] space-y-1">
            <p className="px-2 mb-2 text-xs font-semibold text-[#6B6257]">Herkunft</p>
            {visibleSources.map((st) => {
              const active = selectedSource === st;
              const count = sourceCounts[st] ?? 0;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    onSelectSource(active ? null : st);
                    onClose();
                  }}
                  aria-pressed={active}
                  className={`w-full min-h-[42px] px-3 rounded-xl flex items-center justify-between gap-2 text-left text-sm transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#EBF2ED] text-[#21442D] font-semibold'
                      : 'text-[#1F1B16] hover:bg-[#F1EDE6]'
                  }`}
                >
                  <span className="truncate">{SOURCE_TYPE_META[st].label}</span>
                  <span className="font-mono text-xs text-[#6B6257] tabular-nums shrink-0">
                    {count}
                  </span>
                </button>
              );
            })}
          </section>

          {/* Kategorie (Gang) */}
          <section className="pt-5 border-t border-[#E2DDD3] space-y-1">
            <p className="px-2 mb-2 text-xs font-semibold text-[#6B6257]">Kategorie</p>
            {visibleCourses.map((course) => {
              const active = selectedCourse === course;
              const count = courseCounts[course] ?? 0;
              return (
                <button
                  key={course}
                  type="button"
                  onClick={() => {
                    onSelectCourse(active ? null : course);
                    onClose();
                  }}
                  aria-pressed={active}
                  className={`w-full min-h-[40px] px-3 rounded-xl flex items-center justify-between gap-2 text-left text-sm transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#EBF2ED] text-[#21442D] font-semibold'
                      : count > 0
                        ? 'text-[#1F1B16] hover:bg-[#F1EDE6]'
                        : 'text-[#7A7165] hover:bg-[#F1EDE6]'
                  }`}
                >
                  <span className="truncate">{COURSE_META[course].label}</span>
                  <span className="font-mono text-xs text-[#6B6257] tabular-nums shrink-0">
                    {count}
                  </span>
                </button>
              );
            })}
          </section>

          {/* Zubereitung (Kochen / Backen / Kalt) */}
          <section className="pt-5 border-t border-[#E2DDD3] space-y-1">
            <p className="px-2 mb-2 text-xs font-semibold text-[#6B6257]">Zubereitung</p>
            {ALL_COOKING_METHODS.map((method) => {
              const active = selectedMethod === method;
              const count = methodCounts[method] ?? 0;
              return (
                <button
                  key={method}
                  type="button"
                  onClick={() => {
                    onSelectMethod(active ? null : method);
                    onClose();
                  }}
                  aria-pressed={active}
                  className={`w-full min-h-[40px] px-3 rounded-xl flex items-center justify-between gap-2 text-left text-sm transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#EBF2ED] text-[#21442D] font-semibold'
                      : count > 0
                        ? 'text-[#1F1B16] hover:bg-[#F1EDE6]'
                        : 'text-[#7A7165] hover:bg-[#F1EDE6]'
                  }`}
                >
                  <span className="truncate">{COOKING_METHOD_META[method].label}</span>
                  <span className="font-mono text-xs text-[#6B6257] tabular-nums shrink-0">
                    {count}
                  </span>
                </button>
              );
            })}
          </section>

          {hasAnyFilter && (
            <button
              type="button"
              onClick={onResetFilters}
              className="w-full min-h-[42px] px-4 rounded-xl bg-[#F1EDE6] hover:bg-[#E2DDD3] text-sm font-semibold text-[#1F1B16] flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Filter zurücksetzen
            </button>
          )}

          {/* Kitchen Equipment & Account */}
          <section className="pt-5 border-t border-[#E2DDD3] space-y-2.5">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPreferences();
              }}
              className="w-full min-h-[52px] px-4 rounded-2xl bg-white border border-[#E2DDD3] hover:bg-[#F1EDE6] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-3 min-w-0">
                <ChefHat className="w-5 h-5 text-[#2D5A3D] shrink-0" />
                <span className="min-w-0">
                  <span className="text-sm font-semibold text-[#1F1B16] block truncate">
                    Meine Küche &amp; Vorlieben
                  </span>
                  <span className="text-xs text-[#5C554C] block">
                    {enabledEquipmentCount} von {totalEquipmentCount} Geräten aktiviert
                  </span>
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAccount();
              }}
              className="w-full min-h-[52px] px-4 rounded-2xl bg-white border border-[#E2DDD3] hover:bg-[#F1EDE6] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-3 min-w-0">
                <User className="w-5 h-5 text-[#5C554C] shrink-0" />
                <span className="min-w-0">
                  <span className="text-sm font-semibold text-[#1F1B16] block truncate">
                    {currentUser ? currentUser.publicDisplayName || 'Mein Konto' : 'Anmelden / Konto'}
                  </span>
                  <span className="text-xs text-[#5C554C] block">
                    {currentUser
                      ? `Öffentlich als: ${
                          currentUser.displayMode === 'alias'
                            ? 'Alias'
                            : currentUser.displayMode === 'real-name'
                              ? 'Klarname'
                              : 'Anonym'
                        }`
                      : 'Google oder E-Mail'}
                  </span>
                </span>
              </span>
            </button>
          </section>

          {/* About & Legal links */}
          <section className="pt-5 border-t border-[#E2DDD3] space-y-1">
            <p className="px-2 mb-2 text-xs font-semibold text-[#6B6257]">Über &amp; Rechtliches</p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAbout();
              }}
              className={`w-full min-h-[44px] px-3 rounded-xl flex items-center gap-3 text-left text-sm font-medium transition-colors cursor-pointer ${
                activeView === 'about'
                  ? 'bg-[#EBF2ED] text-[#21442D] font-semibold'
                  : 'text-[#4A433B] hover:bg-[#F1EDE6] hover:text-[#1F1B16]'
              }`}
            >
              <Info className="w-4 h-4 text-[#5C554C] shrink-0" />
              Was ist Geschmackssache?
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenLegal('impressum');
              }}
              className="w-full min-h-[44px] px-3 rounded-xl hover:bg-[#F1EDE6] flex items-center gap-3 text-left text-sm font-medium text-[#4A433B] hover:text-[#1F1B16] transition-colors cursor-pointer"
            >
              <Scale className="w-4 h-4 text-[#5C554C] shrink-0" />
              Impressum
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenLegal('datenschutz');
              }}
              className="w-full min-h-[44px] px-3 rounded-xl hover:bg-[#F1EDE6] flex items-center gap-3 text-left text-sm font-medium text-[#4A433B] hover:text-[#1F1B16] transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-[#5C554C] shrink-0" />
              Datenschutzerklärung
            </button>
          </section>
        </div>

        {/* Footer */}
        <div className="px-5 py-4 pb-safe border-t border-[#E2DDD3] bg-white shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[48px] rounded-xl bg-[#1F1B16] hover:bg-[#352F27] text-white font-semibold text-sm cursor-pointer transition-colors"
          >
            {filteredCount} {filteredCount === 1 ? 'Rezept' : 'Rezepte'} anzeigen
          </button>
        </div>
      </aside>
    </div>
  );
}
