/**
 * Zentrale Konfiguration für Geschmacksache.
 * Alle wichtigen Flags und Konstanten befinden sich gebündelt an dieser Stelle.
 */

/**
 * Konfigurierbare PIN für den Ersteller-Modus (leicht hier austauschbar).
 * Hinweis: Rein clientseitiger Schutz gegen versehentliches Ändern durch Besucher.
 */
export const CREATOR_PIN = '1234';

/**
 * Feature-Flags für die vorbereitete Benutzeranmeldung.
 * Zum späteren Andocken eines echten Providers (z. B. Firebase Auth)
 * diese Werte umschalten und die Implementierung in src/context/AuthContext.tsx austauschen.
 */
export const AUTH_ENABLED = false;
export const AUTH_MODE: 'local-demo' | 'firebase' = 'local-demo';

/**
 * Standard-Einstellungen für das GitHub-Repository, in dem die Rezepte abgelegt sind.
 * Enthält ausschließlich öffentliche Angaben – niemals Tokens oder Passwörter.
 */
export const GITHUB_REPO_OWNER = 'DocKinl';
export const GITHUB_REPO_NAME = 'Meine-Rezeptwelt';
export const GITHUB_BRANCH = 'main';
export const GITHUB_RECIPES_PATH = 'public/data/recipes.json';
export const GITHUB_CONFIG_STORAGE_KEY = 'geschmacksache_github_config_v1';
export const GITHUB_TOKEN_SESSION_KEY = 'geschmacksache_github_token_session_v1';

export interface GitHubRepoConfig {
  owner: string;
  repo: string;
  branch: string;
  path: string;
}

export function getDefaultGitHubConfig(): GitHubRepoConfig {
  let owner = GITHUB_REPO_OWNER;
  let repo = GITHUB_REPO_NAME;

  if (typeof window !== 'undefined') {
    const hostMatch = window.location.hostname.match(/^([^.]+)\.github\.io$/i);
    if (hostMatch) {
      owner = hostMatch[1];
      const pathParts = window.location.pathname.split('/').filter(Boolean);
      if (pathParts.length > 0) {
        repo = pathParts[0];
      }
    }
  }

  return {
    owner,
    repo,
    branch: GITHUB_BRANCH,
    path: GITHUB_RECIPES_PATH,
  };
}

export function loadGitHubConfig(): GitHubRepoConfig {
  const defaults = getDefaultGitHubConfig();
  try {
    const raw = localStorage.getItem(GITHUB_CONFIG_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<GitHubRepoConfig>;
    return {
      owner: typeof parsed.owner === 'string' && parsed.owner.trim() ? parsed.owner.trim() : defaults.owner,
      repo: typeof parsed.repo === 'string' && parsed.repo.trim() ? parsed.repo.trim() : defaults.repo,
      branch: typeof parsed.branch === 'string' && parsed.branch.trim() ? parsed.branch.trim() : defaults.branch,
      path: typeof parsed.path === 'string' && parsed.path.trim() ? parsed.path.trim() : defaults.path,
    };
  } catch {
    return defaults;
  }
}

export function saveGitHubConfig(config: GitHubRepoConfig): void {
  try {
    localStorage.setItem(GITHUB_CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

