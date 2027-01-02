import { useState } from 'react';
import {
  MessageSquarePlus,
  Pencil,
  Trash2,
  Check,
  X,
  Lock,
  Globe,
  EyeOff,
  Eye,
} from 'lucide-react';
import type { RecipeComment } from '../types/recipe';

interface RecipeCommentsProps {
  comments: RecipeComment[];
  publicNotes: RecipeComment[];
  publicDisplayName?: string;
  currentUserId?: string | null;
  isAdmin?: boolean;
  isSignedIn: boolean;
  isEmailVerified: boolean;
  isLoading?: boolean;
  publicNotesLoading?: boolean;
  onOpenAccount: () => void;
  onOpenAuthorProfile?: (uid: string) => void;
  onAdd: (text: string, isPublic: boolean) => void;
  onUpdate: (comment: RecipeComment, text: string) => void;
  onDelete: (comment: RecipeComment) => void;
  onToggleVisibility: (comment: RecipeComment, nextIsPublic: boolean) => void;
  onToggleHidePublicNote?: (noteId: string, nextStatus: 'active' | 'hidden') => void;
}

function formatCommentDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('de-DE', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

export function RecipeComments({
  comments,
  publicNotes,
  publicDisplayName,
  currentUserId = null,
  isAdmin = false,
  isSignedIn,
  isEmailVerified,
  isLoading = false,
  publicNotesLoading = false,
  onOpenAccount,
  onOpenAuthorProfile,
  onAdd,
  onUpdate,
  onDelete,
  onToggleVisibility,
  onToggleHidePublicNote,
}: RecipeCommentsProps) {
  const [draft, setDraft] = useState('');
  const [draftIsPublic, setDraftIsPublic] = useState(false);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);

  const canUseNotes = isSignedIn && isEmailVerified;
  const visiblePublicNotes = publicNotes.filter(
    (n) => n.status !== 'hidden' || isAdmin || (currentUserId && n.authorId === currentUserId),
  );
  const totalCount = (canUseNotes ? comments.length : 0) + visiblePublicNotes.length;
  const displayLabel = publicDisplayName?.trim() || 'Anonym';

  const makeKey = (comment: RecipeComment) => `${comment.isPublic ? 'pub' : 'priv'}::${comment.id}`;

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canUseNotes) return;
    const trimmed = draft.trim();
    if (!trimmed) return;
    onAdd(trimmed, draftIsPublic);
    setDraft('');
  };

  const startEdit = (comment: RecipeComment) => {
    setEditingKey(makeKey(comment));
    setEditText(comment.text);
    setConfirmDeleteKey(null);
  };

  const saveEdit = (comment: RecipeComment) => {
    const trimmed = editText.trim();
    if (!trimmed) return;
    onUpdate(comment, trimmed);
    setEditingKey(null);
    setEditText('');
  };

  const renderNoteRow = (comment: RecipeComment) => {
    const isPub = Boolean(comment.isPublic);
    const key = makeKey(comment);
    const isEditing = editingKey === key;
    const isConfirmingDelete = confirmDeleteKey === key;
    const isMine = !isPub || Boolean(currentUserId && comment.authorId === currentUserId);
    const isHidden = comment.status === 'hidden';

    return (
      <div
        key={key}
        className={`py-4 first:pt-1 last:pb-1 ${isHidden ? 'opacity-65' : ''}`}
      >
        {isEditing ? (
          <div className="space-y-2.5">
            <textarea
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
              rows={3}
              maxLength={2000}
              autoFocus
              className="w-full p-3.5 rounded-xl bg-[#FAF8F5] border border-[#2D5A3D] text-base text-[#1F1B16] resize-y"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditingKey(null);
                  setEditText('');
                }}
                className="min-h-[40px] px-4 rounded-xl bg-[#F1EDE6] hover:bg-[#E2DDD3] text-sm font-medium text-[#1F1B16] flex items-center gap-1.5 cursor-pointer"
              >
                <X className="w-4 h-4" />
                Abbrechen
              </button>
              <button
                type="button"
                onClick={() => saveEdit(comment)}
                disabled={!editText.trim()}
                className="min-h-[40px] px-4 rounded-xl bg-[#2D5A3D] hover:bg-[#21442D] disabled:opacity-40 text-sm font-semibold text-white flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                Speichern
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs mb-1.5">
                {isPub ? (
                  <>
                    <span className="inline-flex items-center gap-1 font-semibold text-[#2D5A3D]">
                      <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                      Öffentlich
                    </span>
                    <span className="text-[#C8C0B4]" aria-hidden="true">·</span>
                    {comment.authorId && onOpenAuthorProfile && comment.authorDisplayName !== 'Anonym' ? (
                      <button
                        type="button"
                        onClick={() => onOpenAuthorProfile(comment.authorId!)}
                        className="font-semibold text-[#1F1B16] hover:text-[#2D5A3D] hover:underline cursor-pointer"
                      >
                        {comment.authorDisplayName || 'Anonym'}
                      </button>
                    ) : (
                      <span className="font-semibold text-[#1F1B16]">
                        {comment.authorDisplayName || 'Anonym'}
                      </span>
                    )}
                    {isHidden && (
                      <span className="text-[11px] font-semibold text-[#991B1B]">
                        · Ausgeblendet
                      </span>
                    )}
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1 font-semibold text-[#5C554C]">
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                    Privat
                  </span>
                )}
                <span className="text-[#C8C0B4]" aria-hidden="true">·</span>
                <span className="text-[#5C554C] tabular-nums">
                  {formatCommentDate(comment.updatedAt || comment.createdAt)}
                  {comment.updatedAt ? ' · bearbeitet' : ''}
                </span>
              </div>

              <p className="text-base text-[#1F1B16] leading-relaxed whitespace-pre-wrap break-words">
                {comment.text}
              </p>
            </div>

            {(isMine || (isPub && isAdmin)) && (
              <div className="flex flex-wrap items-center gap-1 shrink-0">
                {isConfirmingDelete ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onDelete(comment);
                        setConfirmDeleteKey(null);
                      }}
                      className="min-h-[38px] px-3 rounded-xl bg-[#991B1B] hover:bg-[#7F1D1D] text-white text-xs font-semibold cursor-pointer"
                    >
                      Löschen
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteKey(null)}
                      className="min-h-[38px] px-3 rounded-xl bg-[#F1EDE6] text-[#1F1B16] text-xs font-medium cursor-pointer"
                    >
                      Nein
                    </button>
                  </>
                ) : (
                  <>
                    {isMine && canUseNotes && (
                      <button
                        type="button"
                        onClick={() => onToggleVisibility(comment, !isPub)}
                        className="min-h-[36px] px-2.5 rounded-xl bg-[#FAF8F5] border border-[#E2DDD3] hover:bg-[#F1EDE6] text-xs font-medium text-[#4A433B] inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                        title={
                          isPub
                            ? 'In private Kontonotiz umwandeln'
                            : 'Für andere sichtbar veröffentlichen'
                        }
                      >
                        {isPub ? (
                          <>
                            <Lock className="w-3.5 h-3.5 text-[#5C554C]" />
                            <span className="hidden sm:inline">Privat machen</span>
                          </>
                        ) : (
                          <>
                            <Globe className="w-3.5 h-3.5 text-[#2D5A3D]" />
                            <span className="hidden sm:inline">Veröffentlichen</span>
                          </>
                        )}
                      </button>
                    )}

                    {isPub && isAdmin && onToggleHidePublicNote && (
                      <button
                        type="button"
                        onClick={() =>
                          onToggleHidePublicNote(comment.id, isHidden ? 'active' : 'hidden')
                        }
                        className="min-w-[36px] min-h-[36px] rounded-xl text-[#5C554C] hover:text-[#1F1B16] hover:bg-[#F1EDE6] flex items-center justify-center cursor-pointer transition-colors"
                        title={isHidden ? 'Wieder einblenden' : 'Ausblenden'}
                        aria-label={isHidden ? 'Wieder einblenden' : 'Ausblenden'}
                      >
                        {isHidden ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                      </button>
                    )}

                    {isMine && canUseNotes && (
                      <button
                        type="button"
                        onClick={() => startEdit(comment)}
                        className="min-w-[36px] min-h-[36px] rounded-xl text-[#5C554C] hover:text-[#1F1B16] hover:bg-[#F1EDE6] flex items-center justify-center cursor-pointer transition-colors"
                        aria-label="Notiz bearbeiten"
                        title="Bearbeiten"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setConfirmDeleteKey(key)}
                      className="min-w-[36px] min-h-[36px] rounded-xl text-[#5C554C] hover:text-[#991B1B] hover:bg-[#FEF2F2] flex items-center justify-center cursor-pointer transition-colors"
                      aria-label="Notiz löschen"
                      title="Löschen"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <section
      className="mt-8 bg-white rounded-3xl border border-[#E2DDD3] p-6 sm:p-8"
      aria-label="Notizen und Kommentare"
    >
      <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2 pb-5 mb-5 border-b border-[#E9E4DB]">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#1F1B16]">
            Notizen &amp; Kommentare
          </h2>
          <p className="text-xs text-[#5C554C] mt-1">
            Du entscheidest bei jeder Notiz, ob sie privat in deinem Konto bleibt oder für andere sichtbar ist.
          </p>
        </div>
        {totalCount > 0 && (
          <span className="text-sm text-[#5C554C] tabular-nums shrink-0">
            {totalCount} {totalCount === 1 ? 'Eintrag' : 'Einträge'}
          </span>
        )}
      </div>

      {/* Add new note / sign-in callout */}
      {!canUseNotes ? (
        <div className="p-5 rounded-2xl bg-[#FAF8F5] border border-[#E2DDD3] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
          <div className="flex items-start gap-3 text-sm text-[#4A433B] leading-relaxed">
            <Lock className="w-4 h-4 text-[#5C554C] shrink-0 mt-0.5" />
            <span>
              {isSignedIn
                ? 'Bitte bestätige deine E-Mail-Adresse, um private oder öffentliche Notizen zu speichern.'
                : 'Melde dich an, um Notizen privat in deinem Konto zu speichern oder für die Community zu veröffentlichen.'}
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenAccount}
            className="min-h-[44px] px-5 rounded-xl bg-[#2D5A3D] hover:bg-[#21442D] text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            {isSignedIn ? 'Konto prüfen' : 'Anmelden / Konto'}
          </button>
        </div>
      ) : (
        <form onSubmit={handleAddSubmit} className="space-y-3 mb-7">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={3}
            maxLength={2000}
            placeholder={
              draftIsPublic
                ? 'z. B. „Super knusprig bei 220 °C – habe etwas Rosmarin ergänzt!“'
                : 'z. B. „Für meinen Geschmack etwas weniger Salz nehmen.“'
            }
            className="w-full p-4 rounded-2xl bg-[#FAF8F5] border border-[#D4CEC3] text-base text-[#1F1B16] placeholder:text-[#8A8277] resize-y"
          />

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            {/* Visibility segmented switch */}
            <div className="flex flex-col gap-1">
              <div
                className="inline-flex items-center p-1 rounded-xl bg-[#F1EDE6] border border-[#E2DDD3] self-start"
                role="radiogroup"
                aria-label="Sichtbarkeit der Notiz"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={!draftIsPublic}
                  onClick={() => setDraftIsPublic(false)}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    !draftIsPublic
                      ? 'bg-white text-[#1F1B16] shadow-xs'
                      : 'text-[#5C554C] hover:text-[#1F1B16]'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5" />
                  Privat
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={draftIsPublic}
                  onClick={() => setDraftIsPublic(true)}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    draftIsPublic
                      ? 'bg-[#2D5A3D] text-white shadow-xs'
                      : 'text-[#5C554C] hover:text-[#1F1B16]'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  Öffentlich
                </button>
              </div>
              <span className="text-[11px] text-[#5C554C]">
                {draftIsPublic
                  ? `Sichtbar für andere unter „${displayLabel}“.`
                  : 'Nur für dich in deinem Benutzerkonto sichtbar.'}
              </span>
            </div>

            <button
              type="submit"
              disabled={!draft.trim()}
              className="min-h-[46px] px-5 rounded-xl bg-[#2D5A3D] hover:bg-[#21442D] disabled:opacity-40 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed transition-colors self-stretch sm:self-auto"
            >
              <MessageSquarePlus className="w-4 h-4" />
              {draftIsPublic ? 'Öffentlich teilen' : 'Privat speichern'}
            </button>
          </div>
        </form>
      )}

      {/* Private Notes Section */}
      {canUseNotes && (
        <div className="mb-7">
          <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#5C554C] flex items-center gap-1.5 mb-2.5">
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            Deine privaten Notizen
          </h3>
          {isLoading ? (
            <p className="text-sm text-[#5C554C]">Lade deine Notizen…</p>
          ) : comments.length > 0 ? (
            <div className="divide-y divide-[#E9E4DB]">
              {comments.map((c) => renderNoteRow({ ...c, isPublic: false }))}
            </div>
          ) : (
            <p className="text-sm text-[#5C554C]">
              Noch keine privaten Notizen vorhanden.
            </p>
          )}
        </div>
      )}

      {/* Public Community Notes Section */}
      <div className={canUseNotes ? 'pt-5 border-t border-[#E9E4DB]' : ''}>
        <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#2D5A3D] flex items-center gap-1.5 mb-2.5">
          <Globe className="w-3.5 h-3.5" aria-hidden="true" />
          Öffentliche Notizen aus der Community
        </h3>
        {publicNotesLoading ? (
          <p className="text-sm text-[#5C554C]">Lade öffentliche Notizen…</p>
        ) : visiblePublicNotes.length > 0 ? (
          <div className="divide-y divide-[#E9E4DB]">
            {visiblePublicNotes.map((n) => renderNoteRow({ ...n, isPublic: true }))}
          </div>
        ) : (
          <p className="text-sm text-[#5C554C]">
            Noch keine öffentlichen Notizen zu diesem Rezept. Teile deinen ersten Tipp!
          </p>
        )}
      </div>
    </section>
  );
}
