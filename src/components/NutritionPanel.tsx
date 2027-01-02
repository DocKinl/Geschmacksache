import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Flame, Info } from 'lucide-react';
import type { NutritionValues, Recipe } from '../types/recipe';
import {
  calculateRecipeNutrition,
  formatKcal,
  formatMacroGrams,
} from '../utils/nutrition';

type NutritionBasis = 'per-serving' | 'total' | 'per-100g';

interface NutritionPanelProps {
  recipe: Recipe;
  servings: number;
}

export function NutritionPanel({ recipe, servings }: NutritionPanelProps) {
  const [basis, setBasis] = useState<NutritionBasis>('per-serving');
  const [detailsOpen, setDetailsOpen] = useState(false);

  const calc = useMemo(
    () =>
      calculateRecipeNutrition(
        recipe.ingredients,
        recipe.baseServings,
        servings,
        recipe.nutrition,
      ),
    [recipe.ingredients, recipe.baseServings, servings, recipe.nutrition],
  );

  if (!calc.hasData) return null;

  const effectiveBasis: NutritionBasis =
    basis === 'per-100g' && !calc.per100g ? 'per-serving' : basis;

  const values: NutritionValues =
    effectiveBasis === 'total'
      ? calc.total
      : effectiveBasis === 'per-100g' && calc.per100g
        ? calc.per100g
        : calc.perServing;

  const isApprox = calc.source === 'estimated';
  const prefix = isApprox ? 'ca. ' : '';

  const basisLabel =
    effectiveBasis === 'total'
      ? `Gesamtes Rezept (${servings} ${recipe.servingsLabel}${calc.totalWeightGrams > 0 ? `, ca. ${Math.round(calc.totalWeightGrams).toLocaleString('de-DE')} g` : ''})`
      : effectiveBasis === 'per-100g'
        ? 'Pro 100 g (ca.)'
        : `Pro ${recipe.servingsLabel.toLowerCase().includes('stück') ? 'Stück' : 'Portion'} (bei ${servings} ${recipe.servingsLabel})`;

  // Macro calorie share for the compact proportion bar
  const proteinKcal = values.protein * 4;
  const carbsKcal = values.carbs * 4;
  const fatKcal = values.fat * 9;
  const macroSum = proteinKcal + carbsKcal + fatKcal;
  const pct = (v: number) => (macroSum > 0 ? Math.round((v / macroSum) * 100) : 0);
  const proteinPct = pct(proteinKcal);
  const carbsPct = pct(carbsKcal);
  const fatPct = macroSum > 0 ? Math.max(0, 100 - proteinPct - carbsPct) : 0;

  return (
    <section
      className="mt-8 bg-white rounded-3xl border border-[#E2DDD3] p-6 sm:p-8 print:mt-4 print:p-4 print:rounded-xl print:break-inside-avoid"
      aria-label="Nährwerte"
    >
      {/* Header & Basis Switcher */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-5 mb-5 border-b border-[#E9E4DB]">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#1F1B16] flex items-center gap-2.5">
            <Flame className="w-5 h-5 text-[#2D5A3D] shrink-0" aria-hidden="true" />
            Nährwerte
          </h2>
          <p className="text-xs text-[#5C554C] mt-1">
            {basisLabel} ·{' '}
            {isApprox
              ? 'Automatisch aus den Zutaten geschätzt'
              : 'Manuelle Angabe'}
          </p>
        </div>

        <div
          className="inline-flex items-center p-1 rounded-xl bg-[#F1EDE6] border border-[#E2DDD3] self-start print:hidden"
          role="radiogroup"
          aria-label="Bezugsgröße für Nährwerte"
        >
          <button
            type="button"
            role="radio"
            aria-checked={effectiveBasis === 'per-serving'}
            onClick={() => setBasis('per-serving')}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
              effectiveBasis === 'per-serving'
                ? 'bg-white text-[#1F1B16] shadow-xs'
                : 'text-[#5C554C] hover:text-[#1F1B16]'
            }`}
          >
            Pro Portion
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={effectiveBasis === 'total'}
            onClick={() => setBasis('total')}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
              effectiveBasis === 'total'
                ? 'bg-white text-[#1F1B16] shadow-xs'
                : 'text-[#5C554C] hover:text-[#1F1B16]'
            }`}
          >
            Gesamt
          </button>
          {calc.per100g && (
            <button
              type="button"
              role="radio"
              aria-checked={effectiveBasis === 'per-100g'}
              onClick={() => setBasis('per-100g')}
              className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                effectiveBasis === 'per-100g'
                  ? 'bg-white text-[#1F1B16] shadow-xs'
                  : 'text-[#5C554C] hover:text-[#1F1B16]'
              }`}
            >
              Pro 100 g
            </button>
          )}
        </div>
      </div>

      {/* Top Row: Calories Hero + Macro Share Bar */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center pb-5 mb-5 border-b border-[#E9E4DB]">
        <div className="md:col-span-4 flex items-baseline gap-2">
          <span className="font-display text-4xl font-semibold text-[#1F1B16] tabular-nums leading-none">
            {prefix}
            {formatKcal(values.kcal)}
          </span>
          <span className="text-sm font-medium text-[#5C554C]">kcal</span>
        </div>

        <div className="md:col-span-8 space-y-2">
          {macroSum > 0 && (
            <>
              <div
                className="h-3 rounded-full overflow-hidden flex bg-[#F1EDE6]"
                aria-hidden="true"
              >
                {proteinPct > 0 && (
                  <div
                    style={{ width: `${proteinPct}%` }}
                    className="bg-[#2D5A3D] h-full transition-all"
                  />
                )}
                {carbsPct > 0 && (
                  <div
                    style={{ width: `${carbsPct}%` }}
                    className="bg-[#C27D38] h-full transition-all"
                  />
                )}
                {fatPct > 0 && (
                  <div
                    style={{ width: `${fatPct}%` }}
                    className="bg-[#7A6A58] h-full transition-all"
                  />
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-[#4A433B] tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#2D5A3D] shrink-0" />
                  Eiweiß: <strong>{proteinPct} %</strong>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#C27D38] shrink-0" />
                  Kohlenhydrate: <strong>{carbsPct} %</strong>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#7A6A58] shrink-0" />
                  Fett: <strong>{fatPct} %</strong>
                </span>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Big 7 + Ballaststoffe Table */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-10 text-sm">
        <dl className="divide-y divide-[#E9E4DB]">
          <div className="py-2.5 flex items-baseline justify-between gap-4">
            <dt className="font-medium text-[#1F1B16]">Eiweiß</dt>
            <dd className="font-mono font-medium text-[#1F1B16] tabular-nums">
              {prefix}
              {formatMacroGrams(values.protein)}
            </dd>
          </div>
          <div className="py-2.5 flex items-baseline justify-between gap-4">
            <dt className="font-medium text-[#1F1B16]">Kohlenhydrate</dt>
            <dd className="font-mono font-medium text-[#1F1B16] tabular-nums">
              {prefix}
              {formatMacroGrams(values.carbs)}
            </dd>
          </div>
          <div className="py-2 flex items-baseline justify-between gap-4 pl-4 text-xs text-[#5C554C]">
            <dt>davon Zucker</dt>
            <dd className="font-mono tabular-nums">
              {prefix}
              {formatMacroGrams(values.sugar)}
            </dd>
          </div>
          <div className="py-2.5 flex items-baseline justify-between gap-4">
            <dt className="font-medium text-[#1F1B16]">Ballaststoffe</dt>
            <dd className="font-mono font-medium text-[#1F1B16] tabular-nums">
              {prefix}
              {formatMacroGrams(values.fiber)}
            </dd>
          </div>
        </dl>

        <dl className="divide-y divide-[#E9E4DB] border-t border-[#E9E4DB] sm:border-t-0">
          <div className="py-2.5 flex items-baseline justify-between gap-4">
            <dt className="font-medium text-[#1F1B16]">Fett</dt>
            <dd className="font-mono font-medium text-[#1F1B16] tabular-nums">
              {prefix}
              {formatMacroGrams(values.fat)}
            </dd>
          </div>
          <div className="py-2 flex items-baseline justify-between gap-4 pl-4 text-xs text-[#5C554C]">
            <dt>davon gesättigte Fettsäuren</dt>
            <dd className="font-mono tabular-nums">
              {prefix}
              {formatMacroGrams(values.saturatedFat)}
            </dd>
          </div>
          <div className="py-2.5 flex items-baseline justify-between gap-4">
            <dt className="font-medium text-[#1F1B16]">Salz</dt>
            <dd className="font-mono font-medium text-[#1F1B16] tabular-nums">
              {prefix}
              {formatMacroGrams(values.salt)}
            </dd>
          </div>
        </dl>
      </div>

      {/* Author note (when manual override includes a note) */}
      {calc.source === 'manual' && recipe.nutrition?.note && (
        <p className="mt-4 text-xs text-[#5C554C] leading-relaxed">
          Hinweis: {recipe.nutrition.note}
        </p>
      )}

      {/* Honest Transparency / Calculation Details */}
      <div className="mt-5 pt-4 border-t border-[#E9E4DB] print:hidden">
        <button
          type="button"
          onClick={() => setDetailsOpen((o) => !o)}
          className="text-xs font-medium text-[#5C554C] hover:text-[#1F1B16] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          <Info className="w-3.5 h-3.5 text-[#2D5A3D]" />
          <span>
            {detailsOpen
              ? 'Berechnungsdetails ausblenden'
              : calc.source === 'manual'
                ? 'Automatische Berechnung zum Vergleich anzeigen'
                : `Details zur Schätzung (${calc.matchedItems.length} von ${calc.matchedItems.length + calc.unmatchedItems.length} Zutaten mit Menge erkannt)`}
          </span>
          {detailsOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>

        {detailsOpen && (
          <div className="mt-3 p-4 rounded-2xl bg-[#FAF8F5] border border-[#E2DDD3] space-y-3 text-xs text-[#4A433B]">
            {calc.source === 'manual' && calc.estimatedPerServing.kcal > 0 && (
              <p className="pb-2.5 border-b border-[#E2DDD3]">
                Automatische Schätzung aus den Zutaten:{' '}
                <strong className="text-[#1F1B16] tabular-nums">
                  ca. {formatKcal(calc.estimatedPerServing.kcal)} kcal
                </strong>{' '}
                pro Portion (E {formatMacroGrams(calc.estimatedPerServing.protein)} · KH{' '}
                {formatMacroGrams(calc.estimatedPerServing.carbs)} · F{' '}
                {formatMacroGrams(calc.estimatedPerServing.fat)})
              </p>
            )}

            {calc.matchedItems.length > 0 && (
              <div>
                <p className="font-semibold text-[#1F1B16] mb-1.5">
                  Berücksichtigte Zutaten (für {servings} {recipe.servingsLabel}):
                </p>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1">
                  {calc.matchedItems.map((item, i) => (
                    <li key={`${item.name}-${i}`} className="flex items-baseline justify-between gap-2">
                      <span className="truncate">{item.name}</span>
                      <span className="font-mono text-[11px] text-[#5C554C] tabular-nums shrink-0">
                        {Math.round(item.grams)} g · {Math.round(item.kcal)} kcal
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {calc.unmatchedItems.length > 0 && (
              <p className="text-[#92400E]">
                <strong>Nicht erkannt:</strong> {calc.unmatchedItems.join(', ')} (nicht in der
                Schätzung enthalten).
              </p>
            )}

            {calc.unquantifiedItems.length > 0 && (
              <p className="text-[#5C554C]">
                <strong>Ohne feste Menge (n. B.):</strong> {calc.unquantifiedItems.join(', ')}.
              </p>
            )}

            <p className="text-[11px] text-[#6B6257] leading-relaxed">
              Die automatischen Werte basieren auf Durchschnittswerten für gängige Lebensmittel und
              dienen als Orientierung. Abweichungen durch Marke, Garverlust oder Ölmenge beim Braten
              sind möglich.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
