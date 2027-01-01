import { useEffect } from 'react';
import { X, Scale, ShieldCheck } from 'lucide-react';

export type LegalTab = 'impressum' | 'datenschutz';

interface LegalModalProps {
  open: boolean;
  tab: LegalTab;
  onChangeTab: (tab: LegalTab) => void;
  onClose: () => void;
}

export function LegalModal({ open, tab, onChangeTab, onClose }: LegalModalProps) {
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
      aria-labelledby="legal-modal-title"
    >
      <div
        className="w-full sm:max-w-2xl max-h-[90vh] bg-[#FAF8F5] rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 bg-white border-b border-[#E2DDD3] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {tab === 'impressum' ? (
              <Scale className="w-5 h-5 text-[#2D5A3D] shrink-0" />
            ) : (
              <ShieldCheck className="w-5 h-5 text-[#2D5A3D] shrink-0" />
            )}
            <h2
              id="legal-modal-title"
              className="font-display text-xl font-semibold text-[#1F1B16] truncate"
            >
              {tab === 'impressum' ? 'Impressum' : 'Datenschutzerklärung'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[#F1EDE6] hover:bg-[#E2DDD3] flex items-center justify-center text-[#1F1B16] cursor-pointer transition-colors shrink-0"
            aria-label="Fenster schließen"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Clean underline tabs */}
        <div className="px-5 bg-white border-b border-[#E2DDD3] flex gap-6 shrink-0">
          <button
            type="button"
            onClick={() => onChangeTab('impressum')}
            className={`py-3 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
              tab === 'impressum'
                ? 'border-[#2D5A3D] text-[#1F1B16]'
                : 'border-transparent text-[#5C554C] hover:text-[#1F1B16]'
            }`}
          >
            Impressum
          </button>
          <button
            type="button"
            onClick={() => onChangeTab('datenschutz')}
            className={`py-3 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
              tab === 'datenschutz'
                ? 'border-[#2D5A3D] text-[#1F1B16]'
                : 'border-transparent text-[#5C554C] hover:text-[#1F1B16]'
            }`}
          >
            Datenschutzerklärung
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-5 text-sm text-[#4A433B] leading-relaxed">
          <div className="p-3.5 rounded-2xl bg-[#F3EFE8] border border-[#E2DDD3] text-xs text-[#4A433B]">
            <strong>Entwurf mit Platzhaltern:</strong> Bitte ergänze alle Angaben in eckigen
            Klammern vor der öffentlichen Freischaltung und prüfe die Texte bei Bedarf juristisch.
          </div>

          {tab === 'impressum' ? (
            <>
              <section className="space-y-1.5">
                <h3 className="font-display text-lg font-semibold text-[#1F1B16]">
                  Angaben gemäß § 18 Abs. 1 MStV / § 5 DDG
                </h3>
                <p>
                  [Vorname Nachname]
                  <br />
                  [Straße und Hausnummer]
                  <br />
                  [PLZ Ort]
                  <br />
                  [Land, z. B. Deutschland]
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-display text-lg font-semibold text-[#1F1B16]">Kontakt</h3>
                <p>
                  E-Mail: [E-Mail-Adresse, z. B. hallo@geschmackssache.app]
                  <br />
                  Telefon (optional / bei kommerzieller Nutzung erforderlich): [Telefonnummer]
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-display text-lg font-semibold text-[#1F1B16]">
                  Verantwortlich für den Inhalt nach § 18 Abs. 2 MStV
                </h3>
                <p>
                  [Vorname Nachname]
                  <br />
                  [Anschrift wie oben]
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-display text-lg font-semibold text-[#1F1B16]">
                  Hinweis zum Projekt &amp; zur Haftung
                </h3>
                <p>
                  Geschmackssache ist derzeit ein nicht-kommerzielles Rezept-Projekt [Status ggf.
                  anpassen]. Alle Rezepte, Mengen, Zeiten und Hinweise werden mit Sorgfalt
                  erstellt; eine Gewähr für Vollständigkeit, Richtigkeit oder Eignung bei Allergien
                  und Unverträglichkeiten wird nicht übernommen.
                </p>
              </section>
            </>
          ) : (
            <>
              <section className="space-y-1.5">
                <h3 className="font-display text-lg font-semibold text-[#1F1B16]">
                  1. Verantwortliche Stelle
                </h3>
                <p>
                  Verantwortlich für die Datenverarbeitung auf dieser Website bzw. App ist:
                  <br />
                  [Vorname Nachname], [Straße und Hausnummer], [PLZ Ort]
                  <br />
                  E-Mail: [E-Mail-Adresse, z. B. hallo@geschmackssache.app]
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-display text-lg font-semibold text-[#1F1B16]">
                  2. Hosting &amp; Bereitstellung der App
                </h3>
                <p>
                  Diese App wird aktuell über <strong>GitHub Pages</strong> (GitHub, Inc., 88 Colin
                  P. Kelly Jr. Street, San Francisco, CA 94107, USA) ausgeliefert [bei Umzug auf
                  eigenes Hosting hier Anbieter, Anschrift und Serverstandort ergänzen]. Beim
                  Aufruf können technisch notwendige Server-Zugriffsdaten (z. B. IP-Adresse,
                  Zeitpunkt, Browsertyp) verarbeitet werden, um die Seite sicher und stabil
                  bereitzustellen (Art. 6 Abs. 1 lit. f DSGVO).
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-display text-lg font-semibold text-[#1F1B16]">
                  3. Schriftarten (lokal eingebettet)
                </h3>
                <p>
                  Alle verwendeten Schriftarten (Fraunces, Plus Jakarta Sans, IBM Plex Mono) sind
                  <strong> lokal direkt in die App eingebettet</strong>. Beim Laden der Schriften
                  findet keine Verbindung zu externen Servern wie Google Fonts statt.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-display text-lg font-semibold text-[#1F1B16]">
                  4. Benutzerkonto, Anmeldung &amp; Datenbank (Firebase)
                </h3>
                <p>
                  Für freiwillige Benutzerkonten, Anmeldung (Google-Login oder E-Mail/Passwort) und
                  die Speicherung von Rezepten sowie persönlichen Kücheneinstellungen nutzt diese
                  App <strong>Firebase Authentication</strong> und <strong>Cloud Firestore</strong>{' '}
                  (Google Ireland Limited, Gordon House, Barrow Street, Dublin 4, Irland).
                </p>
                <p>
                  Anmeldedaten (E-Mail-Adresse, Passwort-Hash bzw. Login-Kennung) werden strikt
                  getrennt vom öffentlichen Profil verwaltet. Du entscheidest selbst, ob du
                  öffentlich mit einem <strong>Alias</strong>, deinem <strong>Klarnamen</strong>{' '}
                  oder <strong>anonym</strong> angezeigt wirst. Private Kücheneinstellungen und
                  Favoriten sind nur für dein eigenes Konto zugänglich. Rechtsgrundlage ist Art. 6
                  Abs. 1 lit. b bzw. lit. a DSGVO.
                </p>
                <p>
                  Eine Übermittlung an verbundene Google-Unternehmen in die USA kann nicht
                  ausgeschlossen werden; Google stützt sich dabei u. a. auf das EU-U.S. Data Privacy
                  Framework bzw. EU-Standardvertragsklauseln.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-display text-lg font-semibold text-[#1F1B16]">
                  5. Lokaler Browser-Speicher &amp; Cookies
                </h3>
                <p>
                  Diese App setzt <strong>keine Werbe-, Analyse- oder Tracking-Cookies</strong> ein.
                  Technisch notwendige Einstellungen (z. B. laufende Timer, Offline-Zwischenspeicher
                  der Rezepte, eigene Notizen, Favoriten und Küchenausstattung) werden im lokalen
                  Speicher deines Browsers (<code>localStorage</code> /{' '}
                  <code>sessionStorage</code>) abgelegt und können dort jederzeit gelöscht werden.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-display text-lg font-semibold text-[#1F1B16]">
                  6. Speicherdauer &amp; Kontolöschung
                </h3>
                <p>
                  Deine Kontodaten und gespeicherten Profileinstellungen werden so lange gespeichert,
                  wie dein Konto besteht. Du kannst dein Konto samt Profildaten und privater
                  Einstellungen jederzeit direkt im Bereich <strong>„Mein Konto“</strong> löschen.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-display text-lg font-semibold text-[#1F1B16]">
                  7. Deine Rechte nach der DSGVO
                </h3>
                <p>
                  Du hast jederzeit das Recht auf Auskunft (Art. 15), Berichtigung (Art. 16),
                  Löschung (Art. 17), Einschränkung der Verarbeitung (Art. 18), Datenübertragbarkeit
                  (Art. 20) sowie Widerspruch (Art. 21 DSGVO). Zudem steht dir ein Beschwerderecht
                  bei einer Datenschutz-Aufsichtsbehörde zu.
                </p>
              </section>

              <p className="text-xs text-[#6B6257] pt-2 border-t border-[#E2DDD3]">
                Stand: [Monat Jahr] · [Hinweis: Bei Einbindung von YouTube-Videos, Kontaktformularen
                oder Analyse-Tools diese Erklärung vor dem Livegang entsprechend erweitern.]
              </p>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-4 pb-safe bg-white border-t border-[#E2DDD3] flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 rounded-xl bg-[#2D5A3D] hover:bg-[#21442D] text-white text-sm font-semibold cursor-pointer transition-colors"
          >
            Schließen
          </button>
        </div>
      </div>
    </div>
  );
}
