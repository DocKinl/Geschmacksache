import { useEffect } from 'react';
import { X, Info } from 'lucide-react';

interface AiDisclaimerModalProps {
  open: boolean;
  onClose: () => void;
}

export function AiDisclaimerModal({ open, onClose }: AiDisclaimerModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-disclaimer-title"
    >
      <div
        className="w-full sm:max-w-lg max-h-[90vh] bg-[#FAF8F5] rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 bg-white border-b border-[#E2DDD3] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Info className="w-5 h-5 text-[#2D5A3D] shrink-0" />
            <h2
              id="ai-disclaimer-title"
              className="font-display text-xl font-semibold text-[#1F1B16] truncate"
            >
              Hinweis zur Nutzung von KI
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[#F1EDE6] hover:bg-[#E2DDD3] flex items-center justify-center text-[#1F1B16] cursor-pointer transition-colors shrink-0"
            aria-label="Hinweis schließen"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-4 text-sm text-[#4A433B] leading-relaxed">
          <p className="text-[#1F1B16]">
            Transparenz ist mir wichtig: Bei der Erstellung, Gestaltung, technischen Umsetzung und
            laufenden Pflege von <strong>Geschmackssache</strong> wurde und wird künstliche
            Intelligenz (KI) unterstützend eingesetzt.
          </p>

          <div className="space-y-3 pt-1">
            <div>
              <h3 className="text-sm font-semibold text-[#1F1B16] mb-1">
                Inhalte &amp; Rezeptbilder
              </h3>
              <p>
                Einzelne Texte, Rezeptstrukturen, Anpassungsvorschläge sowie Vorschaubilder können
                mithilfe von KI erstellt oder überarbeitet worden sein. KI-generierte Rezeptbilder
                sind in der App entsprechend gekennzeichnet (z. B. als „KI-Bild“).
              </p>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-[#1F1B16] mb-1">
                Eigenverantwortung beim Kochen &amp; Backen
              </h3>
              <p>
                Auch wenn Inhalte sorgfältig geprüft werden, können Fehler nicht vollständig
                ausgeschlossen werden. Bitte kontrolliere Mengenangaben, Temperaturen, Gar- und
                Backzeiten sowie Zutatenlisten vor dem Nachkochen kurz selbst – insbesondere bei
                Allergien oder Unverträglichkeiten.
              </p>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-[#1F1B16] mb-1">Deine Daten</h3>
              <p>
                Deine persönlichen Kontodaten, Einstellungen und privaten Notizen werden nicht zur
                automatisierten Erstellung oder Veröffentlichung von Inhalten verwendet.
              </p>
            </div>
          </div>

          <p className="text-xs text-[#6B6257] pt-3 border-t border-[#E2DDD3]">
            Hinweis: Dieser Text dient der allgemeinen Transparenz über den KI-Einsatz und ersetzt
            keine rechtliche Beratung (z. B. für Impressum oder Datenschutzerklärung).
          </p>
        </div>

        <div className="px-5 py-4 pb-safe bg-white border-t border-[#E2DDD3] flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 rounded-xl bg-[#2D5A3D] hover:bg-[#21442D] text-white text-sm font-semibold cursor-pointer transition-colors"
          >
            Verstanden
          </button>
        </div>
      </div>
    </div>
  );
}
