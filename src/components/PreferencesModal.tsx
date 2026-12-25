import { useState, useEffect } from 'react';
import { X, ChefHat, Check, RotateCcw } from 'lucide-react';
import { EquipmentKey, UserPreferences, WorkflowMode } from '../types/recipe';
import {
  DEFAULT_PREFERENCES,
  EQUIPMENT_OPTIONS,
  countEnabledEquipment,
} from '../utils/preferences';

interface PreferencesModalProps {
  open: boolean;
  preferences: UserPreferences;
  onClose: () => void;
  onSave: (next: UserPreferences) => void;
}

export function PreferencesModal({
  open,
  preferences,
  onClose,
  onSave,
}: PreferencesModalProps) {
  const [draft, setDraft] = useState<UserPreferences>(preferences);

  useEffect(() => {
    if (open) {
      setDraft({
        equipment: { ...preferences.equipment },
        defaultWorkflow: preferences.defaultWorkflow,
        preferDryYeast: preferences.preferDryYeast,
      });
    }
  }, [open, preferences]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const toggleEquipment = (key: EquipmentKey) => {
    setDraft((prev) => ({
      ...prev,
      equipment: {
        ...prev.equipment,
        [key]: !prev.equipment[key],
      },
    }));
  };

  const enabledCount = countEnabledEquipment(draft);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Meine Küche und Vorlieben"
    >
      <div
        className="w-full sm:max-w-xl max-h-[92vh] bg-[#FAF8F5] rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 bg-white border-b border-[#E2DDD3] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <ChefHat className="w-5 h-5 text-[#2D5A3D] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-xl font-semibold text-[#1F1B16] truncate">
                Meine Küche &amp; Vorlieben
              </h2>
              <p className="text-xs text-[#5C554C] truncate">
                {enabledCount} von {EQUIPMENT_OPTIONS.length} Geräten aktiviert
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[#F1EDE6] hover:bg-[#E2DDD3] flex items-center justify-center text-[#1F1B16] cursor-pointer shrink-0"
            aria-label="Schließen"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-6">
          <p className="text-sm text-[#5C554C] leading-relaxed">
            Wähle aus, was in deiner Küche steht. Geräte, die du nicht besitzt, werden in den
            Rezeptoptionen automatisch ausgeblendet – du erhältst immer passende Anleitungen (z. B.
            von Hand oder auf dem Backblech).
          </p>

          {/* Equipment Toggles */}
          <section className="space-y-3">
            <h3 className="text-base font-semibold text-[#1F1B16]">Vorhandene Ausstattung</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {EQUIPMENT_OPTIONS.map((opt) => {
                const active = Boolean(draft.equipment[opt.key]);
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => toggleEquipment(opt.key)}
                    aria-pressed={active}
                    className={`min-h-[76px] p-4 rounded-2xl border text-left transition-colors cursor-pointer flex items-start justify-between gap-2.5 ${
                      active
                        ? 'bg-[#EBF2ED] border-[#2D5A3D] text-[#1F1B16]'
                        : 'bg-white border-[#E2DDD3] hover:bg-[#F7F4EF] text-[#1F1B16]'
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-sm block">{opt.label}</span>
                      <span className="text-xs text-[#5C554C] block mt-1 leading-relaxed">
                        {opt.description}
                      </span>
                    </div>
                    <span
                      className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                        active
                          ? 'bg-[#2D5A3D] border-[#2D5A3D] text-white'
                          : 'bg-white border-[#C8C0B4] text-transparent'
                      }`}
                      aria-hidden="true"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Default Workflow */}
          <section className="space-y-3 pt-4 border-t border-[#E2DDD3]">
            <h3 className="text-base font-semibold text-[#1F1B16]">Standard-Arbeitsweise</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(
                [
                  {
                    key: 'mise-en-place' as WorkflowMode,
                    title: 'Erst alles vorbereiten',
                    subtitle: 'Mise en Place-Schritt automatisch voranstellen.',
                  },
                  {
                    key: 'while-cooking' as WorkflowMode,
                    title: 'Direkt loskochen',
                    subtitle: 'Zutaten und Schritte direkt nacheinander abarbeiten.',
                  },
                ] as const
              ).map((opt) => {
                const active = draft.defaultWorkflow === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, defaultWorkflow: opt.key }))}
                    aria-pressed={active}
                    className={`min-h-[68px] p-4 rounded-2xl border text-left transition-colors cursor-pointer flex items-start justify-between gap-2 ${
                      active
                        ? 'bg-[#EBF2ED] border-[#2D5A3D] text-[#1F1B16]'
                        : 'bg-white border-[#E2DDD3] hover:bg-[#F7F4EF] text-[#1F1B16]'
                    }`}
                  >
                    <div>
                      <span className="font-semibold text-sm block">{opt.title}</span>
                      <span className="text-xs text-[#5C554C] block mt-0.5">{opt.subtitle}</span>
                    </div>
                    {active && <Check className="w-4 h-4 text-[#2D5A3D] shrink-0 mt-0.5" />}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Preferred Yeast */}
          <section className="space-y-3 pt-4 border-t border-[#E2DDD3]">
            <h3 className="text-base font-semibold text-[#1F1B16]">Bevorzugte Hefe</h3>
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  { key: false, title: 'Frische Hefe', subtitle: 'Standard im Rezept' },
                  { key: true, title: 'Trockenhefe', subtitle: 'Ca. 1/3 umrechnen' },
                ] as const
              ).map((opt) => {
                const active = draft.preferDryYeast === opt.key;
                return (
                  <button
                    key={String(opt.key)}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, preferDryYeast: opt.key }))}
                    aria-pressed={active}
                    className={`min-h-[64px] p-4 rounded-2xl border text-left transition-colors cursor-pointer flex items-start justify-between gap-2 ${
                      active
                        ? 'bg-[#EBF2ED] border-[#2D5A3D] text-[#1F1B16]'
                        : 'bg-white border-[#E2DDD3] hover:bg-[#F7F4EF] text-[#1F1B16]'
                    }`}
                  >
                    <div>
                      <span className="font-semibold text-sm block">{opt.title}</span>
                      <span className="text-xs text-[#5C554C] block mt-0.5">{opt.subtitle}</span>
                    </div>
                    {active && <Check className="w-4 h-4 text-[#2D5A3D] shrink-0 mt-0.5" />}
                  </button>
                );
              })}
            </div>
          </section>

          <p className="text-xs text-[#6B6257]">
            Deine Küchenausstattung und Vorlieben werden ausschließlich lokal auf diesem Gerät
            gespeichert.
          </p>
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-4 pb-safe bg-white border-t border-[#E2DDD3] flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={() =>
              setDraft({
                equipment: { ...DEFAULT_PREFERENCES.equipment },
                defaultWorkflow: DEFAULT_PREFERENCES.defaultWorkflow,
                preferDryYeast: DEFAULT_PREFERENCES.preferDryYeast,
              })
            }
            className="min-h-[44px] px-3.5 rounded-xl bg-[#F1EDE6] hover:bg-[#E2DDD3] text-sm font-medium text-[#1F1B16] flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Standard
          </button>

          <button
            type="button"
            onClick={() => {
              onSave(draft);
              onClose();
            }}
            className="min-h-[48px] px-6 rounded-xl bg-[#2D5A3D] hover:bg-[#21442D] text-sm font-semibold text-white cursor-pointer whitespace-nowrap"
          >
            Speichern
          </button>
        </div>
      </div>
    </div>
  );
}
