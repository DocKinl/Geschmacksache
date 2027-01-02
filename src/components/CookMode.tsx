import { useState, useEffect } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  List,
  Play,
  Pause,
  RotateCcw,
  Check,
  BellRing,
  VolumeX,
  CheckCircle2,
  ListOrdered,
  X,
  Layers,
  ArrowRight,
  SlidersHorizontal,
  Sparkles,
  Lock,
} from 'lucide-react';
import { ActiveTimer, Recipe, RecipeDualRating, RecipeStep } from '../types/recipe';
import { KochloeffelIcon } from './KochloeffelRating';
import { getStepIcon } from '../utils/icons';
import {
  formatCountdownMs,
  formatStepDuration,
  formatTotalDuration,
  stepHasTimer,
} from '../utils/formatters';

interface CookModeProps {
  recipe: Recipe;
  stepIndex: number;
  onChangeStep: (nextIndex: number) => void;
  onExit: () => void;
  onOpenIngredients: () => void;
  getTimerForStep: (recipeId: string, stepId: number) => ActiveTimer | undefined;
  getRemainingMs: (timer: ActiveTimer | undefined, fallbackSec: number | null) => number;
  onStartTimer: (recipe: Recipe, step: RecipeStep, stepIndex: number) => void;
  onPauseTimer: (key: string) => void;
  onResetTimer: (key: string) => void;
  onSilenceTimer: (key: string) => void;
  completedRepeats: Record<string, number>;
  onToggleRepeat: (recipeId: string, stepId: number, round: number) => void;
  hasStickyTimerBar: boolean;
  hasAssistant: boolean;
  isAdapted: boolean;
  adaptiveSummary: string;
  onOpenAssistant: () => void;
  onResetAdaptive: () => void;
  existingRating?: RecipeDualRating | null;
  isSignedIn: boolean;
  isEmailVerified: boolean;
  onOpenAccount: () => void;
  onSubmitCookFeedback: (payload: {
    difficulty: number | null;
    result: number | null;
    note: string;
    noteIsPublic?: boolean;
  }) => Promise<boolean>;
}

export function CookMode({
  recipe,
  stepIndex,
  onChangeStep,
  onExit,
  onOpenIngredients,
  getTimerForStep,
  getRemainingMs,
  onStartTimer,
  onPauseTimer,
  onResetTimer,
  onSilenceTimer,
  completedRepeats,
  onToggleRepeat,
  hasStickyTimerBar,
  hasAssistant,
  isAdapted,
  adaptiveSummary,
  onOpenAssistant,
  onResetAdaptive,
  existingRating,
  isSignedIn,
  isEmailVerified,
  onOpenAccount,
  onSubmitCookFeedback,
}: CookModeProps) {
  const [stepsMenuOpen, setStepsMenuOpen] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  const [fbDifficulty, setFbDifficulty] = useState<number | null>(existingRating?.difficulty ?? null);
  const [fbResult, setFbResult] = useState<number | null>(existingRating?.result ?? null);
  const [fbNote, setFbNote] = useState('');
  const [fbNotePublic, setFbNotePublic] = useState(false);
  const [fbSubmitting, setFbSubmitting] = useState(false);
  const [fbSubmitted, setFbSubmitted] = useState(false);
  const [hoverDiff, setHoverDiff] = useState<number | null>(null);
  const [hoverResult, setHoverResult] = useState<number | null>(null);

  useEffect(() => {
    setFbDifficulty(existingRating?.difficulty ?? null);
    setFbResult(existingRating?.result ?? null);
  }, [existingRating?.difficulty, existingRating?.result, recipe.id]);

  useEffect(() => {
    setShowFeedback(false);
    setFbNote('');
    setFbNotePublic(false);
    setFbSubmitted(false);
  }, [recipe.id]);

  const safeIndex = Math.max(0, Math.min(stepIndex, recipe.steps.length - 1));
  const step = recipe.steps[safeIndex];
  const Icon = getStepIcon(step.icon);
  const totalScreens = recipe.steps.length + 1;
  const progressPercent = showFeedback ? 100 : ((safeIndex + 1) / totalScreens) * 100;

  // Find linked parallel steps (matching parallelWith or same parallelGroup)
  const parallelPeers = recipe.steps
    .map((s, idx) => ({ step: s, index: idx }))
    .filter(({ step: s }) => {
      if (s.id === step.id) return false;
      if (step.parallelWith !== undefined && s.id === step.parallelWith) return true;
      if (step.parallelGroup && s.parallelGroup === step.parallelGroup) return true;
      return false;
    });

  useEffect(() => {
    setImgFailed(false);
  }, [step.imageUrl, safeIndex]);

  // Keyboard navigation (left/right arrows on desktop)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (showFeedback) {
        if (e.key === 'ArrowLeft') setShowFeedback(false);
        return;
      }
      if (e.key === 'ArrowRight') {
        if (safeIndex < recipe.steps.length - 1) onChangeStep(safeIndex + 1);
        else setShowFeedback(true);
      } else if (e.key === 'ArrowLeft' && safeIndex > 0) {
        onChangeStep(safeIndex - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [safeIndex, recipe.steps.length, onChangeStep, showFeedback]);

  const canSubmitFeedback = isSignedIn && isEmailVerified;
  const hasAnyRating = fbDifficulty !== null || fbResult !== null;

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmitFeedback || !hasAnyRating || fbSubmitting) return;
    setFbSubmitting(true);
    try {
      const ok = await onSubmitCookFeedback({
        difficulty: fbDifficulty,
        result: fbResult,
        note: fbNote.trim(),
        noteIsPublic: fbNotePublic,
      });
      if (ok) {
        setFbSubmitted(true);
      }
    } finally {
      setFbSubmitting(false);
    }
  };

  const repeatKey = `${recipe.id}::${step.id}`;
  const doneRounds = completedRepeats[repeatKey] ?? 0;

  const timer = getTimerForStep(recipe.id, step.id);
  const remainingMs = getRemainingMs(timer, step.timerSec);
  const hasTimer = stepHasTimer(step);
  const hasDuration = Boolean(step.timerSec && step.timerSec > 0);
  const hasRange = Boolean(step.timerSec && step.timerMaxSec && step.timerMaxSec > step.timerSec);
  const isRunning = timer?.status === 'running';
  const isPaused = timer?.status === 'paused';
  const isFinished = timer?.status === 'finished';
  const isInMaxPhase = Boolean(hasRange && timer?.phase === 'max' && timer?.status !== 'finished');
  const isMinRinging = Boolean(isInMaxPhase && timer?.minReached && !timer?.silenced && isRunning);
  const targetDurationMs = isInMaxPhase
    ? ((step.timerMaxSec ?? step.timerSec ?? 0) - (step.timerSec ?? 0)) * 1000
    : (step.timerSec ?? 0) * 1000;
  const timerProgress =
    targetDurationMs > 0 ? Math.max(0, Math.min(1, 1 - remainingMs / targetDurationMs)) : 0;

  const isFirst = safeIndex === 0;
  const isLast = safeIndex === recipe.steps.length - 1;

  return (
    <div className={`${hasStickyTimerBar ? 'min-h-[calc(100vh-56px)]' : 'min-h-screen'} flex flex-col bg-[#FAF8F5]`}>
      {/* Compact Cook Mode Top Bar */}
      <div className="bg-[#FAF8F5]/95 backdrop-blur-sm border-b border-[#E2DDD3]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onExit}
            className="min-h-[44px] px-3 -ml-2 flex items-center gap-1.5 text-sm font-medium text-[#1F1B16] hover:bg-[#F1EDE6] rounded-xl cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
            <span className="hidden sm:inline">Rezept</span>
          </button>

          <div className="flex-1 min-w-0 text-center">
            <div className="text-sm font-semibold text-[#1F1B16] truncate">{recipe.title}</div>
            <div className="text-xs text-[#5C554C] tabular-nums">
              {showFeedback ? 'Feedback & Abschluss' : `Schritt ${safeIndex + 1} von ${recipe.steps.length}`}
            </div>
          </div>

          <div className="flex items-center gap-1 -mr-2 shrink-0">
            {hasAssistant && (
              <button
                type="button"
                onClick={onOpenAssistant}
                className="min-w-[44px] min-h-[44px] px-2.5 flex items-center justify-center gap-1.5 text-sm font-medium text-[#2D5A3D] hover:bg-[#EBF2ED] rounded-xl cursor-pointer transition-colors"
                aria-label="Rezept anpassen"
                title="Rezept anpassen / Assistent"
              >
                <SlidersHorizontal className="w-5 h-5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setStepsMenuOpen(true)}
              className="min-h-[44px] px-3 flex items-center gap-1.5 text-sm font-medium text-[#1F1B16] hover:bg-[#F1EDE6] rounded-xl cursor-pointer transition-colors whitespace-nowrap shrink-0"
              aria-label="Alle Schritte anzeigen"
            >
              <ListOrdered className="w-5 h-5" />
              <span className="hidden sm:inline">Schritte</span>
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="h-1.5 bg-[#E9E4DB] w-full overflow-hidden">
          <div
            className="h-full bg-[#2D5A3D] transition-all duration-300 ease-out"
            style={{ width: `${progressPercent}%` }}
            role="progressbar"
            aria-valuenow={showFeedback ? totalScreens : safeIndex + 1}
            aria-valuemin={1}
            aria-valuemax={totalScreens}
          />
        </div>
      </div>

      {/* Main Step Card Focus Area or Final Feedback Screen */}
      {showFeedback ? (
        <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 pt-6 pb-32 flex flex-col">
          <article className="bg-white rounded-3xl border border-[#E2DDD3] shadow-sm p-6 sm:p-9 space-y-6">
            {fbSubmitted ? (
              <div className="text-center py-6 space-y-4">
                <div className="w-16 h-16 rounded-2xl bg-[#EBF2ED] text-[#2D5A3D] flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-9 h-9" />
                </div>
                <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#1F1B16]">
                  Als „Schon gekocht“ gezählt!
                </h1>
                <p className="text-base text-[#5C554C] max-w-md mx-auto leading-relaxed">
                  Vielen Dank für dein Feedback zu <strong>{recipe.title}</strong>. Deine Bewertung
                  wurde gespeichert
                  {fbNote.trim()
                    ? fbNotePublic
                      ? ' und deine öffentliche Notiz geteilt'
                      : ' und deine private Notiz im Konto abgelegt'
                    : ''}
                  .
                </p>
                <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={onExit}
                    className="min-h-[52px] px-6 rounded-2xl bg-[#2D5A3D] hover:bg-[#21442D] text-white font-semibold text-base cursor-pointer transition-colors"
                  >
                    Zurück zum Rezept
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-start gap-4">
                  <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-[#EBF2ED] text-[#2D5A3D] flex items-center justify-center shrink-0">
                    <Sparkles className="w-7 h-7 sm:w-8 sm:h-8 stroke-[1.75]" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[#2D5A3D]">
                      Letzter Schritt · Feedback
                    </span>
                    <h1 className="font-display text-2xl sm:text-4xl font-semibold text-[#1F1B16] leading-tight mt-1">
                      Geschafft – lass es dir schmecken!
                    </h1>
                    <p className="text-sm sm:text-base text-[#5C554C] mt-1.5 leading-relaxed">
                      Gib kurz deine Kochlöffel-Bewertung ab – damit zählt das Rezept automatisch
                      als <strong>„Schon gekocht“</strong>.
                    </p>
                  </div>
                </div>

                {!canSubmitFeedback ? (
                  <div className="p-5 rounded-2xl bg-[#FAF8F5] border border-[#E2DDD3] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div className="flex items-start gap-3 text-sm text-[#4A433B] leading-relaxed">
                      <Lock className="w-4 h-4 text-[#5C554C] shrink-0 mt-0.5" />
                      <span>
                        {isSignedIn
                          ? 'Bitte bestätige deine E-Mail-Adresse, um deine Bewertung zu speichern und das Rezept als „Schon gekocht“ zu markieren.'
                          : 'Melde dich kurz an, damit deine Bewertung gespeichert und das Rezept in deinem Konto als „Schon gekocht“ gezählt wird.'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={onOpenAccount}
                      className="min-h-[44px] px-5 rounded-xl bg-[#2D5A3D] hover:bg-[#21442D] text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                    >
                      {isSignedIn ? 'Konto prüfen' : 'Anmelden / Konto'}
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleFeedbackSubmit} className="space-y-6 pt-2">
                    {/* Schwierigkeit 0–10 */}
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <label className="text-sm font-semibold text-[#1F1B16]">
                          Schwierigkeit (0–10 Kochlöffel)
                        </label>
                        <span className="text-xs font-mono text-[#5C554C] tabular-nums">
                          {hoverDiff !== null
                            ? `${hoverDiff} / 10`
                            : fbDifficulty !== null
                              ? `${fbDifficulty} / 10`
                              : 'nicht gewählt'}
                        </span>
                      </div>
                      <div
                        className="flex flex-wrap items-center gap-0.5 sm:gap-1"
                        role="radiogroup"
                        aria-label="Schwierigkeit bewerten (0 bis 10 Kochlöffel)"
                        onMouseLeave={() => setHoverDiff(null)}
                      >
                        <button
                          type="button"
                          onClick={() => setFbDifficulty(0)}
                          onMouseEnter={() => setHoverDiff(0)}
                          role="radio"
                          aria-checked={fbDifficulty === 0}
                          className={`min-w-[36px] min-h-[42px] px-2 rounded-lg text-xs font-mono font-semibold border cursor-pointer transition-colors ${
                            (hoverDiff ?? fbDifficulty) === 0
                              ? 'bg-[#FEF3C7]/80 border-[#B45309] text-[#B45309]'
                              : 'bg-[#FAF8F5] border-[#E2DDD3] text-[#5C554C] hover:bg-[#FEF3C7]/50'
                          }`}
                        >
                          0
                        </button>
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((val) => {
                          const active = (hoverDiff ?? fbDifficulty) !== null && val <= (hoverDiff ?? fbDifficulty ?? -1);
                          return (
                            <button
                              key={val}
                              type="button"
                              onClick={() => setFbDifficulty(val)}
                              onMouseEnter={() => setHoverDiff(val)}
                              role="radio"
                              aria-checked={fbDifficulty === val}
                              aria-label={`Schwierigkeit ${val} von 10`}
                              className="min-w-[32px] sm:min-w-[36px] min-h-[42px] rounded-lg flex items-center justify-center hover:bg-[#FEF3C7]/60 cursor-pointer transition-colors"
                            >
                              <KochloeffelIcon
                                filled={active}
                                activeColorClass="text-[#B45309]"
                                className="w-5 h-5"
                              />
                            </button>
                          );
                        })}
                      </div>
                      <p className="text-[11px] text-[#6B6257]">
                        0 = sehr einfach · 10 = sehr anspruchsvoll
                      </p>
                    </div>

                    {/* Endergebnis 0–10 */}
                    <div className="space-y-2 pt-4 border-t border-[#E9E4DB]">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <label className="text-sm font-semibold text-[#1F1B16]">
                          Endergebnis (0–10 Kochlöffel)
                        </label>
                        <span className="text-xs font-mono text-[#5C554C] tabular-nums">
                          {hoverResult !== null
                            ? `${hoverResult} / 10`
                            : fbResult !== null
                              ? `${fbResult} / 10`
                              : 'nicht gewählt'}
                        </span>
                      </div>
                      <div
                        className="flex flex-wrap items-center gap-0.5 sm:gap-1"
                        role="radiogroup"
                        aria-label="Endergebnis bewerten (0 bis 10 Kochlöffel)"
                        onMouseLeave={() => setHoverResult(null)}
                      >
                        <button
                          type="button"
                          onClick={() => setFbResult(0)}
                          onMouseEnter={() => setHoverResult(0)}
                          role="radio"
                          aria-checked={fbResult === 0}
                          className={`min-w-[36px] min-h-[42px] px-2 rounded-lg text-xs font-mono font-semibold border cursor-pointer transition-colors ${
                            (hoverResult ?? fbResult) === 0
                              ? 'bg-[#EBF2ED] border-[#2D5A3D] text-[#2D5A3D]'
                              : 'bg-[#FAF8F5] border-[#E2DDD3] text-[#5C554C] hover:bg-[#EBF2ED]'
                          }`}
                        >
                          0
                        </button>
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((val) => {
                          const active = (hoverResult ?? fbResult) !== null && val <= (hoverResult ?? fbResult ?? -1);
                          return (
                            <button
                              key={val}
                              type="button"
                              onClick={() => setFbResult(val)}
                              onMouseEnter={() => setHoverResult(val)}
                              role="radio"
                              aria-checked={fbResult === val}
                              aria-label={`Endergebnis ${val} von 10`}
                              className="min-w-[32px] sm:min-w-[36px] min-h-[42px] rounded-lg flex items-center justify-center hover:bg-[#EBF2ED] cursor-pointer transition-colors"
                            >
                              <KochloeffelIcon
                                filled={active}
                                activeColorClass="text-[#2D5A3D]"
                                className="w-5 h-5"
                              />
                            </button>
                          );
                        })}
                      </div>
                      <p className="text-[11px] text-[#6B6257]">
                        0 = nicht gelungen · 10 = überragend
                      </p>
                    </div>

                    {/* Optional note with private/public switch */}
                    <div className="space-y-2 pt-4 border-t border-[#E9E4DB]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label htmlFor="cook-feedback-note" className="text-sm font-semibold text-[#1F1B16]">
                          Eigene Notiz (optional)
                        </label>
                        <div
                          className="inline-flex items-center p-0.5 rounded-lg bg-[#F1EDE6] border border-[#E2DDD3]"
                          role="radiogroup"
                          aria-label="Sichtbarkeit der Notiz"
                        >
                          <button
                            type="button"
                            role="radio"
                            aria-checked={!fbNotePublic}
                            onClick={() => setFbNotePublic(false)}
                            className={`min-h-[30px] px-2.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                              !fbNotePublic ? 'bg-white text-[#1F1B16]' : 'text-[#5C554C]'
                            }`}
                          >
                            Privat
                          </button>
                          <button
                            type="button"
                            role="radio"
                            aria-checked={fbNotePublic}
                            onClick={() => setFbNotePublic(true)}
                            className={`min-h-[30px] px-2.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                              fbNotePublic ? 'bg-[#2D5A3D] text-white' : 'text-[#5C554C]'
                            }`}
                          >
                            Öffentlich
                          </button>
                        </div>
                      </div>
                      <textarea
                        id="cook-feedback-note"
                        rows={2}
                        maxLength={2000}
                        value={fbNote}
                        onChange={(e) => setFbNote(e.target.value)}
                        placeholder="z. B. „5 Minuten länger gebacken – perfekt geworden!“"
                        className="w-full p-3.5 rounded-2xl bg-[#FAF8F5] border border-[#D4CEC3] text-sm sm:text-base text-[#1F1B16] placeholder:text-[#8A8277] resize-y"
                      />
                      <p className="text-[11px] text-[#6B6257]">
                        {fbNotePublic
                          ? 'Wird als öffentliche Notiz unter deinem Anzeigenamen geteilt.'
                          : 'Wird ausschließlich in deinem Konto unter „Deine privaten Notizen“ gespeichert.'}
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-2">
                      <button
                        type="submit"
                        disabled={!hasAnyRating || fbSubmitting}
                        className="min-h-[54px] px-6 rounded-2xl bg-[#2D5A3D] hover:bg-[#21442D] disabled:opacity-45 text-white font-semibold text-base flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed transition-colors"
                      >
                        <CheckCircle2 className="w-5 h-5" />
                        {fbSubmitting ? 'Speichere…' : 'Bewerten & als gekocht zählen'}
                      </button>
                      <button
                        type="button"
                        onClick={onExit}
                        className="min-h-[48px] px-4 rounded-xl text-sm font-medium text-[#5C554C] hover:text-[#1F1B16] hover:bg-[#F1EDE6] cursor-pointer transition-colors"
                      >
                        Ohne Bewertung schließen
                      </button>
                    </div>
                  </form>
                )}
              </>
            )}
          </article>
        </main>
      ) : (
      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 pt-5 pb-32 flex flex-col">
        {/* Compact active adaptation status chip */}
        {isAdapted && (
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenAssistant}
              className="min-h-[34px] px-3 rounded-xl bg-[#EBF2ED] border border-[#C6DCCD] text-[#21442D] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#DAE8DE] transition-colors"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              {adaptiveSummary}
            </button>
            <button
              type="button"
              onClick={onResetAdaptive}
              className="min-h-[34px] px-2.5 rounded-xl bg-white border border-[#E2DDD3] hover:bg-[#F1EDE6] text-[#1F1B16] text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              Zurücksetzen
            </button>
          </div>
        )}

        {/* Optional Step Photo above the card */}
        {step.imageUrl && !imgFailed && (
          <div className="mb-5 rounded-2xl overflow-hidden bg-[#F1EDE6] border border-[#E2DDD3] aspect-[16/9] max-h-[300px]">
            <img
              src={step.imageUrl}
              alt={step.title}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          </div>
        )}

        <article className="bg-white rounded-3xl border border-[#E2DDD3] shadow-sm p-6 sm:p-9 flex-1 flex flex-col">
          {/* Icon + Step Title */}
          <div className="flex items-start gap-4 sm:gap-5 mb-5">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-[#EBF2ED] text-[#2D5A3D] flex items-center justify-center shrink-0">
              <Icon className="w-9 h-9 sm:w-11 sm:h-11 stroke-[1.75]" aria-hidden="true" />
            </div>
            <div className="min-w-0 pt-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium text-[#5C554C] tabular-nums">
                <span>
                  Schritt {safeIndex + 1} von {recipe.steps.length}
                  {hasDuration ? ` · ${formatStepDuration(step)}` : ''}
                  {hasDuration && !hasTimer ? ' (ohne Timer)' : ''}
                </span>
                {parallelPeers.length > 0 && (
                  <span className="inline-flex items-center gap-1 text-[#2D5A3D] font-semibold">
                    <span aria-hidden="true">·</span>
                    <Layers className="w-3.5 h-3.5" />
                    Parallel ausführen
                  </span>
                )}
              </div>
              <h1 className="font-display text-2xl sm:text-4xl font-semibold text-[#1F1B16] leading-tight mt-1">
                {step.title}
              </h1>
            </div>
          </div>

          {/* Instruction Prose */}
          <p className="text-lg sm:text-xl leading-relaxed text-[#2D2720] max-w-[62ch] whitespace-pre-line">
            {step.text}
          </p>

          {/* Repeat Counters (if step.repeat > 1) */}
          {step.repeat && step.repeat > 1 && (
            <div className="mt-7 pt-6 border-t border-[#E9E4DB]">
              <div className="flex items-center justify-between gap-3 mb-3">
                <span className="text-sm font-semibold text-[#1F1B16]">
                  Durchgänge abhaken
                </span>
                <span className="font-mono text-sm font-semibold text-[#2D5A3D] tabular-nums">
                  {doneRounds} / {step.repeat} erledigt
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {Array.from({ length: step.repeat }, (_, i) => {
                  const round = i + 1;
                  const checked = round <= doneRounds;
                  return (
                    <button
                      key={round}
                      type="button"
                      onClick={() => onToggleRepeat(recipe.id, step.id, round)}
                      className={`min-h-[52px] px-4 rounded-xl font-semibold text-base tabular-nums flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                        checked
                          ? 'bg-[#2D5A3D] text-white'
                          : 'bg-[#F1EDE6] hover:bg-[#E5DFD5] text-[#1F1B16]'
                      }`}
                    >
                      {checked && <Check className="w-4 h-4 stroke-[2.5]" />}
                      {round}/{step.repeat}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Embedded Kitchen Timer Module for current step */}
          {hasTimer && (
            <div
              className={`mt-7 pt-6 border-t border-[#E9E4DB] rounded-2xl transition-colors ${
                isFinished || isMinRinging
                  ? 'p-5 bg-[#FEF3C7] border border-[#F59E0B] mt-7'
                  : isInMaxPhase
                    ? 'p-5 bg-[#FAF8F5] border border-[#D4CEC3] mt-7'
                    : ''
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-sm font-medium text-[#5C554C]">
                    {isFinished ? (
                      <>
                        <BellRing className="w-4 h-4 text-[#B45309]" />
                        <span className="text-[#92400E] font-semibold">
                          {hasRange
                            ? `Maximalzeit erreicht (${formatTotalDuration(step.timerMaxSec!)}) – Timer abgelaufen!`
                            : 'Timer abgelaufen!'}
                        </span>
                      </>
                    ) : isMinRinging ? (
                      <>
                        <BellRing className="w-4 h-4 text-[#B45309]" />
                        <span className="text-[#92400E] font-semibold">
                          Mindestzeit erreicht ({formatTotalDuration(step.timerSec!)}) – läuft weiter bis {formatTotalDuration(step.timerMaxSec!)}
                        </span>
                      </>
                    ) : isInMaxPhase && isRunning ? (
                      <span className="text-[#B45309] font-semibold">
                        Verlängerung bis {formatTotalDuration(step.timerMaxSec!)} läuft
                      </span>
                    ) : isRunning ? (
                      <span className="text-[#2D5A3D] font-semibold">
                        {hasRange
                          ? `1. Alarm nach ${formatTotalDuration(step.timerSec!)} · max. ${formatTotalDuration(step.timerMaxSec!)}`
                          : 'Timer läuft im Hintergrund'}
                      </span>
                    ) : isPaused ? (
                      <span className="text-[#B45309] font-semibold">
                        {isInMaxPhase ? 'Verlängerung pausiert' : 'Timer pausiert'}
                      </span>
                    ) : (
                      <span>
                        {hasRange
                          ? `Timer: ${formatStepDuration(step)} (klingelt bei ${formatTotalDuration(step.timerSec!)} & ${formatTotalDuration(step.timerMaxSec!)})`
                          : 'Timer für diesen Schritt'}
                      </span>
                    )}
                  </div>
                  <div
                    className={`font-mono text-4xl sm:text-5xl font-semibold tabular-nums tracking-tight mt-1 ${
                      isFinished || isMinRinging ? 'text-[#92400E]' : 'text-[#1F1B16]'
                    }`}
                  >
                    {formatCountdownMs(remainingMs)}
                  </div>
                </div>

                {/* Big Touch Timer Controls */}
                <div className="flex items-center gap-2.5 flex-wrap">
                  {isFinished ? (
                    <>
                      {!timer?.silenced && (
                        <button
                          type="button"
                          onClick={() => timer && onSilenceTimer(timer.key)}
                          className="min-h-[54px] px-5 rounded-2xl bg-[#B45309] hover:bg-[#92400E] text-white font-semibold text-base flex items-center gap-2 cursor-pointer transition-colors"
                        >
                          <VolumeX className="w-5 h-5" />
                          Ton aus
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => timer && onResetTimer(timer.key)}
                        className="min-h-[54px] px-5 rounded-2xl bg-[#1F1B16] hover:bg-[#352F27] text-white font-semibold text-base flex items-center gap-2 cursor-pointer transition-colors"
                      >
                        <RotateCcw className="w-5 h-5" />
                        Zurücksetzen
                      </button>
                    </>
                  ) : (
                    <>
                      {isMinRinging && (
                        <button
                          type="button"
                          onClick={() => timer && onSilenceTimer(timer.key)}
                          className="min-h-[54px] px-5 rounded-2xl bg-[#B45309] hover:bg-[#92400E] text-white font-semibold text-base flex items-center gap-2 cursor-pointer transition-colors"
                        >
                          <VolumeX className="w-5 h-5" />
                          Ton aus (läuft weiter)
                        </button>
                      )}
                      {isRunning ? (
                        <button
                          type="button"
                          onClick={() => timer && onPauseTimer(timer.key)}
                          className={`min-h-[54px] min-w-[140px] px-6 rounded-2xl font-semibold text-base flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                            isMinRinging
                              ? 'bg-[#1F1B16] hover:bg-[#352F27] text-white'
                              : 'bg-[#B45309] hover:bg-[#92400E] text-white'
                          }`}
                        >
                          <Pause className="w-5 h-5" />
                          Pause
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onStartTimer(recipe, step, safeIndex)}
                          className="min-h-[54px] min-w-[140px] px-6 rounded-2xl bg-[#2D5A3D] hover:bg-[#21442D] text-white font-semibold text-base flex items-center justify-center gap-2 cursor-pointer transition-colors"
                        >
                          <Play className="w-5 h-5" />
                          {isPaused ? 'Fortsetzen' : 'Start'}
                        </button>
                      )}

                      {(isRunning || isPaused) && (
                        <button
                          type="button"
                          onClick={() => timer && onResetTimer(timer.key)}
                          className="min-h-[54px] px-4 rounded-2xl bg-[#F1EDE6] hover:bg-[#E2DDD3] text-[#1F1B16] font-semibold text-base flex items-center justify-center gap-2 cursor-pointer transition-colors"
                          aria-label="Timer zurücksetzen"
                        >
                          <RotateCcw className="w-5 h-5" />
                          <span className="hidden sm:inline">{isInMaxPhase ? 'Fertig / Stop' : 'Reset'}</span>
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* Subtle progress track for active timer */}
              {(isRunning || isPaused) && (
                <div className="mt-4 h-2 bg-[#E9E4DB] rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      isInMaxPhase || !isRunning ? 'bg-[#B45309]' : 'bg-[#2D5A3D]'
                    }`}
                    style={{ width: `${timerProgress * 100}%` }}
                  />
                </div>
              )}
            </div>
          )}

          {/* Linked Parallel Steps with Independent Timers */}
          {parallelPeers.length > 0 && (
            <div className="mt-7 pt-6 border-t border-[#E9E4DB] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1F1B16]">
                  <Layers className="w-4 h-4 text-[#2D5A3D]" />
                  Parallel dazu ausführen
                </span>
                <span className="text-xs text-[#5C554C]">Unabhängiger Timer</span>
              </div>

              {parallelPeers.map(({ step: peer, index: peerIdx }) => {
                const PeerIcon = getStepIcon(peer.icon);
                const peerTimer = getTimerForStep(recipe.id, peer.id);
                const peerRemainingMs = getRemainingMs(peerTimer, peer.timerSec);
                const peerRunning = peerTimer?.status === 'running';
                const peerPaused = peerTimer?.status === 'paused';
                const peerFinished = peerTimer?.status === 'finished';
                const peerHasRange = Boolean(
                  peer.timerSec && peer.timerMaxSec && peer.timerMaxSec > peer.timerSec,
                );
                const peerMinRinging = Boolean(
                  peerHasRange && peerTimer?.phase === 'max' && peerTimer?.minReached && !peerTimer?.silenced && peerRunning,
                );

                return (
                  <div
                    key={peer.id}
                    className={`rounded-2xl p-4 sm:p-5 border transition-colors ${
                      peerFinished || peerMinRinging
                        ? 'bg-[#FEF3C7] border-[#F59E0B]'
                        : 'bg-[#FAF8F5] border-[#E2DDD3]'
                    }`}
                  >
                    <div className="flex items-start gap-3.5">
                      <div className="w-11 h-11 rounded-xl bg-[#EBF2ED] text-[#2D5A3D] flex items-center justify-center shrink-0">
                        <PeerIcon className="w-5 h-5 stroke-[1.75]" />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <h2 className="font-semibold text-base text-[#1F1B16]">
                            <span className="text-[#5C554C] font-normal tabular-nums mr-1.5">
                              {peerIdx + 1}.
                            </span>
                            {peer.title}
                          </h2>
                          <button
                            type="button"
                            onClick={() => onChangeStep(peerIdx)}
                            className="text-xs font-semibold text-[#2D5A3D] hover:underline flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            Anzeigen
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <p className="text-sm text-[#5C554C] mt-1 leading-relaxed">{peer.text}</p>
                      </div>
                    </div>

                    {stepHasTimer(peer) && (
                      <div className="mt-4 pt-3 border-t border-[#E2DDD3]/80 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                        <div>
                          <div className="text-xs font-medium text-[#5C554C]">
                            {peerFinished
                              ? 'Timer abgelaufen!'
                              : peerMinRinging
                                ? `Mindestzeit erreicht – läuft bis ${formatTotalDuration(peer.timerMaxSec!)}`
                                : peerRunning
                                  ? peerTimer?.phase === 'max' && peerHasRange
                                    ? `Verlängerung bis ${formatTotalDuration(peer.timerMaxSec!)}`
                                    : 'Läuft parallel im Hintergrund'
                                  : peerPaused
                                    ? 'Pausiert'
                                    : `Dauer: ${formatStepDuration(peer)}`}
                          </div>
                          <div
                            className={`font-mono text-3xl font-semibold tabular-nums mt-0.5 ${
                              peerFinished || peerMinRinging ? 'text-[#92400E]' : 'text-[#1F1B16]'
                            }`}
                          >
                            {formatCountdownMs(peerRemainingMs)}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 flex-wrap">
                          {peerFinished ? (
                            <>
                              {!peerTimer?.silenced && (
                                <button
                                  type="button"
                                  onClick={() => peerTimer && onSilenceTimer(peerTimer.key)}
                                  className="min-h-[48px] px-4 rounded-xl bg-[#B45309] hover:bg-[#92400E] text-white font-semibold text-sm flex items-center gap-1.5 cursor-pointer"
                                >
                                  <VolumeX className="w-4 h-4" />
                                  Ton aus
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => peerTimer && onResetTimer(peerTimer.key)}
                                className="min-h-[48px] px-4 rounded-xl bg-[#1F1B16] hover:bg-[#352F27] text-white font-semibold text-sm flex items-center gap-1.5 cursor-pointer"
                              >
                                <RotateCcw className="w-4 h-4" />
                                Reset
                              </button>
                            </>
                          ) : (
                            <>
                              {peerMinRinging && (
                                <button
                                  type="button"
                                  onClick={() => peerTimer && onSilenceTimer(peerTimer.key)}
                                  className="min-h-[48px] px-4 rounded-xl bg-[#B45309] hover:bg-[#92400E] text-white font-semibold text-sm flex items-center gap-1.5 cursor-pointer"
                                >
                                  <VolumeX className="w-4 h-4" />
                                  Ton aus
                                </button>
                              )}
                              {peerRunning ? (
                                <button
                                  type="button"
                                  onClick={() => peerTimer && onPauseTimer(peerTimer.key)}
                                  className={`min-h-[48px] min-w-[120px] px-4 rounded-xl font-semibold text-sm flex items-center justify-center gap-1.5 cursor-pointer ${
                                    peerMinRinging
                                      ? 'bg-[#1F1B16] hover:bg-[#352F27] text-white'
                                      : 'bg-[#B45309] hover:bg-[#92400E] text-white'
                                  }`}
                                >
                                  <Pause className="w-4 h-4" />
                                  Pause
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => onStartTimer(recipe, peer, peerIdx)}
                                  className="min-h-[48px] min-w-[120px] px-4 rounded-xl bg-[#2D5A3D] hover:bg-[#21442D] text-white font-semibold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
                                >
                                  <Play className="w-4 h-4" />
                                  {peerPaused ? 'Weiter' : 'Start'}
                                </button>
                              )}

                              {(peerRunning || peerPaused) && (
                                <button
                                  type="button"
                                  onClick={() => peerTimer && onResetTimer(peerTimer.key)}
                                  className="min-h-[48px] px-3.5 rounded-xl bg-[#F1EDE6] hover:bg-[#E2DDD3] text-[#1F1B16] font-semibold text-sm flex items-center justify-center cursor-pointer"
                                  aria-label="Parallelen Timer zurücksetzen"
                                >
                                  <RotateCcw className="w-4 h-4" />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Subtle footer info when no timer */}
          {!hasTimer && parallelPeers.length === 0 && (
            <div className="mt-auto pt-8 text-sm text-[#5C554C]">
              {hasDuration
                ? `Dauer: ${formatStepDuration(step)} (kein Timer aktiviert) – weiter, sobald du bereit bist.`
                : 'Kein Timer nötig – weiter, sobald du bereit bist.'}
            </div>
          )}
        </article>
      </main>
      )}

      {/* Fixed Bottom Thumb-Zone Navigation Bar */}
      <div className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E2DDD3] pb-safe">
        <div className="max-w-3xl mx-auto px-3 sm:px-6 pt-3 flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              if (showFeedback) {
                setShowFeedback(false);
              } else {
                onChangeStep(safeIndex - 1);
              }
            }}
            disabled={!showFeedback && isFirst}
            className="min-h-[56px] px-4 sm:px-5 rounded-2xl bg-[#F1EDE6] hover:bg-[#E2DDD3] disabled:opacity-35 text-[#1F1B16] font-semibold text-base flex items-center justify-center gap-1 cursor-pointer disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
          >
            <ChevronLeft className="w-5 h-5" />
            Zurück
          </button>

          <button
            type="button"
            onClick={onOpenIngredients}
            className="min-h-[56px] flex-1 px-3 rounded-2xl border border-[#D4CEC3] bg-white hover:bg-[#F7F4EF] text-[#1F1B16] font-semibold text-base flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
          >
            <List className="w-5 h-5 text-[#2D5A3D]" />
            Zutaten
          </button>

          {showFeedback ? (
            <button
              type="button"
              onClick={onExit}
              className="min-h-[56px] px-5 sm:px-6 rounded-2xl bg-[#1F1B16] hover:bg-[#352F27] text-white font-semibold text-base flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              Schließen
            </button>
          ) : isLast ? (
            <button
              type="button"
              onClick={() => setShowFeedback(true)}
              className="min-h-[56px] px-5 sm:px-6 rounded-2xl bg-[#2D5A3D] hover:bg-[#21442D] text-white font-semibold text-base flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              <CheckCircle2 className="w-5 h-5" />
              Zum Feedback
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onChangeStep(safeIndex + 1)}
              className="min-h-[56px] px-5 sm:px-6 rounded-2xl bg-[#2D5A3D] hover:bg-[#21442D] text-white font-semibold text-base flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              Weiter
              <ChevronRight className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Step Jump Sheet */}
      {stepsMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] p-0 sm:p-4"
          onClick={() => setStepsMenuOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Schritte auswählen"
        >
          <div
            className="w-full sm:max-w-lg max-h-[80vh] bg-[#FAF8F5] rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-sheet-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[#E2DDD3] flex items-center justify-between">
              <h2 className="font-display text-xl font-semibold text-[#1F1B16]">
                Alle Schritte
              </h2>
              <button
                type="button"
                onClick={() => setStepsMenuOpen(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-[#F1EDE6] hover:bg-[#E2DDD3] cursor-pointer"
                aria-label="Schließen"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-y-auto divide-y divide-[#E2DDD3]/70 px-3 py-2">
              {recipe.steps.map((s, idx) => {
                const StepIco = getStepIcon(s.icon);
                const active = idx === safeIndex;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      onChangeStep(idx);
                      setStepsMenuOpen(false);
                    }}
                    className={`w-full px-3 py-3.5 rounded-2xl flex items-center gap-3.5 text-left cursor-pointer transition-colors ${
                      active ? 'bg-[#EBF2ED] text-[#1F1B16]' : 'hover:bg-white text-[#1F1B16]'
                    }`}
                  >
                    <span
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        active ? 'bg-[#2D5A3D] text-white' : 'bg-[#F1EDE6] text-[#5C554C]'
                      }`}
                    >
                      <StepIco className="w-5 h-5" />
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="font-semibold text-sm block truncate">
                        {idx + 1}. {s.title}
                      </span>
                      <span className="text-xs text-[#5C554C] block">
                        {s.timerSec && s.timerSec > 0
                          ? `${formatStepDuration(s)}${s.timerEnabled === false ? ' (ohne Timer)' : ''}`
                          : 'Ohne Timer'}
                        {s.repeat && s.repeat > 1 ? ` · ${s.repeat}×` : ''}
                        {s.parallelGroup || s.parallelWith ? ' · Parallel' : ''}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
