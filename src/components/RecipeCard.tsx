import { useState, useEffect } from 'react';
import { ChefHat, Timer as TimerIcon, ArrowRight, Eye, Heart, Star } from 'lucide-react';
import { ActiveTimer, Recipe, RecipeStats } from '../types/recipe';
import { getRecipeCoverImage, isRecipeImageAiGenerated } from '../data/starterRecipes';
import { getAverageRating } from '../utils/formatters';
import {
  COOKING_METHOD_META,
  COURSE_META,
  SOURCE_TYPE_META,
  formatCompactDurationRange,
  getEffectiveSourceType,
  getRecipeTimeBreakdown,
} from '../utils/recipeHelpers';

interface RecipeCardProps {
  recipe: Recipe;
  stats: RecipeStats;
  activeTimers: ActiveTimer[];
  isCustomized?: boolean;
  matchSummary?: string;
  onOpen: () => void;
  onToggleLike: () => void;
}

export function RecipeCard({
  recipe,
  stats,
  activeTimers,
  isCustomized = false,
  matchSummary,
  onOpen,
  onToggleLike,
}: RecipeCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const coverImage = getRecipeCoverImage(recipe);
  const isAiImage = isRecipeImageAiGenerated(recipe);
  const times = getRecipeTimeBreakdown(recipe);
  const sourceType = getEffectiveSourceType(recipe);
  const hasFinishedTimer = activeTimers.some(
    (t) => t.status === 'finished' || (t.phase === 'max' && t.minReached && !t.silenced),
  );
  const ratingInfo = getAverageRating(stats.ratings);

  const metaParts: string[] = [SOURCE_TYPE_META[sourceType].shortLabel];
  if (recipe.course) {
    metaParts.push(COURSE_META[recipe.course].label);
  }
  if (recipe.cookingMethods && recipe.cookingMethods.length > 0) {
    metaParts.push(recipe.cookingMethods.map((m) => COOKING_METHOD_META[m].label).join(' & '));
  }

  const timeParts: string[] = [];
  if (times.activeSec > 0) {
    timeParts.push(`${formatCompactDurationRange(times.activeSec, times.activeMaxSec)} Arbeit`);
  }
  if (times.cookSec > 0) {
    timeParts.push(`${formatCompactDurationRange(times.cookSec, times.cookMaxSec)} ${times.cookLabel}`);
  }
  if (times.restSec > 0) {
    timeParts.push(`${formatCompactDurationRange(times.restSec, times.restMaxSec)} Ruhe`);
  }
  if (timeParts.length === 0) {
    timeParts.push('Ohne Timer');
  }

  useEffect(() => {
    setImgFailed(false);
  }, [coverImage]);

  return (
    <article className="group bg-white rounded-3xl border border-[#E2DDD3] hover:border-[#C2B9AA] overflow-hidden flex flex-col transition-all duration-200 hover:shadow-md">
      <button
        type="button"
        onClick={onOpen}
        className="text-left flex-1 flex flex-col cursor-pointer focus-visible:outline-offset-[-2px]"
      >
        <div className="aspect-[16/9] w-full bg-[#EFEAE1] overflow-hidden relative">
          {coverImage && !imgFailed ? (
            <>
              <img
                src={coverImage}
                alt={recipe.title}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
              />
              {isAiImage && (
                <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-md bg-black/55 backdrop-blur-[2px] text-[10px] font-medium tracking-wide text-white/95 pointer-events-none">
                  KI-Bild
                </span>
              )}
            </>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-6 text-[#6B6257] bg-gradient-to-br from-[#F1EDE6] to-[#E5DFD5]">
              <ChefHat className="w-10 h-10 opacity-60" />
              <span className="font-display text-base text-center">{recipe.title}</span>
            </div>
          )}
        </div>

        <div className="p-5 sm:p-6 pb-4 flex-1 flex flex-col">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-[#5C554C] mb-2">
            <span>{metaParts.join(' · ')}</span>
            {isCustomized && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#2D5A3D] font-semibold">Angepasst</span>
              </>
            )}
            {recipe.visibility === 'private' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#6B6257] font-semibold">Privat</span>
              </>
            )}
            {recipe.visibility === 'pending' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#B45309] font-semibold">Wartet auf Freigabe</span>
              </>
            )}
          </div>

          <h2 className="font-display text-2xl font-semibold text-[#1F1B16] leading-snug group-hover:text-[#2D5A3D] transition-colors">
            {recipe.title}
          </h2>

          {recipe.subtitle && (
            <p className="text-sm sm:text-base text-[#5C554C] mt-1.5 leading-relaxed line-clamp-2">
              {recipe.subtitle}
            </p>
          )}

          <div className="mt-3 text-xs text-[#5C554C] tabular-nums">
            {timeParts.join(' · ')}
            <span aria-hidden="true"> · </span>
            <span>
              {recipe.baseServings} {recipe.servingsLabel}
            </span>
          </div>

          {matchSummary && (
            <div className="mt-2.5 text-xs font-medium text-[#2D5A3D] leading-relaxed">
              {matchSummary}
            </div>
          )}
        </div>
      </button>

      {/* Compact Stats + Open Action Footer */}
      <div className="px-5 sm:px-6 pb-5 pt-3 border-t border-[#F1EDE6] flex items-center justify-between gap-3">
        <div className="flex items-center gap-3.5 text-xs font-medium text-[#5C554C] tabular-nums">
          <span className="inline-flex items-center gap-1" title="Aufrufe">
            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            {stats.views}
          </span>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleLike();
            }}
            className={`inline-flex items-center gap-1 py-1 px-1.5 -mx-1.5 rounded-lg cursor-pointer transition-colors ${
              stats.likedByMe
                ? 'text-[#B91C1C] hover:bg-[#FEF2F2]'
                : 'text-[#5C554C] hover:text-[#B91C1C] hover:bg-[#F1EDE6]'
            }`}
            aria-label={stats.likedByMe ? 'Favorit entfernen' : 'Als Favorit liken'}
            aria-pressed={stats.likedByMe}
          >
            <Heart
              className={`w-3.5 h-3.5 ${stats.likedByMe ? 'fill-[#B91C1C]' : ''}`}
              aria-hidden="true"
            />
            {stats.likes}
          </button>

          <span className="inline-flex items-center gap-1" title="Durchschnittliche Bewertung">
            <Star
              className={`w-3.5 h-3.5 ${
                ratingInfo.count > 0
                  ? 'fill-[#D97706] text-[#D97706]'
                  : 'text-[#8A8277]'
              }`}
              aria-hidden="true"
            />
            {ratingInfo.count > 0 ? ratingInfo.formatted : '–'}
          </span>

          {activeTimers.length > 0 && (
            <span
              className={`inline-flex items-center gap-1 font-semibold ${
                hasFinishedTimer ? 'text-[#B45309]' : 'text-[#2D5A3D]'
              }`}
            >
              <TimerIcon className="w-3.5 h-3.5" />
              {hasFinishedTimer ? 'Fertig!' : `${activeTimers.length}`}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onOpen}
          className="text-sm font-semibold text-[#2D5A3D] flex items-center gap-1 hover:translate-x-0.5 transition-transform cursor-pointer shrink-0"
        >
          Öffnen
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </article>
  );
}
