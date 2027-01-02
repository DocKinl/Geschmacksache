import { useMemo, useState } from 'react';
import {
  Users,
  Plus,
  Trash2,
  EyeOff,
  Eye,
  X,
  Lock,
  Sparkles,
} from 'lucide-react';
import type {
  Ingredient,
  RecipeChangeCategory,
  RecipeChangeDraft,
  RecipeChangeItem,
} from '../types/recipe';

interface CommunityChangesPanelProps {
  changes: RecipeChangeItem[];
  ingredients: Ingredient[];
  isLoading: boolean;
  isSignedIn: boolean;
  isEmailVerified: boolean;
  currentUserId: string | null;
  isAdmin: boolean;
  filterIngredient: string | null;
  onClearFilter: () => void;
  onOpenAccount: () => void;
  onAddChange: (draft: RecipeChangeDraft) => Promise<boolean>;
  onDeleteChange: (changeId: string) => Promise<void>;
  onToggleHideChange?: (changeId: string, nextStatus: 'active' | 'hidden') => Promise<void>;
}

const CATEGORY_META: Record<RecipeChangeCategory, { label: string; placeholder: string }> = {
  ingredient: {
    label: 'Zutat',
    placeholder: 'z. B. Dinkelmehl statt Weizenmehl',
  },
  amount: {
    label: 'Menge',
    placeholder: 'z. B. Salz: 10 g → 8 g',
  },
  timing: {
    label: 'Timing',
    placeholder: 'z. B. Backzeit: 30 Min. → 35 Min.',
  },
  equipment: {
    label: 'Ausstattung',
    placeholder: 'z. B. Klappt auch ohne Küchenmaschine',
  },
  tip: {
    label: 'Tipp',
    placeholder: 'z. B. Vor dem Backen kurz mit Wasser besprühen',
  },
};

const CATEGORY_ORDER: RecipeChangeCategory[] = ['ingredient', 'amount', 'timing', 'equipment', 'tip'];

function normalizeText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function matchesIngredientChange(change: RecipeChangeItem, ingredientName: string): boolean {
  const ingKey = normalizeText(ingredientName);
  if (!ingKey) return false;
  if (change.ingredientName && normalizeText(change.ingredientName) === ingKey) {
    return true;
  }
  if (ingKey.length >= 3 && normalizeText(change.summary).includes(ingKey)) {
    return true;
  }
  return false;
}

export function countChangesForIngredient(
  changes: RecipeChangeItem[],
  ingredientName: string,
): number {
  return changes.filter(
    (c) => c.status === 'active' && matchesIngredientChange(c, ingredientName),
  ).length;
}

interface ChangeGroup {
  key: string;
  category: RecipeChangeCategory;
  summary: string;
  ingredientName?: string;
  count: number;
  items: RecipeChangeItem[];
  reasons: string[];
  myItem: RecipeChangeItem | null;
  hasHidden: boolean;
}

export function CommunityChangesPanel({
  changes,
  ingredients,
  isLoading,
  isSignedIn,
  isEmailVerified,
  currentUserId,
  isAdmin,
  filterIngredient,
  onClearFilter,
  onOpenAccount,
  onAddChange,
  onDeleteChange,
  onToggleHideChange,
}: CommunityChangesPanelProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [category, setCategory] = useState<RecipeChangeCategory>('ingredient');
  const [ingredientName, setIngredientName] = useState<string>('');
  const [summary, setSummary] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const canShare = isSignedIn && isEmailVerified;

  const filteredChanges = useMemo(() => {
    if (!filterIngredient) return changes;
    return changes.filter((c) => matchesIngredientChange(c, filterIngredient));
  }, [changes, filterIngredient]);

  const grouped = useMemo<ChangeGroup[]>(() => {
    const map = new Map<string, ChangeGroup>();

    for (const item of filteredChanges) {
      if (item.status === 'hidden' && !isAdmin && item.authorId !== currentUserId) {
        continue;
      }
      const key = `${item.category}::${normalizeText(item.summary)}`;
      const existing = map.get(key);
      if (existing) {
        existing.count += item.status === 'active' ? 1 : 0;
        existing.items.push(item);
        if (item.reason.trim() && !existing.reasons.includes(item.reason.trim())) {
          existing.reasons.push(item.reason.trim());
        }
        if (!existing.myItem && currentUserId && item.authorId === currentUserId) {
          existing.myItem = item;
        }
        if (item.status === 'hidden') existing.hasHidden = true;
        if (!existing.ingredientName && item.ingredientName) {
          existing.ingredientName = item.ingredientName;
        }
      } else {
        map.set(key, {
          key,
          category: item.category,
          summary: item.summary,
          ingredientName: item.ingredientName,
          count: item.status === 'active' ? 1 : 0,
          items: [item],
          reasons: item.reason.trim() ? [item.reason.trim()] : [],
          myItem: currentUserId && item.authorId === currentUserId ? item : null,
          hasHidden: item.status === 'hidden',
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return Date.parse(b.items[0].createdAt) - Date.parse(a.items[0].createdAt);
    });
  }, [filteredChanges, isAdmin, currentUserId]);

  const handleOpenForm = () => {
    if (filterIngredient && !ingredientName) {
      setIngredientName(filterIngredient);
    }
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canShare || !summary.trim() || submitting) return;
    setSubmitting(true);
    try {
      const ok = await onAddChange({
        category,
        summary: summary.trim(),
        reason: reason.trim(),
        ingredientName: ingredientName || undefined,
      });
      if (ok) {
        setSummary('');
        setReason('');
        setIngredientName('');
        setFormOpen(false);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      id="community-changes-panel"
      className="mt-5 bg-[#FAF8F5] rounded-3xl border border-[#E2DDD3] p-5 print:hidden"
      aria-label="Häufige Community-Änderungen"
    >
      <div className="flex items-start justify-between gap-3 pb-3.5 mb-3.5 border-b border-[#E2DDD3]">
        <div className="min-w-0">
          <h3 className="font-display text-lg font-semibold text-[#1F1B16] flex items-center gap-2">
            <Users className="w-4 h-4 text-[#2D5A3D] shrink-0" aria-hidden="true" />
            Community-Änderungen
          </h3>
          <p className="text-xs text-[#5C554C] mt-0.5 leading-relaxed">
            Anonymisiert aus Anpassungen anderer – als Inspiration für dein Rezept.
          </p>
        </div>
        {canShare && !formOpen && (
          <button
            type="button"
            onClick={handleOpenForm}
            className="min-h-[36px] px-3 rounded-xl bg-white border border-[#D4CEC3] hover:bg-[#F1EDE6] text-xs font-semibold text-[#1F1B16] inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 text-[#2D5A3D]" />
            Teilen
          </button>
        )}
      </div>

      {/* Active Ingredient Filter Banner */}
      {filterIngredient && (
        <div className="mb-3 px-3 py-2 rounded-xl bg-[#EBF2ED] border border-[#C6DCCD] flex items-center justify-between gap-2 text-xs text-[#21442D]">
          <span className="font-medium truncate">
            Gefiltert nach Zutat: <strong>{filterIngredient}</strong>
          </span>
          <button
            type="button"
            onClick={onClearFilter}
            className="min-w-[26px] min-h-[26px] rounded-lg hover:bg-[#D5E6DA] flex items-center justify-center shrink-0 cursor-pointer"
            aria-label="Zutatenfilter zurücksetzen"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Inline Share Form */}
      {formOpen && canShare && (
        <form
          onSubmit={handleSubmit}
          className="mb-4 p-4 rounded-2xl bg-white border border-[#D4CEC3] space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#1F1B16]">
              Änderung anonymisiert teilen
            </span>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="w-7 h-7 rounded-lg hover:bg-[#F1EDE6] text-[#5C554C] flex items-center justify-center cursor-pointer"
              aria-label="Formular schließen"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {CATEGORY_ORDER.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`min-h-[32px] px-2.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#2D5A3D] border-[#2D5A3D] text-white'
                      : 'bg-[#FAF8F5] border-[#E2DDD3] text-[#4A433B] hover:bg-[#F1EDE6]'
                  }`}
                >
                  {CATEGORY_META[cat].label}
                </button>
              );
            })}
          </div>

          {ingredients.length > 0 && (category === 'ingredient' || category === 'amount' || category === 'tip') && (
            <div>
              <label className="block text-[11px] font-medium text-[#5C554C] mb-1">
                Betroffene Zutat (optional)
              </label>
              <select
                value={ingredientName}
                onChange={(e) => setIngredientName(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#FAF8F5] border border-[#D4CEC3] text-xs text-[#1F1B16]"
              >
                <option value="">Allgemein / keine bestimmte Zutat</option>
                {ingredients.map((ing, i) => (
                  <option key={`${ing.name}-${i}`} value={ing.name}>
                    {ing.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-medium text-[#5C554C] mb-1">
              Kurzbeschreibung *
            </label>
            <input
              type="text"
              required
              maxLength={200}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder={CATEGORY_META[category].placeholder}
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#FAF8F5] border border-[#D4CEC3] text-sm text-[#1F1B16] placeholder:text-[#8A8277]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#5C554C] mb-1">
              Erfahrung / Begründung (optional)
            </label>
            <textarea
              rows={2}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="z. B. Wird dadurch deutlich nussiger und saftiger."
              className="w-full p-2.5 rounded-xl bg-[#FAF8F5] border border-[#D4CEC3] text-xs text-[#1F1B16] placeholder:text-[#8A8277] resize-y"
            />
          </div>

          <p className="text-[11px] text-[#5C554C] flex items-center gap-1.5">
            <Lock className="w-3 h-3 shrink-0" />
            Wird vollständig anonymisiert ohne deinen Namen angezeigt.
          </p>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="min-h-[38px] px-3 rounded-xl bg-[#F1EDE6] text-xs font-medium text-[#1F1B16] cursor-pointer"
            >
              Abbrechen
            </button>
            <button
              type="submit"
              disabled={!summary.trim() || submitting}
              className="min-h-[38px] px-4 rounded-xl bg-[#2D5A3D] hover:bg-[#21442D] disabled:opacity-45 text-white text-xs font-semibold cursor-pointer"
            >
              {submitting ? 'Teile…' : 'Anonym teilen'}
            </button>
          </div>
        </form>
      )}

      {/* List of aggregated anonymized changes */}
      {isLoading ? (
        <p className="text-xs text-[#5C554C]">Lade Community-Änderungen…</p>
      ) : grouped.length > 0 ? (
        <ul className="space-y-2.5">
          {grouped.map((group) => {
            const firstItem = group.items[0];
            const isHiddenOnly = group.count === 0 && group.hasHidden;
            return (
              <li
                key={group.key}
                className={`p-3 rounded-2xl border bg-white ${
                  isHiddenOnly ? 'border-dashed border-[#D4CEC3] opacity-70' : 'border-[#E2DDD3]'
                }`}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-[#5C554C]">
                        {CATEGORY_META[group.category].label}
                      </span>
                      {group.ingredientName && !filterIngredient && (
                        <>
                          <span className="text-[#C8C0B4]" aria-hidden="true">·</span>
                          <span className="text-[11px] text-[#5C554C] truncate max-w-[140px]">
                            {group.ingredientName}
                          </span>
                        </>
                      )}
                      {isHiddenOnly && (
                        <span className="text-[10px] font-semibold text-[#991B1B]">
                          · Ausgeblendet
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-medium text-[#1F1B16] leading-snug break-words">
                      {group.summary}
                    </p>
                    {group.reasons.length > 0 && (
                      <div className="mt-1.5 space-y-1">
                        {group.reasons.slice(0, 2).map((r, i) => (
                          <p key={i} className="text-xs text-[#5C554C] leading-relaxed">
                            „{r}“
                          </p>
                        ))}
                      </div>
                    )}
                  </div>

                  {group.count > 0 && (
                    <span
                      title={
                        group.count === 1
                          ? '1× anonymisiert geteilt'
                          : `${group.count}× anonymisiert geteilt`
                      }
                      className={`shrink-0 px-2 py-1 rounded-lg text-xs font-mono font-semibold tabular-nums ${
                        group.count >= 2
                          ? 'bg-[#EBF2ED] text-[#21442D]'
                          : 'bg-[#F1EDE6] text-[#5C554C]'
                      }`}
                    >
                      {group.count}×
                    </span>
                  )}
                </div>

                {/* Owner / Admin controls */}
                {(group.myItem || (isAdmin && onToggleHideChange)) && (
                  <div className="mt-2 pt-2 border-t border-[#F1EDE6] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5C554C]">
                    <span>{group.myItem ? 'Enthält deinen anonymen Eintrag' : 'Admin-Aktion'}</span>
                    <div className="flex items-center gap-1.5">
                      {isAdmin && onToggleHideChange && (
                        <button
                          type="button"
                          onClick={() =>
                            void onToggleHideChange(
                              firstItem.id,
                              firstItem.status === 'hidden' ? 'active' : 'hidden',
                            )
                          }
                          className="min-h-[28px] px-2 rounded-lg hover:bg-[#F1EDE6] text-[#5C554C] inline-flex items-center gap-1 cursor-pointer"
                          title={firstItem.status === 'hidden' ? 'Wieder anzeigen' : 'Ausblenden'}
                        >
                          {firstItem.status === 'hidden' ? (
                            <>
                              <Eye className="w-3 h-3" />
                              Einblenden
                            </>
                          ) : (
                            <>
                              <EyeOff className="w-3 h-3" />
                              Ausblenden
                            </>
                          )}
                        </button>
                      )}
                      {group.myItem &&
                        (confirmDeleteId === group.myItem.id ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                const id = group.myItem!.id;
                                setConfirmDeleteId(null);
                                void onDeleteChange(id);
                              }}
                              className="min-h-[28px] px-2 rounded-lg bg-[#991B1B] text-white font-semibold cursor-pointer"
                            >
                              Entfernen
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-[28px] px-2 rounded-lg bg-[#F1EDE6] text-[#1F1B16] cursor-pointer"
                            >
                              Nein
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(group.myItem!.id)}
                            className="min-h-[28px] px-2 rounded-lg hover:bg-[#FEF2F2] hover:text-[#991B1B] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            Meinen entfernen
                          </button>
                        ))}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="text-xs text-[#5C554C] leading-relaxed space-y-2.5">
          <p className="flex items-start gap-2">
            <Sparkles className="w-3.5 h-3.5 text-[#2D5A3D] shrink-0 mt-0.5" />
            <span>
              {filterIngredient
                ? `Für „${filterIngredient}“ gibt es noch keine anonymisierten Community-Änderungen.`
                : 'Noch keine anonymisierten Community-Änderungen vorhanden. Wenn du dieses Rezept anpasst, kannst du deine Ideen direkt teilen.'}
            </span>
          </p>
          {!canShare && (
            <button
              type="button"
              onClick={onOpenAccount}
              className="text-xs font-semibold text-[#2D5A3D] hover:underline cursor-pointer"
            >
              {isSignedIn ? 'E-Mail bestätigen, um Änderungen zu teilen' : 'Anmelden, um Änderungen zu teilen'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
