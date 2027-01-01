import { useState, useEffect } from 'react';
import {
  X,
  User,
  LogOut,
  ShieldCheck,
  Check,
  Mail,
  Trash2,
  AlertCircle,
} from 'lucide-react';
import { useAuth, type PublicDisplayMode } from '../context/AuthContext';

interface AccountModalProps {
  open: boolean;
  onClose: () => void;
  onOpenOwnProfile?: (uid: string) => void;
}

const DISPLAY_MODE_OPTIONS: Array<{
  key: PublicDisplayMode;
  title: string;
  subtitle: string;
}> = [
  {
    key: 'alias',
    title: 'Alias / Spitzname',
    subtitle: 'z. B. „Brotbäcker“, ohne echten Namen.',
  },
  {
    key: 'real-name',
    title: 'Klarname',
    subtitle: 'Dein Name wird bei Beiträgen angezeigt.',
  },
  {
    key: 'anonymous',
    title: 'Anonym',
    subtitle: 'Erscheint öffentlich nur als „Anonym“.',
  },
];

export function AccountModal({ open, onClose, onOpenOwnProfile }: AccountModalProps) {
  const {
    currentUser,
    isLoading,
    loginWithGoogle,
    login,
    register,
    resetPassword,
    resendVerificationEmail,
    updatePublicProfile,
    logout,
    deleteAccountDataAndLogout,
  } = useAuth();

  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [displayMode, setDisplayMode] = useState<PublicDisplayMode>('alias');
  const [displayName, setDisplayName] = useState('');
  const [profileEnabled, setProfileEnabled] = useState(false);
  const [allowFollowers, setAllowFollowers] = useState(false);
  const [bio, setBio] = useState('');
  const [location, setLocation] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [feedback, setFeedback] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFeedback(null);
    setPassword('');
    setConfirmDelete(false);
    if (currentUser) {
      setDisplayMode(currentUser.displayMode);
      setDisplayName(
        currentUser.displayMode === 'anonymous' ? '' : currentUser.publicDisplayName || '',
      );
      setProfileEnabled(currentUser.profileEnabled);
      setAllowFollowers(currentUser.profileEnabled && currentUser.allowFollowers);
      setBio(currentUser.bio || '');
      setLocation(currentUser.location || '');
      setSpecialty(currentUser.specialty || '');
    }
  }, [open, tab, currentUser]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleGoogleSignIn = async () => {
    setFeedback(null);
    const result = await loginWithGoogle();
    if (result.ok) {
      onClose();
    } else if (result.message) {
      setFeedback({ kind: 'error', text: result.message });
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const result =
      tab === 'login'
        ? await login(email.trim(), password)
        : await register(email.trim(), password, displayName.trim(), displayMode);

    if (result.ok) {
      if (result.message) {
        setFeedback({ kind: 'info', text: result.message });
      } else {
        onClose();
      }
    } else if (result.message) {
      setFeedback({ kind: 'error', text: result.message });
    }
  };

  const handleForgotPassword = async () => {
    setFeedback(null);
    const result = await resetPassword(email.trim());
    if (result.message) {
      setFeedback({ kind: result.ok ? 'info' : 'error', text: result.message });
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      const result = await updatePublicProfile(displayName.trim(), displayMode, {
        profileEnabled,
        allowFollowers: profileEnabled ? allowFollowers : false,
        bio: bio.trim(),
        location: location.trim(),
        specialty: specialty.trim(),
      });
      if (result.message) {
        setFeedback({ kind: result.ok ? 'info' : 'error', text: result.message });
      }
    } catch {
      setFeedback({
        kind: 'error',
        text: 'Das Profil konnte gerade nicht gespeichert werden. Bitte versuche es erneut.',
      });
    }
  };

  const handleDeleteAccount = async () => {
    setFeedback(null);
    const result = await deleteAccountDataAndLogout();
    if (result.ok) {
      setConfirmDelete(false);
      onClose();
    } else if (result.message) {
      setFeedback({ kind: 'error', text: result.message });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Anmelden oder Konto"
    >
      <div
        className="w-full sm:max-w-md max-h-[92vh] bg-[#FAF8F5] rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 bg-white border-b border-[#E2DDD3] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <User className="w-5 h-5 text-[#2D5A3D]" />
            <h2 className="font-display text-xl font-semibold text-[#1F1B16]">
              {currentUser ? 'Mein Konto' : 'Anmelden / Konto'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[#F1EDE6] hover:bg-[#E2DDD3] flex items-center justify-center text-[#1F1B16] cursor-pointer"
            aria-label="Schließen"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:p-6 pb-safe space-y-5">
          {feedback && (
            <div
              className={`p-3.5 rounded-2xl border text-sm leading-relaxed flex items-start gap-2.5 ${
                feedback.kind === 'error'
                  ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                  : 'bg-[#EBF2ED] border-[#C6DCCD] text-[#21442D]'
              }`}
            >
              {feedback.kind === 'error' ? (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <Check className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {currentUser ? (
            <div className="space-y-5">
              {/* Private info summary */}
              <div className="p-4 rounded-2xl bg-white border border-[#E2DDD3] space-y-1">
                <div className="text-xs font-medium text-[#5C554C]">Privat gespeichert (für andere unsichtbar)</div>
                <div className="text-sm font-semibold text-[#1F1B16] flex items-center gap-2">
                  <Mail className="w-4 h-4 text-[#5C554C] shrink-0" />
                  <span className="truncate">{currentUser.email || 'Kein E-Mail-Feld'}</span>
                </div>
              </div>

              {!currentUser.emailVerified && (
                <div className="p-4 rounded-2xl bg-[#FFF7ED] border border-[#FED7AA] text-[#9A3412] text-xs leading-relaxed space-y-2.5">
                  <p>
                    Bitte bestätige zuerst deine E-Mail-Adresse über den Link in deinem Postfach,
                    damit du dein öffentliches Profil speichern und Rezepte teilen kannst.
                  </p>
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={async () => {
                      const res = await resendVerificationEmail();
                      if (res.message) {
                        setFeedback({ kind: res.ok ? 'info' : 'error', text: res.message });
                      }
                    }}
                    className="min-h-[36px] px-3 rounded-lg bg-white border border-[#FDBA74] text-xs font-semibold text-[#9A3412] hover:bg-[#FFEDD5] cursor-pointer"
                  >
                    Bestätigungslink erneut senden
                  </button>
                </div>
              )}

              {/* Public profile visibility settings */}
              <form onSubmit={handleSaveProfile} className="space-y-3.5">
                <div>
                  <h3 className="text-sm font-semibold text-[#1F1B16]">
                    Öffentliche Anzeige bei Rezepten &amp; Tipps
                  </h3>
                  <p className="text-xs text-[#5C554C] mt-0.5">
                    Deine E-Mail-Adresse wird strikt getrennt gespeichert und niemals angezeigt.
                  </p>
                </div>

                <div className="space-y-2">
                  {DISPLAY_MODE_OPTIONS.map((opt) => {
                    const active = displayMode === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setDisplayMode(opt.key)}
                        aria-pressed={active}
                        className={`w-full p-3.5 rounded-2xl border text-left transition-colors cursor-pointer flex items-start justify-between gap-2 ${
                          active
                            ? 'bg-[#EBF2ED] border-[#2D5A3D] text-[#1F1B16]'
                            : 'bg-white border-[#E2DDD3] hover:bg-[#F7F4EF] text-[#1F1B16]'
                        }`}
                      >
                        <div>
                          <span className="text-sm font-semibold block">{opt.title}</span>
                          <span className="text-xs text-[#5C554C] block mt-0.5">{opt.subtitle}</span>
                        </div>
                        {active && <Check className="w-4 h-4 text-[#2D5A3D] shrink-0 mt-0.5" />}
                      </button>
                    );
                  })}
                </div>

                {displayMode !== 'anonymous' && (
                  <label className="block">
                    <span className="text-sm font-medium text-[#1F1B16] block mb-1.5">
                      {displayMode === 'alias' ? 'Dein Alias / Spitzname' : 'Dein Klarname'}
                    </span>
                    <input
                      type="text"
                      maxLength={60}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder={displayMode === 'alias' ? 'z. B. SauerteigFan' : 'Vor- und Nachname'}
                      className="w-full min-h-[46px] px-4 rounded-xl bg-white border border-[#D4CEC3] text-base text-[#1F1B16]"
                    />
                  </label>
                )}

                {/* Opt-in Public Profile Page & Follower Privacy Controls */}
                <div className="pt-4 mt-4 border-t border-[#E2DDD3] space-y-3">
                  <div>
                    <h3 className="text-sm font-semibold text-[#1F1B16]">
                      Öffentliche Profilseite &amp; Follower
                    </h3>
                    <p className="text-xs text-[#5C554C] mt-0.5">
                      Standardmäßig ausgeschaltet. Du entscheidest selbst, ob andere dein Profil
                      sehen und dir folgen dürfen.
                    </p>
                  </div>

                  <label className="flex items-start justify-between gap-3 p-3.5 rounded-2xl bg-white border border-[#E2DDD3] cursor-pointer">
                    <span className="min-w-0">
                      <span className="text-sm font-semibold text-[#1F1B16] block">
                        Profilseite einschalten
                      </span>
                      <span className="text-xs text-[#5C554C] block mt-0.5">
                        Zeigt deine öffentlichen Rezepte auf einer eigenen Seite (ohne E-Mail).
                      </span>
                    </span>
                    <input
                      type="checkbox"
                      checked={profileEnabled}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setProfileEnabled(checked);
                        if (!checked) setAllowFollowers(false);
                      }}
                      className="w-5 h-5 accent-[#2D5A3D] mt-0.5 shrink-0 cursor-pointer"
                    />
                  </label>

                  <label
                    className={`flex items-start justify-between gap-3 p-3.5 rounded-2xl border ${
                      profileEnabled
                        ? 'bg-white border-[#E2DDD3] cursor-pointer'
                        : 'bg-[#F5F2EC] border-[#E9E4DB] opacity-60 cursor-not-allowed'
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="text-sm font-semibold text-[#1F1B16] block">
                        Andere dürfen mir folgen
                      </span>
                      <span className="text-xs text-[#5C554C] block mt-0.5">
                        Follower erhalten einen Hinweis, wenn du ein neues Rezept veröffentlichst.
                      </span>
                    </span>
                    <input
                      type="checkbox"
                      disabled={!profileEnabled}
                      checked={profileEnabled && allowFollowers}
                      onChange={(e) => setAllowFollowers(e.target.checked)}
                      className="w-5 h-5 accent-[#2D5A3D] mt-0.5 shrink-0 cursor-pointer disabled:cursor-not-allowed"
                    />
                  </label>

                  {profileEnabled && (
                    <div className="space-y-3 pt-1">
                      <label className="block">
                        <span className="text-xs font-medium text-[#5C554C] block mb-1">
                          Kurzbeschreibung (optional)
                        </span>
                        <textarea
                          rows={2}
                          maxLength={300}
                          value={bio}
                          onChange={(e) => setBio(e.target.value)}
                          placeholder="Was kochst oder backst du besonders gern?"
                          className="w-full p-3 rounded-xl bg-white border border-[#D4CEC3] text-sm text-[#1F1B16] resize-y"
                        />
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <label className="block">
                          <span className="text-xs font-medium text-[#5C554C] block mb-1">
                            Spezialität (optional)
                          </span>
                          <input
                            type="text"
                            maxLength={60}
                            value={specialty}
                            onChange={(e) => setSpecialty(e.target.value)}
                            placeholder="z. B. Sauerteig & Pasta"
                            className="w-full min-h-[42px] px-3 rounded-xl bg-white border border-[#D4CEC3] text-sm text-[#1F1B16]"
                          />
                        </label>
                        <label className="block">
                          <span className="text-xs font-medium text-[#5C554C] block mb-1">
                            Ort / Region (optional)
                          </span>
                          <input
                            type="text"
                            maxLength={60}
                            value={location}
                            onChange={(e) => setLocation(e.target.value)}
                            placeholder="z. B. München"
                            className="w-full min-h-[42px] px-3 rounded-xl bg-white border border-[#D4CEC3] text-sm text-[#1F1B16]"
                          />
                        </label>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={isLoading || !currentUser.emailVerified}
                    className="w-full min-h-[46px] px-5 rounded-xl bg-[#2D5A3D] hover:bg-[#21442D] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
                  >
                    Profil &amp; Einstellungen speichern
                  </button>
                  {onOpenOwnProfile && currentUser.emailVerified && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenOwnProfile(currentUser.id);
                      }}
                      className="w-full min-h-[42px] px-5 rounded-xl bg-[#FAF8F5] border border-[#E2DDD3] hover:bg-[#F1EDE6] text-sm font-semibold text-[#1F1B16] cursor-pointer transition-colors"
                    >
                      Meine Profilseite ansehen
                    </button>
                  )}
                </div>
              </form>

              <div className="pt-4 border-t border-[#E2DDD3] space-y-2.5">
                <button
                  type="button"
                  onClick={async () => {
                    await logout();
                    onClose();
                  }}
                  disabled={isLoading}
                  className="w-full min-h-[46px] px-5 rounded-xl bg-[#1F1B16] hover:bg-[#352F27] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <LogOut className="w-4 h-4" />
                  Abmelden
                </button>

                {confirmDelete ? (
                  <div className="p-3.5 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] space-y-2.5">
                    <p className="text-xs text-[#991B1B] font-medium">
                      Konto und Profil wirklich dauerhaft löschen?
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleDeleteAccount}
                        disabled={isLoading}
                        className="flex-1 min-h-[40px] rounded-xl bg-[#991B1B] text-white text-xs font-semibold cursor-pointer"
                      >
                        Ja, Konto löschen
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="flex-1 min-h-[40px] rounded-xl bg-white border border-[#D4CEC3] text-[#1F1B16] text-xs font-semibold cursor-pointer"
                      >
                        Abbrechen
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="w-full min-h-[40px] rounded-xl text-xs font-medium text-[#6B6257] hover:text-[#991B1B] hover:bg-[#FEF2F2] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Konto &amp; Daten löschen
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Privacy guarantee */}
              <div className="p-3.5 rounded-2xl bg-[#F3EFE8] border border-[#E2DDD3] text-xs text-[#4A433B] leading-relaxed flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#2D5A3D] shrink-0 mt-0.5" />
                <span>
                  E-Mail und Passwort liegen geschützt in der Anmeldung – getrennt von deinem
                  öffentlichen Profil. Du wählst selbst, ob du mit <strong>Alias</strong>,{' '}
                  <strong>Klarname</strong> oder <strong>anonym</strong> angezeigt wirst.
                </span>
              </div>

              {/* Google Sign-In (enabled right out of the box) */}
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isLoading}
                className="w-full min-h-[48px] px-5 rounded-xl bg-white border border-[#D4CEC3] hover:bg-[#F7F4EF] text-[#1F1B16] text-sm font-semibold flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50 transition-colors"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                Mit Google fortfahren
              </button>

              <div className="flex items-center gap-3 text-xs text-[#6B6257]">
                <span className="h-px flex-1 bg-[#E2DDD3]" />
                <span>oder mit E-Mail</span>
                <span className="h-px flex-1 bg-[#E2DDD3]" />
              </div>

              {/* Segmented Tabs: Anmelden / Registrieren */}
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#EFEAE1] rounded-xl">
                <button
                  type="button"
                  onClick={() => setTab('login')}
                  className={`min-h-[42px] rounded-lg text-sm font-semibold cursor-pointer transition-colors ${
                    tab === 'login'
                      ? 'bg-white text-[#1F1B16] shadow-sm'
                      : 'text-[#5C554C] hover:text-[#1F1B16]'
                  }`}
                >
                  Anmelden
                </button>
                <button
                  type="button"
                  onClick={() => setTab('register')}
                  className={`min-h-[42px] rounded-lg text-sm font-semibold cursor-pointer transition-colors ${
                    tab === 'register'
                      ? 'bg-white text-[#1F1B16] shadow-sm'
                      : 'text-[#5C554C] hover:text-[#1F1B16]'
                  }`}
                >
                  Registrieren
                </button>
              </div>

              <form onSubmit={handleAuthSubmit} className="space-y-3.5">
                {tab === 'register' && (
                  <>
                    <div className="space-y-1.5">
                      <span className="text-sm font-medium text-[#1F1B16] block">
                        Wie möchtest du angezeigt werden?
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {DISPLAY_MODE_OPTIONS.map((opt) => {
                          const active = displayMode === opt.key;
                          return (
                            <button
                              key={opt.key}
                              type="button"
                              onClick={() => setDisplayMode(opt.key)}
                              aria-pressed={active}
                              className={`min-h-[40px] px-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                                active
                                  ? 'bg-[#EBF2ED] border-[#2D5A3D] text-[#21442D]'
                                  : 'bg-white border-[#D4CEC3] text-[#5C554C] hover:bg-[#F7F4EF]'
                              }`}
                            >
                              {opt.key === 'alias' ? 'Alias' : opt.key === 'real-name' ? 'Klarname' : 'Anonym'}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {displayMode !== 'anonymous' && (
                      <label className="block">
                        <span className="text-sm font-medium text-[#1F1B16] block mb-1.5">
                          {displayMode === 'alias' ? 'Alias / Spitzname' : 'Klarname'}
                        </span>
                        <input
                          type="text"
                          maxLength={60}
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          placeholder={displayMode === 'alias' ? 'z. B. SauerteigFan' : 'Vor- und Nachname'}
                          className="w-full min-h-[46px] px-4 rounded-xl bg-white border border-[#D4CEC3] text-base text-[#1F1B16]"
                        />
                      </label>
                    )}
                  </>
                )}

                <label className="block">
                  <span className="text-sm font-medium text-[#1F1B16] block mb-1.5">E-Mail</span>
                  <input
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@beispiel.de"
                    className="w-full min-h-[46px] px-4 rounded-xl bg-white border border-[#D4CEC3] text-base text-[#1F1B16]"
                  />
                </label>

                <label className="block">
                  <span className="text-sm font-medium text-[#1F1B16] block mb-1.5">Passwort</span>
                  <input
                    type="password"
                    autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full min-h-[46px] px-4 rounded-xl bg-white border border-[#D4CEC3] text-base text-[#1F1B16]"
                  />
                </label>

                {tab === 'login' && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleForgotPassword}
                      disabled={isLoading}
                      className="text-xs font-medium text-[#2D5A3D] hover:underline cursor-pointer"
                    >
                      Passwort vergessen?
                    </button>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={onClose}
                    className="min-h-[48px] px-5 rounded-xl bg-[#F1EDE6] hover:bg-[#E2DDD3] text-sm font-semibold text-[#1F1B16] cursor-pointer"
                  >
                    Schließen
                  </button>
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="min-h-[48px] px-6 rounded-xl bg-[#2D5A3D] hover:bg-[#21442D] disabled:opacity-45 text-sm font-semibold text-white cursor-pointer disabled:cursor-not-allowed"
                  >
                    {tab === 'login' ? 'Anmelden' : 'Konto anlegen'}
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
