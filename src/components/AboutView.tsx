import {
  ArrowLeft,
  ArrowRight,
  BookMarked,
  ChefHat,
  FileDown,
  Search,
  SlidersHorizontal,
  Sparkles,
  Timer,
  UserCheck,
  Users,
} from 'lucide-react';

interface AboutViewProps {
  onBack: () => void;
  onOpenFinder: () => void;
}

const CORE_POINTS = [
  {
    icon: SlidersHorizontal,
    title: 'Die Rezepte sind nur der Anfang',
    text: 'Dir gefällt ein Rezept? Super. Aber was ist, wenn du etwas ändern möchtest? Kein Problem. Jedes Rezept kannst du nach deinen Vorlieben anpassen: Zutaten, Mengen, Zeiten, Arbeitsschritte – du hast die volle Kontrolle. Und wenn gar nichts mehr geht, kannst du immer zum Original-Rezept wechseln.',
  },
  {
    icon: Users,
    title: 'Helfe der Community',
    text: 'Häufige Änderungen an einem Rezept werden dir neben den Zutaten angezeigt, um dir Inspiration für Neues zu geben. So bekommst du ständig neue Ideen – vielleicht auch für dein nächstes Lieblingsrezept. Deine Änderungen an Rezepten werden ebenfalls anonymisiert für die Community sichtbar gemacht.',
  },
  {
    icon: BookMarked,
    title: 'Erstelle dein eigenes Kochbuch',
    text: 'Dabei liegt es an dir, ob du dein Rezept mit der Community teilen willst oder ob du es nur für dich speichern möchtest. Um ein Rezept zu erstellen, musst du lediglich die Arbeitsschritte anlegen und sie bei Bedarf mit Timern versehen – alle Zutaten sowie die benötigten Utensilien werden automatisch zusammengefasst.',
  },
  {
    icon: ChefHat,
    title: 'Rezepte passend zu deinem Equipment',
    text: 'Nicht jeder hat zu Hause eine voll ausgestattete Profiküche. Daher kannst du bei Geschmackssache sehen, welche Ausrüstung benötigt wird und welche optional ist. Die Ausstattungsliste zeigt dir alles, was du brauchst, damit du dich in Ruhe vorbereiten kannst.',
  },
  {
    icon: UserCheck,
    title: 'Werde zum Superstar – oder auch nicht',
    text: 'Du hast die Kontrolle: Die meisten Funktionen sind optional. So kannst du dir ein vollständiges öffentliches Profil mit all deinen Rezepten erstellen – oder du behältst deine Rezepte nur für dich. Auch bei Notizen zu den Rezepten entscheidest du selbst, was für andere sichtbar sein soll und was privat bleibt.',
  },
  {
    icon: Timer,
    title: 'Struktur ist das A & O',
    text: 'Wenn du ein Rezept nachkochen möchtest, gehst du in den Kochmodus. Dies ist deine zentrale Stelle – jeder Arbeitsschritt wird hier übersichtlich erklärt, falls nötig direkt mit dem passenden Timer. So kannst du dich ganz auf das konzentrieren, was gerade ansteht, und behältst Zutaten sowie die nächsten Schritte jederzeit im Blick.',
  },
];

const EXTRA_HIGHLIGHTS = [
  {
    icon: Search,
    title: 'Rezeptfinder mit Zutaten-Logik',
    text: 'Suche gezielt nach Zutaten, die du zu Hause hast, oder schließe Zutaten aus. Synonyme wie Sahne / Schlagobers oder Tomaten / Paradeiser sowie Einzahl und Mehrzahl (z. B. Ei / Eier) werden automatisch erkannt – und du kannst direkt nach Merkliste oder Kochbuch filtern.',
  },
  {
    icon: Timer,
    title: 'Smarte Timer für Zeitspannen',
    text: 'Bei ungefähren Angaben wie „30–40 Min. backen“ klingelt der Timer nach der Mindestzeit, läuft automatisch weiter bis zur Maximalzeit und klingelt dann erneut. Lange Ruhezeiten lassen sich auch ohne Timer in der Übersicht anzeigen.',
  },
  {
    icon: FileDown,
    title: 'Drucken & PDF-Export',
    text: 'Jedes Rezept lässt sich sauber ohne Navigation oder private Notizen ausdrucken oder direkt als A4-PDF mit deinen aktuell skalierten Mengen herunterladen.',
  },
  {
    icon: Sparkles,
    title: 'Kochlöffel-Bewertung & „Schon gekocht“',
    text: 'Am Ende des Kochmodus kannst du Schwierigkeit und Endergebnis mit 0 bis 10 Kochlöffeln bewerten. Danach zählt das Rezept automatisch als „Schon gekocht“ und deine Einschätzung hilft anderen.',
  },
];

export function AboutView({ onBack, onOpenFinder }: AboutViewProps) {
  return (
    <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 pt-6 pb-16">
      <div className="mb-6">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[40px] px-2 -ml-2 rounded-xl inline-flex items-center gap-1.5 text-sm font-medium text-[#5C554C] hover:text-[#1F1B16] hover:bg-[#F1EDE6] cursor-pointer transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Zur Übersicht
        </button>
      </div>

      {/* Editorial Hero */}
      <header className="max-w-3xl pb-10 border-b border-[#E2DDD3]">
        <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.16em] text-[#2D5A3D] mb-2.5">
          Was ist Geschmackssache?
        </p>
        <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#1F1B16] leading-[1.08]">
          Was steckt hinter Geschmackssache?
        </h1>
        <p className="text-base sm:text-lg text-[#5C554C] leading-relaxed mt-4 max-w-[60ch]">
          Jeder Mensch hat seine eigenen Vorlieben, wenn es ums Kochen und Essen geht. Daher haben
          wir die App so konzipiert, dass sie möglichst individuell anpassbar ist.
        </p>
      </header>

      {/* Core Idea Sections */}
      <section className="py-10 grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-8">
        {CORE_POINTS.map((item) => {
          const Icon = item.icon;
          return (
            <article key={item.title} className="pt-5 border-t border-[#E2DDD3] space-y-2.5">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-xl bg-[#EBF2ED] text-[#2D5A3D] flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5 stroke-[1.75]" aria-hidden="true" />
                </span>
                <h2 className="font-display text-2xl font-semibold text-[#1F1B16] leading-snug">
                  {item.title}
                </h2>
              </div>
              <p className="text-sm sm:text-base text-[#5C554C] leading-relaxed">
                {item.text}
              </p>
            </article>
          );
        })}
      </section>

      {/* Additional Standout Features */}
      <section className="mt-4 pt-10 border-t border-[#E2DDD3]">
        <div className="max-w-2xl mb-8">
          <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.16em] text-[#2D5A3D] mb-2">
            Besondere Funktionen
          </p>
          <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#1F1B16] leading-tight">
            Noch mehr Details für den Alltag in der Küche
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          {EXTRA_HIGHLIGHTS.map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                className="bg-white rounded-3xl border border-[#E2DDD3] p-6 space-y-2.5"
              >
                <div className="flex items-center gap-2.5">
                  <Icon className="w-5 h-5 text-[#2D5A3D] shrink-0" aria-hidden="true" />
                  <h3 className="font-display text-xl font-semibold text-[#1F1B16]">
                    {feat.title}
                  </h3>
                </div>
                <p className="text-sm text-[#5C554C] leading-relaxed">{feat.text}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Bottom CTAs */}
      <section className="mt-12 pt-8 border-t border-[#E2DDD3] flex flex-col sm:flex-row sm:items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[52px] px-6 rounded-2xl bg-[#2D5A3D] hover:bg-[#21442D] text-white font-semibold text-base inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
        >
          Rezepte entdecken
          <ArrowRight className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onOpenFinder}
          className="min-h-[52px] px-6 rounded-2xl bg-white border border-[#D4CEC3] hover:bg-[#F1EDE6] text-[#1F1B16] font-semibold text-base inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
        >
          <Search className="w-4 h-4 text-[#2D5A3D]" />
          Rezeptfinder öffnen
        </button>
      </section>
    </main>
  );
}
