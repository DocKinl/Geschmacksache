import {
  ArrowLeft,
  ChefHat,
  Lock,
  MapPin,
  Share2,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import type { ActiveTimer, PublicProfileInfo, Recipe, RecipeStats } from '../types/recipe';
import { RecipeCard } from './RecipeCard';

interface ProfileViewProps {
  profile: PublicProfileInfo | null;
  isLoading: boolean;
  isOwnProfile: boolean;
  isFollowing: boolean;
  followBusy: boolean;
  recipes: Recipe[];
  getStats: (recipeId: string) => RecipeStats;
  getActiveTimersForRecipe: (recipeId: string) => ActiveTimer[];
  isCustomized: (recipeId: string) => boolean;
  onBack: () => void;
  onOpenRecipe: (recipeId: string) => void;
  onToggleLike: (recipeId: string) => void;
  onToggleFollow: () => void;
  onShareProfile: () => void;
  onOpenAccount: () => void;
}

export function ProfileView({
  profile,
  isLoading,
  isOwnProfile,
  isFollowing,
  followBusy,
  recipes,
  getStats,
  getActiveTimersForRecipe,
  isCustomized,
  onBack,
  onOpenRecipe,
  onToggleLike,
  onToggleFollow,
  onShareProfile,
  onOpenAccount,
}: ProfileViewProps) {
  if (isLoading) {
    return (
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-8 pb-16">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] px-3 -ml-2 mb-6 rounded-xl flex items-center gap-1.5 text-sm font-medium text-[#1F1B16] hover:bg-[#F1EDE6] cursor-pointer transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
          Zurück
        </button>
        <div className="bg-white rounded-3xl border border-[#E2DDD3] p-12 text-center text-sm text-[#5C554C]">
          Profil wird geladen…
        </div>
      </main>
    );
  }

  if (!profile || (!profile.profileEnabled && !isOwnProfile)) {
    return (
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-8 pb-16">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] px-3 -ml-2 mb-6 rounded-xl flex items-center gap-1.5 text-sm font-medium text-[#1F1B16] hover:bg-[#F1EDE6] cursor-pointer transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
          Zurück
        </button>
        <div className="bg-white rounded-3xl border border-[#E2DDD3] p-12 text-center space-y-3">
          <Lock className="w-10 h-10 text-[#C8C0B4] mx-auto" />
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1F1B16]">
            Dieses Profil ist nicht öffentlich
          </h1>
          <p className="text-sm text-[#5C554C] max-w-md mx-auto">
            Bei Geschmackssache sind Profilseiten standardmäßig ausgeschaltet und werden nur
            angezeigt, wenn der Nutzer sie ausdrücklich im Konto aktiviert.
          </p>
        </div>
      </main>
    );
  }

  const publicRecipes = recipes.filter((r) => !r.visibility || r.visibility === 'public');

  return (
    <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-6 pb-16 space-y-8">
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] px-3 -ml-2 rounded-xl flex items-center gap-1.5 text-sm font-medium text-[#1F1B16] hover:bg-[#F1EDE6] cursor-pointer transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
          Zurück
        </button>

        {isOwnProfile && (
          <button
            type="button"
            onClick={onOpenAccount}
            className="min-h-[42px] px-4 rounded-xl bg-white border border-[#E2DDD3] hover:bg-[#F1EDE6] text-sm font-medium text-[#1F1B16] cursor-pointer transition-colors"
          >
            Profil bearbeiten
          </button>
        )}
      </div>

      {/* Profile Header Card */}
      <section className="bg-white rounded-3xl border border-[#E2DDD3] p-6 sm:p-8 space-y-5">
        {isOwnProfile && !profile.profileEnabled && (
          <div className="p-3.5 rounded-2xl bg-[#FFF7ED] border border-[#FED7AA] text-[#9A3412] text-xs leading-relaxed flex items-start gap-2.5">
            <Lock className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Deine Profilseite ist aktuell <strong>deaktiviert</strong> und nur für dich sichtbar.
              Du kannst sie jederzeit unter „Mein Konto“ für andere einschalten.
            </span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-5">
          <div className="flex items-start gap-4 min-w-0">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-[#EBF2ED] text-[#2D5A3D] flex items-center justify-center shrink-0">
              <ChefHat className="w-8 h-8 sm:w-10 sm:h-10 stroke-[1.6]" aria-hidden="true" />
            </div>

            <div className="min-w-0 space-y-1.5">
              <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#1F1B16] leading-tight break-words">
                {profile.displayName}
              </h1>

              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-[#5C554C]">
                {profile.specialty && <span>{profile.specialty}</span>}
                {profile.specialty && profile.location && <span aria-hidden="true">·</span>}
                {profile.location && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5" />
                    {profile.location}
                  </span>
                )}
                {(profile.specialty || profile.location) && <span aria-hidden="true">·</span>}
                <span className="tabular-nums">
                  {publicRecipes.length} {publicRecipes.length === 1 ? 'Rezept' : 'Rezepte'}
                </span>
                {profile.profileEnabled && (profile.allowFollowers || isOwnProfile) && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Users className="w-3.5 h-3.5" />
                      {profile.followerCount ?? 0} Follower
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!isOwnProfile && profile.profileEnabled && profile.allowFollowers && (
              <button
                type="button"
                disabled={followBusy}
                onClick={onToggleFollow}
                aria-pressed={isFollowing}
                className={`min-h-[44px] px-5 rounded-xl text-sm font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors disabled:opacity-50 ${
                  isFollowing
                    ? 'bg-[#EBF2ED] border border-[#C6DCCD] text-[#21442D] hover:bg-[#DAE8DE]'
                    : 'bg-[#2D5A3D] hover:bg-[#21442D] text-white'
                }`}
              >
                {isFollowing ? (
                  <>
                    <UserCheck className="w-4 h-4" />
                    Folge ich
                  </>
                ) : (
                  <>
                    <UserPlus className="w-4 h-4" />
                    Folgen
                  </>
                )}
              </button>
            )}

            {profile.profileEnabled && (
              <button
                type="button"
                onClick={onShareProfile}
                className="min-h-[44px] px-4 rounded-xl bg-[#FAF8F5] border border-[#E2DDD3] hover:bg-[#F1EDE6] text-sm font-semibold text-[#1F1B16] inline-flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Share2 className="w-4 h-4 text-[#5C554C]" />
                Teilen
              </button>
            )}
          </div>
        </div>

        {profile.bio && (
          <p className="text-base text-[#3D3730] leading-relaxed max-w-[65ch] pt-3 border-t border-[#E9E4DB] whitespace-pre-line">
            {profile.bio}
          </p>
        )}

        {!isOwnProfile && profile.profileEnabled && !profile.allowFollowers && (
          <p className="text-xs text-[#6B6257] pt-2 border-t border-[#E9E4DB]">
            Dieser Nutzer hat die Folgen-Funktion in seinem Konto deaktiviert.
          </p>
        )}
      </section>

      {/* Public Recipes by this author */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-[#E2DDD3]">
          <h2 className="font-display text-2xl font-semibold text-[#1F1B16]">
            Rezepte von {profile.displayName}
          </h2>
          <span className="text-sm text-[#5C554C] tabular-nums">
            {publicRecipes.length} {publicRecipes.length === 1 ? 'Rezept' : 'Rezepte'}
          </span>
        </div>

        {publicRecipes.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {publicRecipes.map((recipe) => (
              <RecipeCard
                key={recipe.id}
                recipe={recipe}
                stats={getStats(recipe.id)}
                activeTimers={getActiveTimersForRecipe(recipe.id)}
                isCustomized={isCustomized(recipe.id)}
                onOpen={() => onOpenRecipe(recipe.id)}
                onToggleLike={() => onToggleLike(recipe.id)}
              />
            ))}
          </div>
        ) : (
          <div className="bg-white rounded-3xl border border-[#E2DDD3] p-10 text-center text-sm text-[#5C554C]">
            Es wurden noch keine öffentlichen Rezepte auf diesem Profil veröffentlicht.
          </div>
        )}
      </section>
    </main>
  );
}
