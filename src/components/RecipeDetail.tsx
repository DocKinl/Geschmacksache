import { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Play,
  Minus,
  Plus,
  Check,
  Pencil,
  Trash2,
  ChefHat,
  Timer as TimerIcon,
  Eye,
  Heart,
  Bookmark,
  BookMarked,
  Share2,
  Printer,
  FileDown,
  Layers,
  SlidersHorizontal,
  RotateCcw,
  Wrench,
  Globe,
  Lock,
  CheckCircle2,
} from 'lucide-react';
import {
  ActiveTimer,
  Recipe,
  RecipeChangeDraft,
  RecipeChangeItem,
  RecipeComment,
  RecipeCookedSummary,
  RecipeRatingSummary,
  RecipeStats,
  RecipeVisibility,
} from '../types/recipe';
import { getRecipeCoverImage, isRecipeImageAiGenerated } from '../data/starterRecipes';
import { RecipeComments } from './RecipeComments';
import { CommunityChangesPanel, countChangesForIngredient } from './CommunityChangesPanel';
import { NutritionPanel } from './NutritionPanel';
import { KochloeffelRating } from './KochloeffelRating';
import {
  formatCountdownMs,
  formatScaledAmount,
  formatStepDuration,
} from '../utils/formatters';
import { downloadRecipePdf } from '../utils/recipePdf';
import {
  COOKING_METHOD_META,
  COURSE_META,
  SOURCE_TYPE_META,
  formatCompactDurationRange,
  getEffectiveSourceType,
  getRecipeTimeBreakdown,
} from '../utils/recipeHelpers';
import { getStepIcon } from '../utils/icons';

interface RecipeDetailProps {
  recipe: Recipe;
  servings: number;
  onChangeServings: (next: number) => void;
  checkedIngredients: Set<number>;
  onToggleIngredient: (idx: number) => void;
  onBack: () => void;
  onStartCookMode: (stepIndex: number) => void;
  onStartWithQuestions?: () => void;
  canEditRecipe: boolean;
  canModerateVisibility?: boolean;
  onChangeVisibility?: (visibility: RecipeVisibility) => void;
  onEdit: () => void;
  onDelete: () => void;
  comments: RecipeComment[];
  publicNotes: RecipeComment[];
  publicNotesLoading: boolean;
  publicDisplayName?: string;
  currentUserId?: string | null;
  isAdmin?: boolean;
  notesSignedIn: boolean;
  notesEmailVerified: boolean;
  notesLoading: boolean;
  onOpenAccount: () => void;
  onAddComment: (text: string, isPublic: boolean) => void;
  onUpdateComment: (comment: RecipeComment, text: string) => void;
  onDeleteComment: (comment: RecipeComment) => void;
  onToggleCommentVisibility: (comment: RecipeComment, nextIsPublic: boolean) => void;
  onToggleHidePublicNote?: (noteId: string, nextStatus: 'active' | 'hidden') => void;
  communityChanges: RecipeChangeItem[];
  changesLoading: boolean;
  onAddCommunityChange: (draft: RecipeChangeDraft) => Promise<boolean>;
  onDeleteCommunityChange: (changeId: string) => Promise<void>;
  onToggleHideCommunityChange?: (changeId: string, nextStatus: 'active' | 'hidden') => Promise<void>;
  stats: RecipeStats;
  onToggleLike: () => void;
  ratingSummary: RecipeRatingSummary;
  ratingLoading: boolean;
  ratingSaving: boolean;
  onRateDual: (category: 'difficulty' | 'result', value: number | null) => void;
  cookedSummary: RecipeCookedSummary;
  onOpenAuthorProfile?: (uid: string) => void;
  isWatchlisted: boolean;
  onToggleWatchlist: () => void;
  inCookbook: boolean;
  onToggleCookbook: () => void;
  onShare: () => void;
  getTimerForStep: (recipeId: string, stepId: number) => ActiveTimer | undefined;
  getRemainingMs: (timer: ActiveTimer | undefined, fallbackSec: number | null) => number;
  hasAssistant: boolean;
  isAdapted: boolean;
  adaptiveSummary: string;
  onOpenAssistant: () => void;
  onResetAdaptive: () => void;
  hasPersonalEdit: boolean;
  onEditPersonal: () => void;
  onRestoreOriginal: () => void;
}

export function RecipeDetail({
  recipe,
  servings,
  onChangeServings,
  checkedIngredients,
  onToggleIngredient,
  onBack,
  onStartCookMode,
  onStartWithQuestions,
  canEditRecipe,
  canModerateVisibility = false,
  onChangeVisibility,
  onEdit,
  onDelete,
  comments,
  publicNotes,
  publicNotesLoading,
  publicDisplayName,
  currentUserId = null,
  isAdmin = false,
  notesSignedIn,
  notesEmailVerified,
  notesLoading,
  onOpenAccount,
  onAddComment,
  onUpdateComment,
  onDeleteComment,
  onToggleCommentVisibility,
  onToggleHidePublicNote,
  communityChanges,
  changesLoading,
  onAddCommunityChange,
  onDeleteCommunityChange,
  onToggleHideCommunityChange,
  stats,
  onToggleLike,
  ratingSummary,
  ratingLoading,
  ratingSaving,
  onRateDual,
  cookedSummary,
  onOpenAuthorProfile,
  isWatchlisted,
  onToggleWatchlist,
  inCookbook,
  onToggleCookbook,
  onShare,
  getTimerForStep,
  getRemainingMs,
  hasAssistant,
  isAdapted,
  adaptiveSummary,
  onOpenAssistant,
  onResetAdaptive,
  hasPersonalEdit,
  onEditPersonal,
  onRestoreOriginal,
}: RecipeDetailProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [checkedEquipment, setCheckedEquipment] = useState<Set<number>>(new Set());
  const [imgFailed, setImgFailed] = useState(false);
  const [activeImageUrl, setActiveImageUrl] = useState<string | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [changeFilterIngredient, setChangeFilterIngredient] = useState<string | null>(null);
  const coverImage = getRecipeCoverImage(recipe);
  const isAiImage = isRecipeImageAiGenerated(recipe);
  const times = getRecipeTimeBreakdown(recipe);
  const sourceType = getEffectiveSourceType(recipe);
  const equipmentList = recipe.equipment ?? [];

  // Collect all recipe photos (cover + any step images) for the left gallery column
  const galleryImages: Array<{ url: string; label: string; isAi?: boolean }> = [];
  if (coverImage) {
    galleryImages.push({ url: coverImage, label: recipe.title, isAi: isAiImage });
  }
  recipe.steps.forEach((st, idx) => {
    if (st.imageUrl && !galleryImages.some((g) => g.url === st.imageUrl)) {
      galleryImages.push({
        url: st.imageUrl,
        label: `Schritt ${idx + 1}: ${st.title}`,
        isAi: st.imageIsAiGenerated,
      });
    }
  });
  const selectedGallery =
    galleryImages.find((g) => g.url === activeImageUrl) ?? galleryImages[0] ?? null;

  useEffect(() => {
    setImgFailed(false);
    setActiveImageUrl(null);
    setConfirmDelete(false);
    setConfirmRestore(false);
    setCheckedEquipment(new Set());
    setPdfError(null);
    setChangeFilterIngredient(null);
  }, [recipe.id]);

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = async () => {
    if (pdfBusy) return;
    setPdfBusy(true);
    setPdfError(null);
    try {
      await downloadRecipePdf(recipe, servings, ratingSummary, coverImage);
    } catch {
      setPdfError('PDF konnte nicht erstellt werden. Nutze alternativ „Drucken → Als PDF speichern“.');
    } finally {
      setPdfBusy(false);
    }
  };

  const toggleEquipment = (idx: number) => {
    setCheckedEquipment((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) {
        next.delete(idx);
      } else {
        next.add(idx);
      }
      return next;
    });
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-28 sm:pb-16 print:p-0 print:max-w-none">
      {/* Back + Secondary Actions */}
      <div className="flex items-center justify-between gap-4 mb-5 print:hidden">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] px-3 -ml-2 rounded-xl flex items-center gap-1.5 text-sm font-medium text-[#1F1B16] hover:bg-[#F1EDE6] cursor-pointer transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
          Alle Rezepte
        </button>

        {canEditRecipe && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onEdit}
              className="min-h-[44px] px-4 rounded-xl bg-white border border-[#E2DDD3] hover:bg-[#F1EDE6] text-[#1F1B16] text-sm font-medium flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
            >
              <Pencil className="w-4 h-4" />
              Bearbeiten
            </button>

            {confirmDelete ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onDelete}
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#991B1B] hover:bg-[#7F1D1D] text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
                >
                  Wirklich löschen
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="min-h-[44px] px-3 rounded-xl bg-[#F1EDE6] text-[#1F1B16] text-sm font-medium cursor-pointer"
                >
                  Nein
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-white border border-[#E2DDD3] hover:bg-[#FEF2F2] hover:border-[#FECACA] hover:text-[#991B1B] text-[#5C554C] flex items-center justify-center cursor-pointer transition-colors"
                aria-label="Rezept löschen"
                title="Rezept löschen"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Discreet visibility / admin moderation notice (hidden on public recipes for non-admins) */}
      {(recipe.visibility === 'private' || recipe.visibility === 'pending') && (
        <div className="mb-5 px-4 py-3 rounded-2xl bg-[#F3EFE8] border border-[#E2DDD3] flex flex-wrap items-center justify-between gap-3 text-sm text-[#4A433B]">
          <span className="inline-flex items-center gap-2 font-medium">
            <Lock className="w-4 h-4 text-[#5C554C] shrink-0" />
            {recipe.visibility === 'pending'
              ? 'Dieses Rezept wartet auf Freigabe.'
              : 'Privates Rezept – aktuell nur für dich sichtbar.'}
          </span>
          {canModerateVisibility && onChangeVisibility && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onChangeVisibility('public')}
                className="min-h-[38px] px-3.5 rounded-xl bg-[#2D5A3D] hover:bg-[#21442D] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Globe className="w-3.5 h-3.5" />
                Öffentlich freigeben
              </button>
              {recipe.visibility === 'pending' && (
                <button
                  type="button"
                  onClick={() => onChangeVisibility('private')}
                  className="min-h-[38px] px-3 rounded-xl bg-white border border-[#D4CEC3] hover:bg-[#F1EDE6] text-[#1F1B16] text-xs font-medium cursor-pointer transition-colors"
                >
                  Auf privat setzen
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Hero Card: Top Row = Image(s) left (1 col) + Title & Rating right; Bottom Row = Full-width details & actions */}
      <div className="bg-white rounded-3xl border border-[#E2DDD3] overflow-hidden mb-8 print:border-none print:rounded-none print:mb-6">
        {/* Top Row: Images left (lg:col-span-5), Name & Rating right (lg:col-span-7) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch border-b border-[#E9E4DB]">
          {/* Left Column: Recipe image(s) */}
          <div className="lg:col-span-5 bg-[#EFEAE1] flex flex-col">
            <div className="relative flex-1 min-h-[240px] sm:min-h-[300px] lg:min-h-[320px]">
              {selectedGallery && !imgFailed ? (
                <>
                  <img
                    src={selectedGallery.url}
                    alt={selectedGallery.label}
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                  {selectedGallery.isAi && (
                    <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-lg bg-black/60 backdrop-blur-[2px] text-[11px] font-medium text-white/95 pointer-events-none print:hidden">
                      KI-generiertes Bild
                    </span>
                  )}
                </>
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center gap-3 p-8 text-[#6B6257] bg-gradient-to-br from-[#F1EDE6] to-[#E5DFD5]">
                  <ChefHat className="w-12 h-12 opacity-60" />
                  <span className="font-display text-lg text-center">{recipe.title}</span>
                </div>
              )}
            </div>

            {galleryImages.length > 1 && (
              <div className="p-2.5 bg-[#F6F2EB] border-t border-[#E2DDD3] flex items-center gap-2 overflow-x-auto no-scrollbar print:hidden">
                {galleryImages.map((img) => {
                  const isActive = selectedGallery?.url === img.url;
                  return (
                    <button
                      key={img.url}
                      type="button"
                      onClick={() => {
                        setImgFailed(false);
                        setActiveImageUrl(img.url);
                      }}
                      title={img.label}
                      className={`w-14 h-14 rounded-xl overflow-hidden border-2 shrink-0 cursor-pointer transition-all ${
                        isActive ? 'border-[#2D5A3D]' : 'border-transparent opacity-75 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={img.url}
                        alt={img.label}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Column: Recipe Name + Dual 0–10 Kochlöffel Rating */}
          <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-center gap-5">
            <div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[#5C554C] mb-2.5">
                <span>{SOURCE_TYPE_META[sourceType].label}</span>
                {recipe.course && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{COURSE_META[recipe.course].label}</span>
                  </>
                )}
                {recipe.cookingMethods && recipe.cookingMethods.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      {recipe.cookingMethods.map((m) => COOKING_METHOD_META[m].label).join(' & ')}
                    </span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>{recipe.steps.length} Schritte</span>
                {recipe.authorDisplayName && (
                  <>
                    <span aria-hidden="true">·</span>
                    {recipe.ownerId && onOpenAuthorProfile ? (
                      <button
                        type="button"
                        onClick={() => onOpenAuthorProfile(recipe.ownerId!)}
                        className="font-medium text-[#2D5A3D] hover:underline cursor-pointer"
                      >
                        von {recipe.authorDisplayName}
                      </button>
                    ) : (
                      <span>von {recipe.authorDisplayName}</span>
                    )}
                  </>
                )}
              </div>

              <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#1F1B16] leading-tight">
                {recipe.title}
              </h1>
              {recipe.subtitle && (
                <p className="text-base sm:text-lg text-[#5C554C] mt-2.5 leading-relaxed">
                  {recipe.subtitle}
                </p>
              )}
            </div>

            {/* Dual 0–10 Kochlöffel Rating (Schwierigkeit & Endergebnis) */}
            <div className="print:hidden">
              <KochloeffelRating
                summary={ratingSummary}
                isLoading={ratingLoading}
                isSaving={ratingSaving}
                isSignedIn={notesSignedIn}
                isEmailVerified={notesEmailVerified}
                onRate={onRateDual}
                onOpenAccount={onOpenAccount}
              />
            </div>

            {/* Print-only compact rating summary */}
            {(ratingSummary.difficultyAvg !== null || ratingSummary.resultAvg !== null) && (
              <div className="hidden print:flex flex-wrap gap-6 text-sm text-[#5C554C] pt-3 border-t border-[#E9E4DB]">
                {ratingSummary.difficultyAvg !== null && ratingSummary.difficultyCount > 0 && (
                  <span>
                    Schwierigkeit:{' '}
                    <strong className="text-[#1F1B16]">
                      {ratingSummary.difficultyAvg.toLocaleString('de-DE', {
                        minimumFractionDigits: 1,
                        maximumFractionDigits: 1,
                      })}{' '}
                      / 10
                    </strong>
                  </span>
                )}
                {ratingSummary.resultAvg !== null && ratingSummary.resultCount > 0 && (
                  <span>
                    Endergebnis:{' '}
                    <strong className="text-[#1F1B16]">
                      {ratingSummary.resultAvg.toLocaleString('de-DE', {
                        minimumFractionDigits: 1,
                        maximumFractionDigits: 1,
                      })}{' '}
                      / 10
                    </strong>
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Full-Width Lower Section: Times, Keywords, Actions, Stats & CTAs */}
        <div className="p-6 sm:p-8 space-y-5 print:p-0 print:pt-5">
          {/* 3-Column Time Breakdown: Arbeitszeit / Koch- bzw. Backzeit / Ruhezeit */}
          <div className="grid grid-cols-3 gap-4 sm:gap-8">
            <div>
              <span className="text-xs text-[#6B6257] block">Arbeitszeit</span>
              <span className="font-semibold text-base sm:text-lg text-[#1F1B16] tabular-nums">
                {formatCompactDurationRange(times.activeSec, times.activeMaxSec)}
              </span>
            </div>
            <div>
              <span className="text-xs text-[#6B6257] block">{times.cookLabel}</span>
              <span className="font-semibold text-base sm:text-lg text-[#1F1B16] tabular-nums">
                {formatCompactDurationRange(times.cookSec, times.cookMaxSec)}
              </span>
            </div>
            <div>
              <span className="text-xs text-[#6B6257] block">Ruhezeit</span>
              <span className="font-semibold text-base sm:text-lg text-[#1F1B16] tabular-nums">
                {formatCompactDurationRange(times.restSec, times.restMaxSec)}
              </span>
            </div>
          </div>

          {recipe.keywords && recipe.keywords.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#6B6257]">
              {recipe.keywords.map((kw, idx) => (
                <span key={kw} className="inline-flex items-center gap-2">
                  {idx > 0 && <span aria-hidden="true">·</span>}
                  <span>{kw}</span>
                </span>
              ))}
            </div>
          )}

          {/* Action Buttons: Merkliste, In mein Kochbuch, Teilen, Drucken, PDF */}
          <div className="pt-4 border-t border-[#E9E4DB] space-y-3.5 print:hidden">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onToggleWatchlist}
                aria-pressed={isWatchlisted}
                className={`min-h-[42px] px-3.5 rounded-xl border text-sm font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap ${
                  isWatchlisted
                    ? 'bg-[#EBF2ED] border-[#C6DCCD] text-[#21442D]'
                    : 'bg-[#FAF8F5] border-[#E2DDD3] text-[#1F1B16] hover:bg-[#F1EDE6]'
                }`}
              >
                <Bookmark className={`w-4 h-4 ${isWatchlisted ? 'fill-[#2D5A3D] text-[#2D5A3D]' : ''}`} />
                <span>{isWatchlisted ? 'Auf Merkliste' : 'Merkliste'}</span>
              </button>

              <button
                type="button"
                onClick={onToggleCookbook}
                aria-pressed={inCookbook}
                className={`min-h-[42px] px-3.5 rounded-xl border text-sm font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap ${
                  inCookbook
                    ? 'bg-[#EBF2ED] border-[#C6DCCD] text-[#21442D]'
                    : 'bg-[#FAF8F5] border-[#E2DDD3] text-[#1F1B16] hover:bg-[#F1EDE6]'
                }`}
              >
                <BookMarked className={`w-4 h-4 ${inCookbook ? 'text-[#2D5A3D]' : ''}`} />
                <span>{inCookbook ? 'Im Kochbuch' : 'In mein Kochbuch'}</span>
              </button>

              <button
                type="button"
                onClick={onShare}
                className="min-h-[42px] px-3.5 rounded-xl border bg-[#FAF8F5] border-[#E2DDD3] text-[#1F1B16] hover:bg-[#F1EDE6] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
              >
                <Share2 className="w-4 h-4 text-[#5C554C]" />
                <span>Teilen</span>
              </button>

              <button
                type="button"
                onClick={handlePrint}
                className="min-h-[42px] px-3.5 rounded-xl border bg-[#FAF8F5] border-[#E2DDD3] text-[#1F1B16] hover:bg-[#F1EDE6] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
              >
                <Printer className="w-4 h-4 text-[#5C554C]" />
                <span>Drucken</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={pdfBusy}
                className="min-h-[42px] px-3.5 rounded-xl border bg-[#FAF8F5] border-[#E2DDD3] text-[#1F1B16] hover:bg-[#F1EDE6] disabled:opacity-50 text-sm font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
              >
                <FileDown className="w-4 h-4 text-[#5C554C]" />
                <span>{pdfBusy ? 'Erstelle PDF…' : 'PDF herunterladen'}</span>
              </button>
            </div>

            {pdfError && <p className="text-xs text-[#991B1B]">{pdfError}</p>}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onToggleLike}
                className={`min-h-[40px] px-3.5 rounded-xl border text-sm font-medium inline-flex items-center gap-2 cursor-pointer transition-colors tabular-nums ${
                  stats.likedByMe
                    ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                    : 'bg-white border-[#E2DDD3] text-[#4A433B] hover:bg-[#F1EDE6]'
                }`}
                aria-pressed={stats.likedByMe}
              >
                <Heart className={`w-4 h-4 ${stats.likedByMe ? 'fill-[#B91C1C]' : ''}`} />
                <span>{stats.likes}</span>
                <span>{stats.likedByMe ? 'Favorit' : 'Gefällt mir'}</span>
              </button>

              <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5C554C] tabular-nums px-1">
                <Eye className="w-4 h-4" />
                {stats.views} {stats.views === 1 ? 'Aufruf' : 'Aufrufe'}
              </span>

              {(cookedSummary.count > 0 || cookedSummary.cookedByMe) && (
                <span
                  className={`inline-flex items-center gap-1.5 text-sm font-medium tabular-nums px-1 ${
                    cookedSummary.cookedByMe ? 'text-[#2D5A3D]' : 'text-[#5C554C]'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {cookedSummary.count > 0
                    ? `Schon ${cookedSummary.count}× gekocht`
                    : 'Schon gekocht'}
                  {cookedSummary.cookedByMe && cookedSummary.myCookedCount > 1
                    ? ` (du: ${cookedSummary.myCookedCount}×)`
                    : cookedSummary.cookedByMe
                      ? ' (von dir)'
                      : ''}
                </span>
              )}
            </div>
          </div>

          {(hasPersonalEdit || isAdapted) && (
            <div className="flex flex-wrap items-center gap-2 pt-1 print:hidden">
              {hasPersonalEdit && (
                <button
                  type="button"
                  onClick={onEditPersonal}
                  className="min-h-[34px] px-3 rounded-xl bg-[#EBF2ED] border border-[#C6DCCD] text-[#21442D] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#DAE8DE] transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Eigene Anpassung gespeichert
                </button>
              )}

              {isAdapted && (
                <button
                  type="button"
                  onClick={onOpenAssistant}
                  className="min-h-[34px] px-3 rounded-xl bg-[#EBF2ED] border border-[#C6DCCD] text-[#21442D] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#DAE8DE] transition-colors"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  {adaptiveSummary}
                </button>
              )}

              {hasPersonalEdit ? (
                confirmRestore ? (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmRestore(false);
                        onRestoreOriginal();
                      }}
                      className="min-h-[34px] px-3 rounded-xl bg-[#991B1B] hover:bg-[#7F1D1D] text-white text-xs font-semibold cursor-pointer transition-colors"
                    >
                      Ja, wiederherstellen
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRestore(false)}
                      className="min-h-[34px] px-2.5 rounded-xl bg-[#F1EDE6] hover:bg-[#E2DDD3] text-[#1F1B16] text-xs font-medium cursor-pointer transition-colors"
                    >
                      Abbrechen
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmRestore(true)}
                    className="min-h-[34px] px-2.5 rounded-xl bg-[#F1EDE6] hover:bg-[#E2DDD3] text-[#1F1B16] text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Original wiederherstellen
                  </button>
                )
              ) : (
                <button
                  type="button"
                  onClick={onResetAdaptive}
                  className="min-h-[34px] px-2.5 rounded-xl bg-[#F1EDE6] hover:bg-[#E2DDD3] text-[#1F1B16] text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  Original wiederherstellen
                </button>
              )}
            </div>
          )}

          {/* Primary CTAs */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:flex-wrap gap-3 pt-1 print:hidden">
            <button
              type="button"
              onClick={() =>
                onStartWithQuestions ? onStartWithQuestions() : onStartCookMode(0)
              }
              className="min-h-[54px] px-7 rounded-2xl bg-[#2D5A3D] hover:bg-[#21442D] text-white font-semibold text-base flex items-center justify-center gap-2.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              <Play className="w-5 h-5 fill-current" />
              Kochmodus starten
            </button>

            {hasAssistant ? (
              <button
                type="button"
                onClick={onOpenAssistant}
                className="min-h-[54px] px-5 rounded-2xl border border-[#D4CEC3] bg-white hover:bg-[#F7F4EF] text-[#1F1B16] font-semibold text-base flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
              >
                <SlidersHorizontal className="w-5 h-5 text-[#2D5A3D]" />
                Rezept anpassen
              </button>
            ) : (
              <button
                type="button"
                onClick={onEditPersonal}
                className="min-h-[54px] px-5 rounded-2xl border border-[#D4CEC3] bg-white hover:bg-[#F7F4EF] text-[#1F1B16] font-semibold text-base flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
              >
                <Pencil className="w-4 h-4 text-[#2D5A3D]" />
                Rezept anpassen
              </button>
            )}

            {hasAssistant && (
              <button
                type="button"
                onClick={onEditPersonal}
                className="min-h-[42px] px-2 rounded-lg text-sm font-medium text-[#5C554C] hover:text-[#1F1B16] hover:bg-[#F1EDE6] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Pencil className="w-3.5 h-3.5 text-[#2D5A3D]" />
                Zutaten &amp; Schritte selbst anpassen
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Required Equipment / Utensils Overview (only if present on the recipe) */}
      {equipmentList.length > 0 && (
        <section className="bg-white rounded-3xl border border-[#E2DDD3] p-6 mb-8 print:rounded-xl print:p-4 print:mb-4">
          <div className="flex items-center justify-between gap-4 pb-4 mb-4 border-b border-[#E9E4DB]">
            <div className="flex items-center gap-2.5 min-w-0">
              <Wrench className="w-5 h-5 text-[#2D5A3D] shrink-0" aria-hidden="true" />
              <h2 className="font-display text-2xl font-semibold text-[#1F1B16]">
                Benötigte Gegenstände
              </h2>
            </div>
            <span className="text-sm text-[#5C554C] tabular-nums shrink-0 print:hidden">
              {checkedEquipment.size}/{equipmentList.length} bereit
            </span>
          </div>

          <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {equipmentList.map((item, idx) => {
              const isChecked = checkedEquipment.has(idx);
              return (
                <li key={`${item}-${idx}`}>
                  <button
                    type="button"
                    onClick={() => toggleEquipment(idx)}
                    className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-xl border text-left flex items-center gap-3 cursor-pointer transition-colors ${
                      isChecked
                        ? 'bg-[#FAF8F5] border-[#E9E4DB] text-[#8A8277]'
                        : 'bg-white border-[#E2DDD3] hover:bg-[#FAF8F5] hover:border-[#C2B9AA] text-[#1F1B16]'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 transition-colors ${
                        isChecked
                          ? 'bg-[#2D5A3D] text-white'
                          : 'border-2 border-[#C8C0B4] bg-white'
                      }`}
                    >
                      {isChecked && <Check className="w-3 h-3 stroke-[2.5]" />}
                    </span>
                    <span className={`text-sm font-medium leading-snug ${isChecked ? 'line-through' : ''}`}>
                      {item}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Content Grid: Ingredients & Steps */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 print:block print:space-y-5">
        {/* Ingredients Column */}
        <section className="lg:col-span-5">
          <div className="bg-white rounded-3xl border border-[#E2DDD3] p-6 print:rounded-xl print:p-4">
            <div className="flex items-center justify-between gap-4 pb-5 mb-2 border-b border-[#E9E4DB]">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#1F1B16]">Zutaten</h2>
                <p className="text-sm text-[#5C554C] tabular-nums mt-0.5">
                  Für {servings} {recipe.servingsLabel}
                  {servings !== recipe.baseServings && (
                    <button
                      type="button"
                      onClick={() => onChangeServings(recipe.baseServings)}
                      className="ml-2 text-[#2D5A3D] font-medium hover:underline cursor-pointer print:hidden"
                    >
                      Zurücksetzen ({recipe.baseServings})
                    </button>
                  )}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0 print:hidden">
                <button
                  type="button"
                  onClick={() => onChangeServings(Math.max(1, servings - 1))}
                  disabled={servings <= 1}
                  className="min-w-[46px] min-h-[46px] rounded-xl bg-[#F1EDE6] hover:bg-[#E2DDD3] disabled:opacity-40 flex items-center justify-center text-[#1F1B16] cursor-pointer disabled:cursor-not-allowed transition-colors"
                  aria-label="Portionen verringern"
                >
                  <Minus className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => onChangeServings(Math.min(100, servings + 1))}
                  className="min-w-[46px] min-h-[46px] rounded-xl bg-[#2D5A3D] hover:bg-[#21442D] flex items-center justify-center text-white cursor-pointer transition-colors"
                  aria-label="Portionen erhöhen"
                >
                  <Plus className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="divide-y divide-[#E9E4DB]/80">
              {recipe.ingredients.map((ing, idx) => {
                const isChecked = checkedIngredients.has(idx);
                const scaled = formatScaledAmount(ing.amount, recipe.baseServings, servings);
                const amountDisplay = ing.amount === 0 ? ing.unit : `${scaled} ${ing.unit}`.trim();
                const ideaCount = countChangesForIngredient(communityChanges, ing.name);

                return (
                  <div
                    key={`${ing.name}-${idx}`}
                    className="py-3.5 min-h-[52px] flex items-center gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => onToggleIngredient(idx)}
                      className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer group"
                    >
                      <span
                        className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 transition-colors ${
                          isChecked
                            ? 'bg-[#2D5A3D] text-white'
                            : 'border-2 border-[#C8C0B4] bg-white group-hover:border-[#2D5A3D]'
                        }`}
                      >
                        {isChecked && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                      </span>

                      <span className={`flex-1 min-w-0 ${isChecked ? 'line-through text-[#8A8277]' : 'text-[#1F1B16]'}`}>
                        <span className="font-medium text-base block leading-snug">
                          {ing.name}
                          {ing.optional && (
                            <span className="ml-1.5 text-xs font-normal text-[#5C554C]">(optional)</span>
                          )}
                        </span>
                        {ing.note && <span className="text-xs text-[#5C554C] block mt-0.5">{ing.note}</span>}
                      </span>
                    </button>

                    {ideaCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setChangeFilterIngredient((prev) => (prev === ing.name ? null : ing.name));
                          document
                            .getElementById('community-changes-panel')
                            ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                        }}
                        className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold shrink-0 cursor-pointer transition-colors print:hidden ${
                          changeFilterIngredient === ing.name
                            ? 'bg-[#2D5A3D] text-white'
                            : 'bg-[#EBF2ED] text-[#21442D] hover:bg-[#DAE8DE]'
                        }`}
                        title={`${ideaCount} anonymisierte Community-Änderung${ideaCount === 1 ? '' : 'en'} anzeigen`}
                      >
                        {ideaCount} {ideaCount === 1 ? 'Idee' : 'Ideen'}
                      </button>
                    )}

                    <span
                      className={`font-mono font-medium text-base tabular-nums shrink-0 ${
                        isChecked ? 'text-[#8A8277]' : 'text-[#1F1B16]'
                      }`}
                    >
                      {amountDisplay}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <CommunityChangesPanel
            changes={communityChanges}
            ingredients={recipe.ingredients}
            isLoading={changesLoading}
            isSignedIn={notesSignedIn}
            isEmailVerified={notesEmailVerified}
            currentUserId={currentUserId}
            isAdmin={isAdmin}
            filterIngredient={changeFilterIngredient}
            onClearFilter={() => setChangeFilterIngredient(null)}
            onOpenAccount={onOpenAccount}
            onAddChange={onAddCommunityChange}
            onDeleteChange={onDeleteCommunityChange}
            onToggleHideChange={onToggleHideCommunityChange}
          />
        </section>

        {/* Steps Overview Column */}
        <section className="lg:col-span-7">
          <div className="bg-white rounded-3xl border border-[#E2DDD3] p-6 print:rounded-xl print:p-4">
            <div className="flex items-center justify-between gap-4 pb-5 mb-2 border-b border-[#E9E4DB]">
              <h2 className="font-display text-2xl font-semibold text-[#1F1B16]">Schritte</h2>
              <span className="text-sm text-[#5C554C] print:hidden">Tippen zum Starten</span>
            </div>

            <div className="divide-y divide-[#E9E4DB]/80">
              {recipe.steps.map((step, idx) => {
                const StepIcon = getStepIcon(step.icon);
                const activeTimer = getTimerForStep(recipe.id, step.id);
                const remaining = getRemainingMs(activeTimer, step.timerSec);

                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => onStartCookMode(idx)}
                    className="w-full py-4 flex items-start gap-4 text-left hover:bg-[#FAF8F5] rounded-2xl px-2 -mx-2 transition-colors cursor-pointer group"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-[#EBF2ED] text-[#2D5A3D] flex items-center justify-center shrink-0 group-hover:bg-[#2D5A3D] group-hover:text-white transition-colors">
                      <StepIcon className="w-6 h-6 stroke-[1.75]" />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                        <h3 className="font-semibold text-base text-[#1F1B16]">
                          <span className="text-[#5C554C] font-normal tabular-nums mr-1.5">
                            {idx + 1}.
                          </span>
                          {step.title}
                        </h3>
                        <span className="text-xs font-medium text-[#5C554C] tabular-nums shrink-0 flex items-center gap-2">
                          {(step.parallelGroup || step.parallelWith !== undefined) && (
                            <span className="inline-flex items-center gap-1 text-[#2D5A3D] font-semibold">
                              <Layers className="w-3.5 h-3.5" />
                              Parallel
                            </span>
                          )}
                          {activeTimer ? (
                            <span
                              className={`font-mono font-semibold flex items-center gap-1 ${
                                activeTimer.status === 'finished' || activeTimer.phase === 'max'
                                  ? 'text-[#B45309]'
                                  : 'text-[#2D5A3D]'
                              }`}
                            >
                              <TimerIcon className="w-3.5 h-3.5" />
                              {activeTimer.status === 'finished'
                                ? 'Fertig!'
                                : activeTimer.phase === 'max'
                                  ? `Min. erreicht · ${formatCountdownMs(remaining)}`
                                  : formatCountdownMs(remaining)}
                            </span>
                          ) : (
                            <>
                              {step.timerSec && step.timerSec > 0 ? (
                                <span className="inline-flex items-center gap-1">
                                  {step.timerEnabled !== false && (
                                    <TimerIcon className="w-3.5 h-3.5 text-[#2D5A3D]" aria-hidden="true" />
                                  )}
                                  {formatStepDuration(step)}
                                  {step.timerEnabled === false ? ' (ohne Timer)' : ''}
                                </span>
                              ) : (
                                ''
                              )}
                              {step.repeat && step.repeat > 1 ? ` · ${step.repeat}×` : ''}
                            </>
                          )}
                        </span>
                      </div>
                      <p className="text-sm text-[#5C554C] mt-1 leading-relaxed line-clamp-2 print:line-clamp-none">
                        {step.text}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      {/* Nutrition Overview (live calculation + optional manual override) */}
      <NutritionPanel recipe={recipe} servings={servings} />

      {/* Private & opt-in public notes / community comments */}
      <div className="print:hidden">
        <RecipeComments
          comments={comments}
          publicNotes={publicNotes}
          publicDisplayName={publicDisplayName}
          currentUserId={currentUserId}
          isAdmin={isAdmin}
          isSignedIn={notesSignedIn}
          isEmailVerified={notesEmailVerified}
          isLoading={notesLoading}
          publicNotesLoading={publicNotesLoading}
          onOpenAccount={onOpenAccount}
          onOpenAuthorProfile={onOpenAuthorProfile}
          onAdd={onAddComment}
          onUpdate={onUpdateComment}
          onDelete={onDeleteComment}
          onToggleVisibility={onToggleCommentVisibility}
          onToggleHidePublicNote={onToggleHidePublicNote}
        />
      </div>

      {/* Mobile Sticky Bottom CTA */}
      <div className="sm:hidden fixed bottom-0 left-0 right-0 z-30 p-4 pb-safe bg-gradient-to-t from-[#FAF8F5] via-[#FAF8F5] to-transparent print:hidden">
        <button
          type="button"
          onClick={() => (onStartWithQuestions ? onStartWithQuestions() : onStartCookMode(0))}
          className="w-full min-h-[56px] rounded-2xl bg-[#2D5A3D] hover:bg-[#21442D] text-white font-semibold text-base flex items-center justify-center gap-2.5 shadow-lg cursor-pointer"
        >
          <Play className="w-5 h-5 fill-current" />
          Kochmodus starten
        </button>
      </div>
    </div>
  );
}
