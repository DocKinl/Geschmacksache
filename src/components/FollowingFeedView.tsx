import { ArrowLeft, Bell, ChefHat, Lock, UserCheck, UserPlus, Users } from 'lucide-react';
import type { ActiveTimer, PublicProfileInfo, Recipe, RecipeStats } from '../types/recipe';
import { RecipeCard } from './RecipeCard';

interface FollowingFeedViewProps {
  isSignedIn: boolean;
  isEmailVerified: boolean;
  currentUid: string | null;
  followingIds: string[];
  feedRecipes: Recipe[];
  previousSeenAtIso: string | null;
  discoverProfiles: PublicProfileInfo[];
  discoverLoading: boolean;
  followBusyUid: string | null;
  getStats: (recipeId: string) => RecipeStats;
  getActiveTimersForRecipe: (recipeId: string) => ActiveTimer[];
  isCustomized: (recipeId: string) => boolean;
  onBack: () => void;
  onOpenRecipe: (recipeId: string) => void;
  onToggleLike: (recipeId: string) => void;
  onOpenProfile: (uid: string) => void;
  onToggleFollow: (targetUid: string) => void;
  onOpenAccount: () => void;
}

export function FollowingFeedView({
  isSignedIn,
  isEmailVerified,
  currentUid,
  followingIds,
  feedRecipes,
  previousSeenAtIso,
  discoverProfiles,
  discoverLoading,
  followBusyUid,
  getStats,
  getActiveTimersForRecipe,
  isCustomized,
  onBack,
  onOpenRecipe,
  onToggleLike,
  onOpenProfile,
  onToggleFollow,
  onOpenAccount,
}: FollowingFeedViewProps) {
  const followingSet = new Set(followingIds);
  const seenMs = previousSeenAtIso ? Date.parse(previousSeenAtIso) : 0;

  return (
    <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-6 pb-16 space-y-10">
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] px-3 -ml-2 rounded-xl flex items-center gap-1.5 text-sm font-medium text-[#1F1B16] hover:bg-[#F1EDE6] cursor-pointer transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
          Alle Rezepte
        </button>
      </div>

      <header className="space-y-2">
        <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.16em] text-[#2D5A3D]">
          Community &amp; Neuigkeiten
        </p>
        <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#1F1B16] leading-tight">
          Folge ich
        </h1>
        <p className="text-base sm:text-lg text-[#5C554C] max-w-[58ch]">
          Neue Rezepte von Köchinnen und Köchen, denen du folgst – übersichtlich an einem Ort.
        </p>
      </header>

      {!isSignedIn ? (
        <section className="bg-white rounded-3xl border border-[#E2DDD3] p-8 sm:p-10 text-center space-y-4">
          <Lock className="w-10 h-10 text-[#C8C0B4] mx-auto" />
          <h2 className="font-display text-2xl font-semibold text-[#1F1B16]">
            Melde dich an, um anderen zu folgen
          </h2>
          <p className="text-sm text-[#5C554C] max-w-md mx-auto leading-relaxed">
            Folge Lieblings-Profilen, um hier sofort zu sehen, sobald neue Rezepte veröffentlicht
            werden. Dein eigenes Profil bleibt dabei standardmäßig privat.
          </p>
          <button
            type="button"
            onClick={onOpenAccount}
            className="min-h-[48px] px-6 rounded-xl bg-[#2D5A3D] hover:bg-[#21442D] text-white text-sm font-semibold cursor-pointer transition-colors"
          >
            Anmelden / Konto
          </button>
        </section>
      ) : (
        <section className="space-y-4">
          <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-[#E2DDD3]">
            <h2 className="font-display text-2xl font-semibold text-[#1F1B16] flex items-center gap-2">
              <Bell className="w-5 h-5 text-[#2D5A3D]" />
              Neu von deinen Abos
            </h2>
            <span className="text-sm text-[#5C554C] tabular-nums">
              {followingIds.length} {followingIds.length === 1 ? 'Profil' : 'Profile'} abonniert
            </span>
          </div>

          {!isEmailVerified && (
            <div className="p-4 rounded-2xl bg-[#FFF7ED] border border-[#FED7AA] text-[#9A3412] text-xs leading-relaxed">
              Bitte bestätige deine E-Mail-Adresse im Konto, damit du neuen Profilen folgen kannst.
            </div>
          )}

          {feedRecipes.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {feedRecipes.map((recipe) => {
                const createdMs = recipe.createdAt ? Date.parse(recipe.createdAt) : 0;
                const isNew = createdMs > 0 && seenMs > 0 && createdMs > seenMs;
                return (
                  <div key={recipe.id} className="space-y-1.5">
                    {(recipe.authorDisplayName || isNew) && (
                      <div className="flex items-center justify-between gap-2 px-1 text-xs text-[#5C554C]">
                        <span>
                          {recipe.ownerId ? (
                            <button
                              type="button"
                              onClick={() => onOpenProfile(recipe.ownerId!)}
                              className="font-semibold text-[#1F1B16] hover:text-[#2D5A3D] hover:underline cursor-pointer"
                            >
                              {recipe.authorDisplayName || 'Hobbykoch'}
                            </button>
                          ) : (
                            recipe.authorDisplayName
                          )}
                        </span>
                        {isNew && (
                          <span className="font-semibold text-[#2D5A3D]">Neu</span>
                        )}
                      </div>
                    )}
                    <RecipeCard
                      recipe={recipe}
                      stats={getStats(recipe.id)}
                      activeTimers={getActiveTimersForRecipe(recipe.id)}
                      isCustomized={isCustomized(recipe.id)}
                      onOpen={() => onOpenRecipe(recipe.id)}
                      onToggleLike={() => onToggleLike(recipe.id)}
                    />
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="bg-white rounded-3xl border border-[#E2DDD3] p-10 text-center space-y-2">
              <Users className="w-9 h-9 text-[#C8C0B4] mx-auto mb-1" />
              <p className="font-display text-xl font-semibold text-[#1F1B16]">
                {followingIds.length === 0
                  ? 'Du folgst noch niemandem'
                  : 'Gerade nichts Neues'}
              </p>
              <p className="text-sm text-[#5C554C] max-w-md mx-auto">
                {followingIds.length === 0
                  ? 'Entdecke unten öffentliche Profile und folge ihnen, um über neue Rezepte informiert zu werden.'
                  : 'Sobald eine Person, der du folgst, ein neues Rezept veröffentlicht, erscheint es hier.'}
              </p>
            </div>
          )}
        </section>
      )}

      {/* Discover opt-in public profiles */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-[#E2DDD3]">
          <h2 className="font-display text-2xl font-semibold text-[#1F1B16]">
            Öffentliche Profile entdecken
          </h2>
          {!discoverLoading && (
            <span className="text-sm text-[#5C554C] tabular-nums">
              {discoverProfiles.length}
            </span>
          )}
        </div>

        {discoverLoading ? (
          <div className="bg-white rounded-3xl border border-[#E2DDD3] p-8 text-center text-sm text-[#5C554C]">
            Profile werden geladen…
          </div>
        ) : discoverProfiles.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {discoverProfiles.map((prof) => {
              const isMe = currentUid === prof.uid;
              const isFollowing = followingSet.has(prof.uid);
              return (
                <article
                  key={prof.uid}
                  className="bg-white rounded-2xl border border-[#E2DDD3] p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-start gap-3">
                      <div className="w-11 h-11 rounded-xl bg-[#EBF2ED] text-[#2D5A3D] flex items-center justify-center shrink-0">
                        <ChefHat className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onOpenProfile(prof.uid)}
                          className="font-display text-lg font-semibold text-[#1F1B16] hover:text-[#2D5A3D] hover:underline text-left block truncate max-w-full cursor-pointer"
                        >
                          {prof.displayName}
                        </button>
                        {(prof.specialty || prof.location) && (
                          <p className="text-xs text-[#5C554C] truncate">
                            {[prof.specialty, prof.location].filter(Boolean).join(' · ')}
                          </p>
                        )}
                      </div>
                    </div>
                    {prof.bio && (
                      <p className="text-sm text-[#4A433B] line-clamp-2 leading-relaxed">
                        {prof.bio}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-[#E9E4DB]">
                    <button
                      type="button"
                      onClick={() => onOpenProfile(prof.uid)}
                      className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#FAF8F5] border border-[#E2DDD3] hover:bg-[#F1EDE6] text-xs font-semibold text-[#1F1B16] cursor-pointer transition-colors"
                    >
                      Profil ansehen
                    </button>
                    {!isMe && prof.allowFollowers && (
                      <button
                        type="button"
                        disabled={followBusyUid === prof.uid}
                        onClick={() => onToggleFollow(prof.uid)}
                        aria-pressed={isFollowing}
                        className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 ${
                          isFollowing
                            ? 'bg-[#EBF2ED] border border-[#C6DCCD] text-[#21442D]'
                            : 'bg-[#2D5A3D] hover:bg-[#21442D] text-white'
                        }`}
                      >
                        {isFollowing ? (
                          <>
                            <UserCheck className="w-3.5 h-3.5" />
                            Folge ich
                          </>
                        ) : (
                          <>
                            <UserPlus className="w-3.5 h-3.5" />
                            Folgen
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="bg-white rounded-3xl border border-[#E2DDD3] p-8 text-center text-sm text-[#5C554C]">
            Aktuell hat noch niemand seine Profilseite öffentlich aktiviert. Du kannst deine eigene
            jederzeit unter „Mein Konto“ einschalten.
          </div>
        )}
      </section>
    </main>
  );
}
