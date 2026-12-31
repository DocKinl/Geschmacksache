import { useState, useEffect, useRef } from 'react';
import {
  X,
  Copy,
  Download,
  Upload,
  Check,
  AlertCircle,
  RotateCcw,
  RefreshCw,
  ExternalLink,
  Trash2,
  GitCommitHorizontal,
  ShieldCheck,
} from 'lucide-react';
import { Recipe } from '../types/recipe';
import { parseAndValidateRecipesJson } from '../utils/formatters';
import {
  GITHUB_TOKEN_SESSION_KEY,
  GitHubRepoConfig,
  loadGitHubConfig,
  saveGitHubConfig,
} from '../config/appConfig';

export type JsonModalTab = 'import' | 'export' | 'github';

interface JsonImportExportModalProps {
  open: boolean;
  initialTab: JsonModalTab;
  recipes: Recipe[];
  onClose: () => void;
  onImport: (incoming: Recipe[], mode: 'merge' | 'replace') => void;
  onResetDefaults: () => void;
  onReloadFromRepo: () => Promise<boolean>;
  hasUnpublishedChanges?: boolean;
  onCommittedToRepo?: () => void;
}

function encodeUtf8Base64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

/**
 * Strips Vite-hashed bundled image URLs before saving into public/data/recipes.json
 * so cover images keep resolving dynamically via getRecipeCoverImage().
 */
function prepareRecipesForRepository(recipes: Recipe[]): Recipe[] {
  return recipes.map((r) => {
    const url = r.imageUrl?.trim();
    if (!url || !/^https?:\/\//i.test(url)) {
      const { imageUrl: _omitted, ...rest } = r;
      return rest;
    }
    return r;
  });
}

function encodeRepoPath(path: string): string {
  return path
    .split('/')
    .map((segment) => segment.trim())
    .filter(Boolean)
    .map(encodeURIComponent)
    .join('/');
}

function loadSessionToken(): string {
  try {
    return sessionStorage.getItem(GITHUB_TOKEN_SESSION_KEY) ?? '';
  } catch {
    return '';
  }
}

export function JsonImportExportModal({
  open,
  initialTab,
  recipes,
  onClose,
  onImport,
  onResetDefaults,
  onReloadFromRepo,
  hasUnpublishedChanges = false,
  onCommittedToRepo,
}: JsonImportExportModalProps) {
  const [tab, setTab] = useState<JsonModalTab>(initialTab);
  const [pasteText, setPasteText] = useState('');
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // GitHub sync state (non-secret repo config + session-only optional token)
  const [repoConfig, setRepoConfig] = useState<GitHubRepoConfig>(() => loadGitHubConfig());
  const [githubToken, setGithubToken] = useState<string>(() => loadSessionToken());
  const [commitMessage, setCommitMessage] = useState('chore: Rezepte aktualisiert');
  const [syncing, setSyncing] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [commitSuccess, setCommitSuccess] = useState<{ url?: string; message: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setError(null);
    setCopied(false);
    setConfirmReset(false);
    setCommitSuccess(null);
    setRepoConfig(loadGitHubConfig());
    setGithubToken(loadSessionToken());
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const exportedJson = JSON.stringify(recipes, null, 2);
  const repoRecipesJson = JSON.stringify(prepareRecipesForRepository(recipes), null, 2) + '\n';

  const cleanOwner = repoConfig.owner.trim();
  const cleanRepo = repoConfig.repo.trim();
  const cleanBranch = repoConfig.branch.trim() || 'main';
  const cleanPath = repoConfig.path.trim().replace(/^\/+/, '');
  const encodedPath = encodeRepoPath(cleanPath);
  const encodedBranchPath = encodeRepoPath(cleanBranch);
  const githubEditUrl = `https://github.com/${encodeURIComponent(cleanOwner)}/${encodeURIComponent(cleanRepo)}/edit/${encodedBranchPath}/${encodedPath}`;
  const githubBlobUrl = `https://github.com/${encodeURIComponent(cleanOwner)}/${encodeURIComponent(cleanRepo)}/blob/${encodedBranchPath}/${encodedPath}`;

  const updateRepoConfig = (patch: Partial<GitHubRepoConfig>) => {
    setRepoConfig((prev) => {
      const next = { ...prev, ...patch };
      saveGitHubConfig(next);
      return next;
    });
  };

  const handleTokenChange = (next: string) => {
    setGithubToken(next);
    setCommitSuccess(null);
    try {
      if (next.trim()) {
        sessionStorage.setItem(GITHUB_TOKEN_SESSION_KEY, next.trim());
      } else {
        sessionStorage.removeItem(GITHUB_TOKEN_SESSION_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  };

  const handleClearToken = () => {
    handleTokenChange('');
  };

  const handleImportSubmit = () => {
    setError(null);
    const result = parseAndValidateRecipesJson(pasteText);
    if (!result.valid || !result.recipes) {
      setError(result.error || 'Import fehlgeschlagen.');
      return;
    }
    onImport(result.recipes, importMode);
    setPasteText('');
    onClose();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPasteText(reader.result);
        setError(null);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(exportedJson);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setError('Kopieren nicht möglich – bitte markiere den Text manuell.');
    }
  };

  const triggerDownload = (content: string, filename: string) => {
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleCommitToGitHub = async () => {
    setError(null);
    setCommitSuccess(null);

    const token = githubToken.trim();
    if (!cleanOwner || !cleanRepo || !cleanBranch || !cleanPath) {
      setError('Bitte fülle Repository-Besitzer, Name, Branch und Dateipfad vollständig aus.');
      return;
    }
    if (!token) {
      setError('Bitte gib zuerst deinen Fine-Grained GitHub-Token ein (nur für diese Sitzung).');
      return;
    }

    const message = commitMessage.trim() || 'chore: Rezepte aktualisiert';
    const apiUrl = `https://api.github.com/repos/${encodeURIComponent(cleanOwner)}/${encodeURIComponent(cleanRepo)}/contents/${encodedPath}`;
    const headers: HeadersInit = {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
    };

    setSyncing(true);
    try {
      // 1. Read existing file SHA if present (no-store prevents stale SHA 409 conflicts on consecutive commits)
      let existingSha: string | undefined;
      const getRes = await fetch(`${apiUrl}?ref=${encodeURIComponent(cleanBranch)}`, {
        method: 'GET',
        cache: 'no-store',
        headers,
      });

      if (getRes.ok) {
        const meta = (await getRes.json()) as { sha?: string } | unknown[];
        if (Array.isArray(meta)) {
          setError(
            `Der Pfad „${cleanPath}“ ist ein Ordner, keine Datei. Bitte gib z. B. public/data/recipes.json an.`,
          );
          return;
        }
        existingSha = meta.sha;
      } else if (getRes.status === 404) {
        existingSha = undefined; // File will be created on first commit
      } else if (getRes.status === 401) {
        setError('Der GitHub-Token ist ungültig oder abgelaufen (401).');
        return;
      } else if (getRes.status === 403) {
        setError('Keine ausreichenden Rechte. Der Token benötigt „Contents: Read and write“ (403).');
        return;
      } else {
        setError(`GitHub konnte die Datei nicht abrufen (Status ${getRes.status}).`);
        return;
      }

      // 2. Commit updated recipes.json (UTF-8 safe base64)
      const body: Record<string, string> = {
        message,
        content: encodeUtf8Base64(repoRecipesJson),
        branch: cleanBranch,
      };
      if (existingSha) {
        body.sha = existingSha;
      }

      const putRes = await fetch(apiUrl, {
        method: 'PUT',
        cache: 'no-store',
        headers: {
          ...headers,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });

      if (!putRes.ok) {
        let apiDetail = '';
        try {
          const errBody = (await putRes.json()) as { message?: string };
          if (errBody.message) {
            apiDetail = ` – ${errBody.message}`;
          }
        } catch {
          // Ignore non-JSON error responses
        }

        if (putRes.status === 401) {
          setError('Der GitHub-Token ist ungültig oder abgelaufen (401).');
        } else if (putRes.status === 403) {
          setError(
            `Keine Schreibrechte im Repository. Prüfe „Contents: Read and write“ (403)${apiDetail}.`,
          );
        } else if (putRes.status === 404) {
          setError('Repository oder Branch nicht gefunden (404). Prüfe die Angaben oben.');
        } else if (putRes.status === 409) {
          setError('Die Datei wurde parallel geändert (Konflikt 409). Bitte erneut versuchen.');
        } else {
          setError(`Speichern auf GitHub fehlgeschlagen (Status ${putRes.status})${apiDetail}.`);
        }
        return;
      }

      const data = (await putRes.json()) as { commit?: { html_url?: string } };
      onCommittedToRepo?.();
      setCommitSuccess({
        url: data.commit?.html_url ?? githubBlobUrl,
        message: 'Erfolgreich im GitHub-Repository gespeichert! GitHub Pages aktualisiert sich in ca. 1–2 Minuten.',
      });
    } catch {
      setError('Netzwerkfehler beim Verbinden mit GitHub. Bitte prüfe deine Internetverbindung.');
    } finally {
      setSyncing(false);
    }
  };

  const handleReloadClick = async () => {
    setError(null);
    setCommitSuccess(null);
    setReloading(true);
    try {
      const ok = await onReloadFromRepo();
      if (ok) {
        setCommitSuccess({
          message: 'Aktuelle Rezepte erfolgreich aus dem Repository neu geladen.',
        });
      } else {
        setError('Die Datei ./data/recipes.json konnte gerade nicht geladen werden.');
      }
    } finally {
      setReloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Rezepte verwalten und GitHub-Sync"
    >
      <div
        className="w-full sm:max-w-2xl max-h-[92vh] bg-[#FAF8F5] rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 bg-white border-b border-[#E2DDD3] flex items-center justify-between gap-4 shrink-0">
          <h2 className="font-display text-2xl font-semibold text-[#1F1B16]">
            Rezepte &amp; GitHub
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[#F1EDE6] hover:bg-[#E2DDD3] flex items-center justify-center text-[#1F1B16] cursor-pointer"
            aria-label="Schließen"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Segmented Tab Switch */}
        <div className="px-5 sm:px-6 pt-4 shrink-0">
          <div className="grid grid-cols-3 gap-1 p-1 bg-[#EFEAE1] rounded-xl">
            <button
              type="button"
              onClick={() => {
                setTab('github');
                setError(null);
                setCommitSuccess(null);
              }}
              className={`min-h-[44px] rounded-lg text-sm font-semibold cursor-pointer transition-colors ${
                tab === 'github'
                  ? 'bg-white text-[#1F1B16] shadow-sm'
                  : 'text-[#5C554C] hover:text-[#1F1B16]'
              }`}
            >
              GitHub
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('import');
                setError(null);
                setCommitSuccess(null);
              }}
              className={`min-h-[44px] rounded-lg text-sm font-semibold cursor-pointer transition-colors ${
                tab === 'import'
                  ? 'bg-white text-[#1F1B16] shadow-sm'
                  : 'text-[#5C554C] hover:text-[#1F1B16]'
              }`}
            >
              Importieren
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('export');
                setError(null);
                setCommitSuccess(null);
              }}
              className={`min-h-[44px] rounded-lg text-sm font-semibold cursor-pointer transition-colors ${
                tab === 'export'
                  ? 'bg-white text-[#1F1B16] shadow-sm'
                  : 'text-[#5C554C] hover:text-[#1F1B16]'
              }`}
            >
              Exportieren
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 space-y-4">
          {error && (
            <div className="p-4 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-sm font-medium flex items-start gap-2.5">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {commitSuccess && (
            <div className="p-4 rounded-2xl bg-[#EBF2ED] border border-[#C6DCCD] text-[#21442D] text-sm font-medium space-y-1.5">
              <div className="flex items-start gap-2.5">
                <Check className="w-5 h-5 shrink-0 mt-0.5" />
                <span>{commitSuccess.message}</span>
              </div>
              {commitSuccess.url && (
                <a
                  href={commitSuccess.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold underline ml-7 hover:text-[#1F1B16]"
                >
                  Auf GitHub ansehen
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          )}

          {tab === 'github' ? (
            <div className="space-y-5 pb-safe">
              {/* Notice for uncommitted local creator edits */}
              {hasUnpublishedChanges && (
                <div className="p-4 rounded-2xl bg-[#FFF7ED] border border-[#FED7AA] text-[#9A3412] text-xs leading-relaxed flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <p>
                    <strong>Ungespeicherte Änderungen lokal vorhanden:</strong> Deine letzten
                    Bearbeitungen im Ersteller-Modus wurden noch nicht auf GitHub gespeichert. Sie
                    bleiben beim Neuladen erhalten, bis du sie hochlädst oder das Repository
                    manuell neu lädst.
                  </p>
                </div>
              )}

              {/* Honest explanation */}
              <div className="p-4 rounded-2xl bg-[#F3EFE8] border border-[#E2DDD3] text-xs text-[#4A433B] leading-relaxed flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#2D5A3D] shrink-0 mt-0.5" />
                <p>
                  Da Geschmackssache ohne eigenen Server direkt über GitHub Pages läuft, wird hier
                  bewusst <strong>kein festes Passwort bzw. Token im Code</strong> hinterlegt.
                  Beim Start lädt die App alle Rezepte automatisch aus{' '}
                  <code>{cleanPath}</code>. Zum Zurückspeichern nutzt du entweder den schnellen
                  Download oder optional einen Token nur für diese Browser-Sitzung.
                </p>
              </div>

              {/* Repo Settings */}
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#1F1B16]">Repository-Ziel</h3>
                  <button
                    type="button"
                    onClick={handleReloadClick}
                    disabled={reloading}
                    className="min-h-[34px] px-3 rounded-lg bg-white border border-[#D4CEC3] hover:bg-[#F1EDE6] text-xs font-semibold text-[#1F1B16] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${reloading ? 'animate-spin' : ''}`} />
                    Aus Repository neu laden
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#5C554C]">Besitzer (Owner)</span>
                    <input
                      type="text"
                      value={repoConfig.owner}
                      onChange={(e) => updateRepoConfig({ owner: e.target.value })}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-white border border-[#D4CEC3] text-sm text-[#1F1B16]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#5C554C]">Repository-Name</span>
                    <input
                      type="text"
                      value={repoConfig.repo}
                      onChange={(e) => updateRepoConfig({ repo: e.target.value })}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-white border border-[#D4CEC3] text-sm text-[#1F1B16]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#5C554C]">Branch</span>
                    <input
                      type="text"
                      value={repoConfig.branch}
                      onChange={(e) => updateRepoConfig({ branch: e.target.value })}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-white border border-[#D4CEC3] text-sm text-[#1F1B16]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#5C554C]">Dateipfad</span>
                    <input
                      type="text"
                      value={repoConfig.path}
                      onChange={(e) => updateRepoConfig({ path: e.target.value })}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-white border border-[#D4CEC3] text-sm font-mono text-[#1F1B16]"
                    />
                  </label>
                </div>
              </section>

              {/* Option 1: Without Token */}
              <section className="p-4 rounded-2xl bg-white border border-[#E2DDD3] space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#1F1B16]">
                    Option 1: Ohne Token speichern
                  </h3>
                  <p className="text-xs text-[#5C554C] mt-1 leading-relaxed">
                    Lade die aktuelle <code>recipes.json</code> herunter und ersetze sie direkt auf
                    GitHub unter <code>{cleanPath}</code>.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => triggerDownload(repoRecipesJson, 'recipes.json')}
                    className="min-h-[44px] px-4 rounded-xl bg-[#F1EDE6] hover:bg-[#E2DDD3] text-sm font-semibold text-[#1F1B16] inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    recipes.json herunterladen
                  </button>
                  <a
                    href={githubEditUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-4 rounded-xl border border-[#D4CEC3] bg-white hover:bg-[#F7F4EF] text-sm font-semibold text-[#1F1B16] inline-flex items-center gap-2"
                  >
                    Auf GitHub bearbeiten
                    <ExternalLink className="w-4 h-4 text-[#5C554C]" />
                  </a>
                </div>
              </section>

              {/* Option 2: Direct Commit with Session-Only Token */}
              <section className="p-4 rounded-2xl bg-white border border-[#E2DDD3] space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#1F1B16]">
                    Option 2: Direkt auf GitHub speichern (Sitzungs-Token)
                  </h3>
                  <p className="text-xs text-[#5C554C] mt-1 leading-relaxed">
                    Optionaler Fine-Grained Token mit Recht{' '}
                    <strong>Contents: Read and write</strong> für dieses Repository. Wird{' '}
                    <strong>nur im Sitzungsspeicher (sessionStorage)</strong> dieses Tabs abgelegt
                    und beim Schließen gelöscht.
                  </p>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <input
                      type="password"
                      value={githubToken}
                      onChange={(e) => handleTokenChange(e.target.value)}
                      placeholder="github_pat_..."
                      autoComplete="off"
                      aria-label="GitHub Fine-Grained Token"
                      className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#FAF8F5] border border-[#D4CEC3] text-sm font-mono text-[#1F1B16]"
                    />
                    {githubToken && (
                      <button
                        type="button"
                        onClick={handleClearToken}
                        className="min-h-[44px] min-w-[44px] rounded-xl bg-[#F1EDE6] hover:bg-[#E2DDD3] flex items-center justify-center text-[#5C554C] hover:text-[#991B1B] cursor-pointer"
                        aria-label="Token entfernen"
                        title="Token aus Sitzung entfernen"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#5C554C]">Commit-Nachricht</span>
                    <input
                      type="text"
                      value={commitMessage}
                      onChange={(e) => setCommitMessage(e.target.value)}
                      className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#FAF8F5] border border-[#D4CEC3] text-sm text-[#1F1B16]"
                    />
                  </label>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleCommitToGitHub}
                    disabled={syncing || !githubToken.trim()}
                    className="min-h-[48px] px-5 rounded-xl bg-[#2D5A3D] hover:bg-[#21442D] disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold text-sm inline-flex items-center gap-2 cursor-pointer"
                  >
                    <GitCommitHorizontal className="w-4 h-4" />
                    {syncing ? 'Wird gespeichert...' : 'Auf GitHub speichern'}
                  </button>
                </div>
              </section>
            </div>
          ) : tab === 'import' ? (
            <>
              <p className="text-sm text-[#5C554C] leading-relaxed">
                Füge ein einzelnes Rezept-Objekt oder eine Liste (<code>[...]</code>) im bekannten
                JSON-Format ein – oder lade eine <code>.json</code>-Datei hoch.
              </p>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[44px] px-4 rounded-xl bg-white border border-[#D4CEC3] hover:bg-[#F1EDE6] text-sm font-medium text-[#1F1B16] flex items-center gap-2 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  Datei auswählen
                </button>

                <div className="flex items-center gap-1 p-1 bg-[#EFEAE1] rounded-xl ml-auto">
                  <button
                    type="button"
                    onClick={() => setImportMode('merge')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      importMode === 'merge'
                        ? 'bg-white text-[#1F1B16] shadow-sm'
                        : 'text-[#5C554C]'
                    }`}
                  >
                    Ergänzen
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportMode('replace')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      importMode === 'replace'
                        ? 'bg-white text-[#1F1B16] shadow-sm'
                        : 'text-[#5C554C]'
                    }`}
                  >
                    Ersetzen
                  </button>
                </div>
              </div>

              <textarea
                value={pasteText}
                onChange={(e) => {
                  setPasteText(e.target.value);
                  if (error) setError(null);
                }}
                rows={10}
                placeholder='{"id": "mein-rezept", "title": "...", ...}'
                className="w-full p-4 rounded-2xl bg-white border border-[#D4CEC3] font-mono text-xs sm:text-sm leading-relaxed text-[#1F1B16] resize-y"
                spellCheck={false}
              />

              <div className="pt-2 flex items-center justify-between gap-3 flex-wrap">
                {confirmReset ? (
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-[#991B1B]">
                      Alle eigenen Änderungen löschen?
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onResetDefaults();
                        onClose();
                      }}
                      className="min-h-[38px] px-3 rounded-lg bg-[#991B1B] text-white text-xs font-semibold cursor-pointer"
                    >
                      Ja, zurücksetzen
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="min-h-[38px] px-3 rounded-lg bg-[#F1EDE6] text-[#1F1B16] text-xs font-medium cursor-pointer"
                    >
                      Abbrechen
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="min-h-[40px] text-xs font-medium text-[#5C554C] hover:text-[#1F1B16] flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Start-Rezepte wiederherstellen
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleImportSubmit}
                  className="min-h-[48px] px-6 rounded-xl bg-[#2D5A3D] hover:bg-[#21442D] text-white font-semibold text-sm cursor-pointer ml-auto"
                >
                  Importieren
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="text-sm text-[#5C554C]">
                Aktuell <strong className="text-[#1F1B16] tabular-nums">{recipes.length}</strong>{' '}
                {recipes.length === 1 ? 'Rezept' : 'Rezepte'} gespeichert. Kopiere den JSON-Text oder
                lade die Datei als Backup herunter.
              </p>

              <textarea
                readOnly
                value={exportedJson}
                rows={11}
                className="w-full p-4 rounded-2xl bg-white border border-[#D4CEC3] font-mono text-xs leading-relaxed text-[#1F1B16] resize-none"
              />

              <div className="pt-2 pb-safe flex flex-wrap items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="min-h-[48px] px-5 rounded-xl bg-[#F1EDE6] hover:bg-[#E2DDD3] text-[#1F1B16] font-semibold text-sm flex items-center gap-2 cursor-pointer"
                >
                  {copied ? <Check className="w-4 h-4 text-[#2D5A3D]" /> : <Copy className="w-4 h-4" />}
                  {copied ? 'Kopiert!' : 'Kopieren'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerDownload(
                      exportedJson,
                      `geschmackssache-${new Date().toISOString().slice(0, 10)}.json`,
                    )
                  }
                  className="min-h-[48px] px-5 rounded-xl bg-[#2D5A3D] hover:bg-[#21442D] text-white font-semibold text-sm flex items-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Als .json speichern
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
