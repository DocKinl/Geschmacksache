import type { Ingredient, Recipe, RecipeChangeDraft } from '../types/recipe';
import { formatScaledAmount, formatStepDuration } from './formatters';

function normalizeKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function formatIngAmount(ing: Ingredient): string {
  if (!ing.amount || ing.amount <= 0) {
    return ing.unit.trim() || 'n. B.';
  }
  return `${formatScaledAmount(ing.amount, 1, 1)} ${ing.unit}`.trim();
}

/**
 * Generates concise, anonymized German community change summaries by comparing
 * the original recipe with a user's personal edit.
 * Never includes personal identifiers or free-form private text.
 */
export function computeAnonymizedRecipeChanges(
  original: Recipe,
  edited: Recipe,
  maxItems = 6,
): RecipeChangeDraft[] {
  const drafts: RecipeChangeDraft[] = [];
  const seen = new Set<string>();

  const pushDraft = (draft: RecipeChangeDraft) => {
    const cleanSummary = draft.summary.trim().slice(0, 200);
    if (!cleanSummary) return;
    const dedupeKey = `${draft.category}::${normalizeKey(cleanSummary)}`;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    drafts.push({
      ...draft,
      summary: cleanSummary,
      reason: draft.reason?.trim().slice(0, 500) ?? '',
      ingredientName: draft.ingredientName?.trim().slice(0, 120) || undefined,
    });
  };

  // 1. Compare ingredients
  const origIngMap = new Map<string, Ingredient>();
  original.ingredients.forEach((ing) => {
    const k = normalizeKey(ing.name);
    if (k) origIngMap.set(k, ing);
  });

  const editIngMap = new Map<string, Ingredient>();
  edited.ingredients.forEach((ing) => {
    const k = normalizeKey(ing.name);
    if (k) editIngMap.set(k, ing);
  });

  // Amount/unit adjustments on matching ingredients
  for (const [key, origIng] of origIngMap.entries()) {
    const nextIng = editIngMap.get(key);
    if (!nextIng) continue;
    const amountDiff = Math.abs((origIng.amount || 0) - (nextIng.amount || 0)) > 0.001;
    const unitDiff = normalizeKey(origIng.unit) !== normalizeKey(nextIng.unit);
    if (amountDiff || unitDiff) {
      pushDraft({
        category: 'amount',
        ingredientName: origIng.name,
        summary: `${origIng.name}: ${formatIngAmount(origIng)} → ${formatIngAmount(nextIng)}`,
      });
    }
  }

  // Added & removed ingredients (pair single/positional replacements cleanly)
  const removed = original.ingredients.filter((i) => !editIngMap.has(normalizeKey(i.name)));
  const added = edited.ingredients.filter((i) => !origIngMap.has(normalizeKey(i.name)));

  const pairCount = Math.min(removed.length, added.length);
  for (let i = 0; i < pairCount; i++) {
    const oldIng = removed[i];
    const newIng = added[i];
    pushDraft({
      category: 'ingredient',
      ingredientName: oldIng.name,
      summary: `${newIng.name} statt ${oldIng.name}`,
    });
  }
  for (let i = pairCount; i < removed.length; i++) {
    const oldIng = removed[i];
    pushDraft({
      category: 'ingredient',
      ingredientName: oldIng.name,
      summary: `Ohne ${oldIng.name}`,
    });
  }
  for (let i = pairCount; i < added.length; i++) {
    const newIng = added[i];
    const amt = newIng.amount > 0 ? `${formatIngAmount(newIng)} ` : '';
    pushDraft({
      category: 'ingredient',
      summary: `Zusätzlich: ${amt}${newIng.name}`,
    });
  }

  // 2. Compare equipment changes
  const origEquip = new Set((original.equipment ?? []).map((e) => normalizeKey(e)));
  const editEquip = new Set((edited.equipment ?? []).map((e) => normalizeKey(e)));
  for (const item of original.equipment ?? []) {
    if (!editEquip.has(normalizeKey(item))) {
      pushDraft({
        category: 'equipment',
        summary: `Ohne ${item}`,
      });
    }
  }
  for (const item of edited.equipment ?? []) {
    if (!origEquip.has(normalizeKey(item))) {
      pushDraft({
        category: 'equipment',
        summary: `Mit ${item}`,
      });
    }
  }

  // 3. Compare step timing changes (by step id)
  const origStepById = new Map(original.steps.map((s) => [s.id, s]));
  for (const nextStep of edited.steps) {
    const origStep = origStepById.get(nextStep.id);
    if (!origStep) continue;
    const minChanged = (origStep.timerSec ?? 0) !== (nextStep.timerSec ?? 0);
    const maxChanged = (origStep.timerMaxSec ?? 0) !== (nextStep.timerMaxSec ?? 0);
    if (minChanged || maxChanged) {
      const oldLabel = origStep.timerSec ? formatStepDuration(origStep) : 'ohne Zeitangabe';
      const newLabel = nextStep.timerSec ? formatStepDuration(nextStep) : 'ohne Zeitangabe';
      if (oldLabel !== newLabel) {
        const stepTitle = (origStep.title || `Schritt`).slice(0, 50);
        pushDraft({
          category: 'timing',
          summary: `${stepTitle}: ${oldLabel} → ${newLabel}`,
        });
      }
    }
  }

  return drafts.slice(0, maxItems);
}
