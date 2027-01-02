import type { Recipe, RecipeRatingSummary } from '../types/recipe';
import { formatScaledAmount, formatStepDuration, slugifyTitle } from './formatters';
import {
  COOKING_METHOD_META,
  COURSE_META,
  SOURCE_TYPE_META,
  formatCompactDurationRange,
  getEffectiveSourceType,
  getRecipeTimeBreakdown,
} from './recipeHelpers';
import { calculateRecipeNutrition, formatKcal, formatMacroGrams } from './nutrition';

function safePdfText(input: string): string {
  return input
    .replace(/[\u201E\u201C\u201D\u201F]/g, '"')
    .replace(/[\u2018\u2019\u201A]/g, "'")
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u00D7/g, 'x')
    .replace(/\u2192/g, '->')
    .replace(/\u00B7/g, '|')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x20-\x7E\xA1-\xFF\n]/g, '');
}

function formatAvg(avg: number): string {
  return avg.toLocaleString('de-DE', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

export async function downloadRecipePdf(
  recipe: Recipe,
  servings: number,
  ratingSummary: RecipeRatingSummary,
  coverImageUrl?: string | null,
): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;
  let y = 18;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - 18) {
      doc.addPage();
      y = 18;
    }
  };

  // Top Brand Kicker
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(45, 90, 61); // Salbei #2D5A3D
  doc.text('GESCHMACKSSACHE', margin, y);

  const sourceType = getEffectiveSourceType(recipe);
  const metaParts = [SOURCE_TYPE_META[sourceType].label];
  if (recipe.course) metaParts.push(COURSE_META[recipe.course].label);
  if (recipe.cookingMethods && recipe.cookingMethods.length > 0) {
    metaParts.push(recipe.cookingMethods.map((m) => COOKING_METHOD_META[m].label).join(' & '));
  }
  if (recipe.authorDisplayName) metaParts.push(`von ${recipe.authorDisplayName}`);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(107, 98, 87);
  doc.text(safePdfText(metaParts.join('  |  ')), pageWidth - margin, y, { align: 'right' });

  y += 4;
  doc.setDrawColor(226, 221, 211);
  doc.setLineWidth(0.35);
  doc.line(margin, y, pageWidth - margin, y);
  y += 9;

  // Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(31, 27, 22);
  const titleLines = doc.splitTextToSize(safePdfText(recipe.title), contentWidth);
  doc.text(titleLines, margin, y);
  y += titleLines.length * 8.5 + 1;

  // Subtitle
  if (recipe.subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    doc.setTextColor(92, 85, 76);
    const subLines = doc.splitTextToSize(safePdfText(recipe.subtitle), contentWidth);
    doc.text(subLines, margin, y);
    y += subLines.length * 5.2 + 3;
  }

  // Optional embedded image (only if data URI or same-origin fetchable without CORS failure)
  if (coverImageUrl) {
    try {
      const imgData = await loadImageAsDataUrl(coverImageUrl);
      if (imgData) {
        const maxImgW = contentWidth;
        const maxImgH = 62;
        const ratio = imgData.width / imgData.height;
        let renderW = maxImgW;
        let renderH = renderW / ratio;
        if (renderH > maxImgH) {
          renderH = maxImgH;
          renderW = renderH * ratio;
        }
        ensureSpace(renderH + 6);
        doc.addImage(imgData.dataUrl, 'JPEG', margin, y, renderW, renderH);
        y += renderH + 6;
      }
    } catch {
      // Skip image cleanly if CORS blocks canvas read
    }
  }

  // Times & Ratings strip
  const times = getRecipeTimeBreakdown(recipe);
  ensureSpace(22);
  doc.setFillColor(250, 248, 245);
  doc.setDrawColor(226, 221, 211);
  doc.roundedRect(margin, y, contentWidth, 16, 2.5, 2.5, 'FD');

  const colW = contentWidth / 4;
  const cols = [
    { label: 'Arbeitszeit', value: formatCompactDurationRange(times.activeSec, times.activeMaxSec) },
    { label: times.cookLabel, value: formatCompactDurationRange(times.cookSec, times.cookMaxSec) },
    { label: 'Ruhezeit', value: formatCompactDurationRange(times.restSec, times.restMaxSec) },
    { label: 'Menge', value: `${servings} ${recipe.servingsLabel}` },
  ];
  cols.forEach((col, i) => {
    const cx = margin + i * colW + 4;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(107, 98, 87);
    doc.text(safePdfText(col.label), cx, y + 6);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(31, 27, 22);
    doc.text(safePdfText(col.value), cx, y + 11.8);
  });
  y += 22;

  // Dual Kochlöffel rating summary line (if rated)
  if (
    (ratingSummary.difficultyAvg !== null && ratingSummary.difficultyCount > 0) ||
    (ratingSummary.resultAvg !== null && ratingSummary.resultCount > 0)
  ) {
    ensureSpace(8);
    const rParts: string[] = [];
    if (ratingSummary.difficultyAvg !== null && ratingSummary.difficultyCount > 0) {
      rParts.push(
        `Schwierigkeit: ${formatAvg(ratingSummary.difficultyAvg)} / 10 (${ratingSummary.difficultyCount})`,
      );
    }
    if (ratingSummary.resultAvg !== null && ratingSummary.resultCount > 0) {
      rParts.push(
        `Endergebnis: ${formatAvg(ratingSummary.resultAvg)} / 10 (${ratingSummary.resultCount})`,
      );
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(92, 85, 76);
    doc.text(safePdfText(`Bewertung (Kochlöffel): ${rParts.join('   |   ')}`), margin, y);
    y += 8;
  }

  // Required Equipment
  const equipmentList = recipe.equipment ?? [];
  if (equipmentList.length > 0) {
    ensureSpace(16);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(31, 27, 22);
    doc.text(safePdfText('Benötigte Gegenstände'), margin, y);
    y += 6;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(45, 39, 32);
    const eqText = safePdfText(equipmentList.map((e) => `• ${e}`).join('   '));
    const eqLines = doc.splitTextToSize(eqText.replace(/•/g, '-'), contentWidth);
    ensureSpace(eqLines.length * 4.8 + 4);
    doc.text(eqLines, margin, y);
    y += eqLines.length * 4.8 + 6;
  }

  // Ingredients
  ensureSpace(18);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(31, 27, 22);
  doc.text(safePdfText(`Zutaten (${servings} ${recipe.servingsLabel})`), margin, y);
  y += 3;
  doc.setDrawColor(226, 221, 211);
  doc.line(margin, y, pageWidth - margin, y);
  y += 5.5;

  for (const ing of recipe.ingredients) {
    const scaled = formatScaledAmount(ing.amount, recipe.baseServings, servings);
    const amountDisplay = ing.amount === 0 ? ing.unit : `${scaled} ${ing.unit}`.trim();
    const label = `${ing.name}${ing.optional ? ' (optional)' : ''}${ing.note ? ` - ${ing.note}` : ''}`;
    const labelLines = doc.splitTextToSize(safePdfText(label), contentWidth - 40);
    const rowH = Math.max(5.5, labelLines.length * 4.6) + 1.5;
    ensureSpace(rowH);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(31, 27, 22);
    doc.text(safePdfText(amountDisplay), margin, y);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(45, 39, 32);
    doc.text(labelLines, margin + 36, y);

    y += rowH;
  }
  y += 5;

  // Steps
  ensureSpace(18);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(31, 27, 22);
  doc.text('Zubereitungsschritte', margin, y);
  y += 3;
  doc.setDrawColor(226, 221, 211);
  doc.line(margin, y, pageWidth - margin, y);
  y += 6;

  recipe.steps.forEach((step, idx) => {
    const metaPartsStep: string[] = [];
    if (step.timerSec && step.timerSec > 0) metaPartsStep.push(formatStepDuration(step));
    if (step.repeat && step.repeat > 1) metaPartsStep.push(`${step.repeat}x`);
    const heading = `${idx + 1}. ${step.title}${metaPartsStep.length > 0 ? ` (${metaPartsStep.join(', ')})` : ''}`;
    const headingLines = doc.splitTextToSize(safePdfText(heading), contentWidth);
    const bodyLines = doc.splitTextToSize(safePdfText(step.text), contentWidth - 4);
    const blockH = headingLines.length * 5.2 + bodyLines.length * 4.6 + 5;
    ensureSpace(blockH);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(31, 27, 22);
    doc.text(headingLines, margin, y);
    y += headingLines.length * 5.2 + 0.5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(61, 55, 48);
    doc.text(bodyLines, margin + 4, y);
    y += bodyLines.length * 4.6 + 4.5;
  });

  // Nutrition summary box (per serving)
  const nut = calculateRecipeNutrition(
    recipe.ingredients,
    recipe.baseServings,
    servings,
    recipe.nutrition,
  );
  if (nut.hasData) {
    ensureSpace(26);
    y += 2;
    const isApprox = nut.source === 'estimated';
    const prefix = isApprox ? 'ca. ' : '';
    const v = nut.perServing;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(31, 27, 22);
    doc.text(
      safePdfText(
        `Nährwerte pro Portion (${isApprox ? 'automatische Schätzung' : 'manuelle Angabe'})`,
      ),
      margin,
      y,
    );
    y += 3.5;

    doc.setFillColor(250, 248, 245);
    doc.setDrawColor(226, 221, 211);
    doc.roundedRect(margin, y, contentWidth, 16, 2, 2, 'FD');

    const line1 = `Energie: ${prefix}${formatKcal(v.kcal)} kcal  |  Eiweiß: ${prefix}${formatMacroGrams(v.protein)}  |  Kohlenhydrate: ${prefix}${formatMacroGrams(v.carbs)} (Zucker: ${prefix}${formatMacroGrams(v.sugar)})`;
    const line2 = `Fett: ${prefix}${formatMacroGrams(v.fat)} (ges. Fettsäuren: ${prefix}${formatMacroGrams(v.saturatedFat)})  |  Ballaststoffe: ${prefix}${formatMacroGrams(v.fiber)}  |  Salz: ${prefix}${formatMacroGrams(v.salt)}`;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(45, 39, 32);
    doc.text(safePdfText(line1), margin + 4, y + 6.5);
    doc.text(safePdfText(line2), margin + 4, y + 12);
    y += 20;
  }

  // Footer on every page
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 221, 211);
    doc.setLineWidth(0.25);
    doc.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(122, 113, 101);
    doc.text('Geschmackssache - Deine Küche, deine Rezepte, dein Geschmack', margin, pageHeight - 7.5);
    doc.text(`Seite ${p} / ${pageCount}`, pageWidth - margin, pageHeight - 7.5, { align: 'right' });
  }

  const filename = `${slugifyTitle(recipe.title) || 'rezept'}.pdf`;
  doc.save(filename);
}

async function loadImageAsDataUrl(
  url: string,
): Promise<{ dataUrl: string; width: number; height: number } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const maxPx = 1200;
        const scale = Math.min(1, maxPx / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        canvas.width = Math.max(1, Math.round((img.naturalWidth || 800) * scale));
        canvas.height = Math.max(1, Math.round((img.naturalHeight || 500) * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(null);
        ctx.fillStyle = '#FAF8F5';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve({
          dataUrl: canvas.toDataURL('image/jpeg', 0.85),
          width: canvas.width,
          height: canvas.height,
        });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}
