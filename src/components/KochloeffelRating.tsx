import { useState } from 'react';
import type { RecipeRatingSummary } from '../types/recipe';

interface KochloeffelIconProps {
  filled: boolean;
  activeColorClass: string;
  className?: string;
}

/** Minimalist wooden cooking spoon icon (Kochlöffel). */
export function KochloeffelIcon({ filled, activeColorClass, className = 'w-5 h-5' }: KochloeffelIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={`${className} transition-colors ${filled ? activeColorClass : 'text-[#C8C0B4]'}`}
      aria-hidden="true"
    >
      {/* Oval spoon bowl */}
      <ellipse
        cx="16.2"
        cy="7.8"
        rx="4.1"
        ry="5.1"
        transform="rotate(42 16.2 7.8)"
        fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="1.75"
      />
      {/* Wooden handle */}
      <path
        d="M12.7 11.3L4.4 19.6"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
    </svg>
  );
}

interface ScaleRowProps {
  label: string;
  hintLow: string;
  hintHigh: string;
  average: number | null;
  count: number;
  myValue: number | null;
  activeColorClass: string;
  activeBgClass: string;
  hoverBgClass: string;
  disabled: boolean;
  saving: boolean;
  onSelect: (value: number) => void;
  onClear: () => void;
}

function formatAvg(avg: number): string {
  return avg.toLocaleString('de-DE', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

function KochloeffelScaleRow({
  label,
  hintLow,
  hintHigh,
  average,
  count,
  myValue,
  activeColorClass,
  activeBgClass,
  hoverBgClass,
  disabled,
  saving,
  onSelect,
  onClear,
}: ScaleRowProps) {
  const [hoverValue, setHoverValue] = useState<number | null>(null);
  const displayValue = hoverValue !== null ? hoverValue : myValue;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <span className="text-sm font-semibold text-[#1F1B16]">{label}</span>
        <span className="text-xs text-[#5C554C] tabular-nums">
          {average !== null && count > 0 ? (
            <>
              <strong className="text-[#1F1B16] font-semibold">Ø {formatAvg(average)}</strong>
              {' / 10 '}
              <span>
                ({count} {count === 1 ? 'Wertung' : 'Wertungen'})
              </span>
            </>
          ) : (
            'Noch keine Wertung'
          )}
        </span>
      </div>

      <div
        className="flex flex-wrap items-center gap-0.5 sm:gap-1"
        role="radiogroup"
        aria-label={`${label} (0 bis 10 Kochlöffel)`}
        onMouseLeave={() => setHoverValue(null)}
      >
        {/* Explicit 0-Kochlöffel button */}
        <button
          type="button"
          disabled={saving}
          onClick={() => onSelect(0)}
          onMouseEnter={() => setHoverValue(0)}
          role="radio"
          aria-checked={myValue === 0}
          aria-label={`${label}: 0 von 10 Kochlöffeln`}
          className={`min-w-[34px] min-h-[38px] px-2 rounded-lg text-xs font-mono font-semibold border transition-colors cursor-pointer disabled:opacity-50 ${
            displayValue === 0
              ? `${activeBgClass} border-current ${activeColorClass}`
              : `bg-[#FAF8F5] border-[#E2DDD3] text-[#5C554C] ${hoverBgClass}`
          }`}
        >
          0
        </button>

        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((val) => {
          const filled =
            displayValue !== null
              ? val <= displayValue
              : average !== null && val <= Math.round(average);
          const isMine = myValue !== null && val <= myValue;

          return (
            <button
              key={val}
              type="button"
              disabled={saving}
              onClick={() => onSelect(val)}
              onMouseEnter={() => setHoverValue(val)}
              role="radio"
              aria-checked={myValue === val}
              aria-label={`${label}: ${val} von 10 Kochlöffeln`}
              title={`${val} / 10`}
              className={`min-w-[30px] sm:min-w-[32px] min-h-[38px] rounded-lg flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50 ${hoverBgClass} ${
                isMine && hoverValue === null ? activeBgClass : ''
              }`}
            >
              <KochloeffelIcon
                filled={filled}
                activeColorClass={
                  displayValue === null ? 'text-[#8C8275]' : activeColorClass
                }
                className="w-[19px] h-[19px] sm:w-5 sm:h-5"
              />
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6B6257]">
        <span>
          0 = {hintLow} · 10 = {hintHigh}
        </span>
        {displayValue !== null && !disabled && (
          <span className="inline-flex items-center gap-2 tabular-nums">
            <span className="font-medium text-[#1F1B16]">
              {hoverValue !== null ? `Auswahl: ${hoverValue} / 10` : `Deine Wertung: ${myValue} / 10`}
            </span>
            {hoverValue === null && myValue !== null && (
              <button
                type="button"
                disabled={saving}
                onClick={onClear}
                className="text-[#5C554C] hover:text-[#1F1B16] underline cursor-pointer disabled:opacity-50"
              >
                Löschen
              </button>
            )}
          </span>
        )}
      </div>
    </div>
  );
}

interface KochloeffelRatingProps {
  summary: RecipeRatingSummary;
  isLoading: boolean;
  isSaving: boolean;
  isSignedIn: boolean;
  isEmailVerified: boolean;
  onRate: (category: 'difficulty' | 'result', value: number | null) => void;
  onOpenAccount: () => void;
}

export function KochloeffelRating({
  summary,
  isLoading,
  isSaving,
  isSignedIn,
  isEmailVerified,
  onRate,
  onOpenAccount,
}: KochloeffelRatingProps) {
  const canRate = isSignedIn && isEmailVerified;

  const handleSelect = (category: 'difficulty' | 'result', value: number) => {
    if (!canRate) {
      onOpenAccount();
      return;
    }
    onRate(category, value);
  };

  return (
    <div className="pt-4 border-t border-[#E9E4DB] space-y-4">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#6B6257]">
          Bewertung (0–10 Kochlöffel)
        </h3>
        {isLoading && <span className="text-[11px] text-[#6B6257]">Lade…</span>}
      </div>

      <KochloeffelScaleRow
        label="Schwierigkeit"
        hintLow="sehr einfach"
        hintHigh="sehr anspruchsvoll"
        average={summary.difficultyAvg}
        count={summary.difficultyCount}
        myValue={summary.myRating?.difficulty ?? null}
        activeColorClass="text-[#B45309]"
        activeBgClass="bg-[#FEF3C7]/70"
        hoverBgClass="hover:bg-[#FEF3C7]/60"
        disabled={!canRate}
        saving={isSaving}
        onSelect={(val) => handleSelect('difficulty', val)}
        onClear={() => onRate('difficulty', null)}
      />

      <KochloeffelScaleRow
        label="Endergebnis"
        hintLow="nicht gelungen"
        hintHigh="überragend"
        average={summary.resultAvg}
        count={summary.resultCount}
        myValue={summary.myRating?.result ?? null}
        activeColorClass="text-[#2D5A3D]"
        activeBgClass="bg-[#EBF2ED]"
        hoverBgClass="hover:bg-[#EBF2ED]"
        disabled={!canRate}
        saving={isSaving}
        onSelect={(val) => handleSelect('result', val)}
        onClear={() => onRate('result', null)}
      />

      <p className="text-xs text-[#6B6257]">
        {canRate ? (
          'Deine Kochlöffel-Bewertung wird in deinem Konto gespeichert und fließt anonym in den Durchschnitt ein.'
        ) : (
          <>
            Zum Bewerten bitte{' '}
            <button
              type="button"
              onClick={onOpenAccount}
              className="text-[#2D5A3D] font-medium hover:underline cursor-pointer"
            >
              {isSignedIn ? 'E-Mail-Adresse bestätigen' : 'anmelden'}
            </button>
            . Bewertungen werden anonym gezählt.
          </>
        )}
      </p>
    </div>
  );
}
