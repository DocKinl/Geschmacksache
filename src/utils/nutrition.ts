import type { Ingredient, NutritionValues, RecipeNutritionOverride } from '../types/recipe';

type MacroTuple = [
  kcal: number,
  protein: number,
  carbs: number,
  sugar: number,
  fat: number,
  saturatedFat: number,
  fiber: number,
  salt: number,
];

interface NutritionEntry {
  /** Lowercase match terms (ordered carefully; longest term wins). */
  terms: string[];
  label: string;
  per100g: MacroTuple;
  /** Optional grams per 1 Stück / unitless count. */
  pieceGrams?: number;
  /** Optional density (g per ml). Defaults to 1.0. */
  density?: number;
  /** Optional grams per EL / TL / Pck. */
  elGrams?: number;
  tlGrams?: number;
  pckGrams?: number;
}

/**
 * Average German kitchen nutrition values per 100 g edible portion.
 * Order tuple: [kcal, protein, carbs, sugar, fat, saturatedFat, fiber, salt]
 */
const NUTRITION_DB: NutritionEntry[] = [
  // --- Mehle, Grieß, Getreide & Stärke ---
  { terms: ['weizenmehl vollkor', 'vollkornweizenmehl', 'vollkornmehl'], label: 'Vollkornmehl', per100g: [329, 12.1, 61.0, 1.0, 2.0, 0.3, 10.5, 0.01], elGrams: 10, tlGrams: 4 },
  { terms: ['dinkelvollkornmehl', 'dinkelmehl'], label: 'Dinkelmehl', per100g: [338, 12.0, 66.0, 1.1, 2.4, 0.4, 5.2, 0.01], elGrams: 10, tlGrams: 4 },
  { terms: ['roggenmehl'], label: 'Roggenmehl', per100g: [326, 8.8, 66.0, 1.2, 1.3, 0.2, 8.5, 0.01], elGrams: 10, tlGrams: 4 },
  { terms: ['weizenmehl', 'pizzamehl', 'tipo 00', 'type 550', 'type 405', 'mehl'], label: 'Weizenmehl', per100g: [348, 10.6, 71.0, 0.6, 1.1, 0.2, 3.2, 0.01], elGrams: 10, tlGrams: 4 },
  { terms: ['hartweizengrieß', 'weizengrieß', 'grieß', 'polenta', 'maisgrieß'], label: 'Grieß', per100g: [350, 11.5, 70.0, 0.5, 1.2, 0.2, 3.9, 0.01], elGrams: 12, tlGrams: 4 },
  { terms: ['speisestärke', 'maisstärke', 'kartoffelstärke', 'stärke'], label: 'Speisestärke', per100g: [351, 0.4, 86.0, 0, 0.1, 0, 0.9, 0.02], elGrams: 10, tlGrams: 3.5 },
  { terms: ['haferflocken'], label: 'Haferflocken', per100g: [370, 13.5, 58.7, 0.7, 7.0, 1.2, 10.0, 0.02], elGrams: 10, tlGrams: 3.5 },
  { terms: ['paniermehl', 'semmelbrösel'], label: 'Paniermehl', per100g: [354, 10.5, 71.5, 3.5, 1.8, 0.4, 4.0, 1.3], elGrams: 10, tlGrams: 3.5 },
  { terms: ['lasagneplatten', 'bandnudeln', 'tagliatelle', 'spaghetti', 'fusilli', 'penne', 'nudeln', 'pasta'], label: 'Pasta (trocken)', per100g: [359, 12.5, 71.0, 3.2, 1.5, 0.3, 3.2, 0.02] },
  { terms: ['risottoreis', 'basmatireis', 'jasminreis', 'milchreis', 'vollkornreis', 'reis'], label: 'Reis (roh)', per100g: [355, 7.2, 77.0, 0.2, 0.8, 0.2, 1.4, 0.01] },
  { terms: ['couscous'], label: 'Couscous', per100g: [356, 12.8, 72.0, 0.5, 1.2, 0.2, 5.0, 0.03] },
  { terms: ['quinoa'], label: 'Quinoa', per100g: [368, 14.1, 57.2, 4.0, 6.1, 0.7, 7.0, 0.01] },
  { terms: ['kartoffeln', 'kartoffel', 'erdäpfel'], label: 'Kartoffeln', per100g: [73, 2.0, 15.4, 0.8, 0.1, 0, 2.1, 0.01], pieceGrams: 120 },
  { terms: ['süßkartoffel'], label: 'Süßkartoffel', per100g: [86, 1.6, 17.1, 4.2, 0.1, 0, 3.0, 0.05], pieceGrams: 200 },
  { terms: ['brötchen', 'semmel', 'toastbrot', 'ciabatta', 'baguette', 'brot'], label: 'Brot/Brötchen', per100g: [260, 8.8, 49.0, 2.5, 1.8, 0.4, 3.8, 1.2], pieceGrams: 60 },

  // --- Backzutaten, Hefe, Kakao, Schokolade & Nüsse ---
  { terms: ['trockenhefe'], label: 'Trockenhefe', per100g: [325, 40.4, 15.0, 0, 7.6, 1.0, 26.9, 0.13], tlGrams: 3.5, pckGrams: 7 },
  { terms: ['frischhefe', 'hefe', 'germ'], label: 'Frischhefe', per100g: [105, 16.7, 1.0, 0, 1.2, 0.2, 7.0, 0.05], pieceGrams: 42 },
  { terms: ['backpulver'], label: 'Backpulver', per100g: [97, 0.2, 23.0, 0, 0.1, 0, 0.2, 25.0], tlGrams: 4, pckGrams: 16 },
  { terms: ['natron'], label: 'Natron', per100g: [0, 0, 0, 0, 0, 0, 0, 68.0], tlGrams: 5 },
  { terms: ['vanillezucker', 'vanillinzucker'], label: 'Vanillezucker', per100g: [396, 0, 99.0, 98.0, 0, 0, 0, 0], tlGrams: 4, pckGrams: 8 },
  { terms: ['vanilleschote', 'vanilleextrakt', 'vanille'], label: 'Vanille', per100g: [288, 0.1, 12.7, 12.7, 0.1, 0, 0, 0.02], tlGrams: 4, pieceGrams: 3 },
  { terms: ['backkakao', 'kakaopulver', 'kakao'], label: 'Kakaopulver', per100g: [338, 19.6, 13.7, 1.8, 13.7, 8.1, 33.2, 0.05], elGrams: 8, tlGrams: 3 },
  { terms: ['zartbitterschokolade', 'dunkle schokolade', 'kuvertüre zartbitter'], label: 'Zartbitterschokolade', per100g: [546, 5.5, 46.0, 40.0, 35.0, 21.0, 8.0, 0.02] },
  { terms: ['weiße schokolade', 'kuvertüre weiß'], label: 'Weiße Schokolade', per100g: [543, 6.0, 56.0, 55.0, 32.0, 19.5, 0.2, 0.2] },
  { terms: ['schokoglasur', 'schokolade', 'vollmilchschokolade', 'kuvertüre', 'streusel'], label: 'Schokolade/Glasur', per100g: [535, 6.5, 55.0, 52.0, 31.0, 18.8, 2.5, 0.15] },
  { terms: ['marzipan'], label: 'Marzipan', per100g: [460, 8.0, 50.0, 48.0, 25.0, 2.1, 4.5, 0.02] },
  { terms: ['mandeln', 'mandelmehl', 'mandel'], label: 'Mandeln', per100g: [589, 21.2, 5.7, 4.4, 52.0, 3.9, 12.5, 0.01], elGrams: 10 },
  { terms: ['haselnüsse', 'haselnuss'], label: 'Haselnüsse', per100g: [644, 15.0, 5.4, 4.3, 61.6, 4.5, 9.7, 0.01], elGrams: 10 },
  { terms: ['walnüsse', 'walnuss'], label: 'Walnüsse', per100g: [654, 15.2, 7.0, 2.6, 62.5, 6.1, 6.7, 0.01], elGrams: 10 },
  { terms: ['pistazien', 'pistazie'], label: 'Pistazien', per100g: [580, 20.6, 12.0, 7.7, 45.4, 5.6, 10.6, 0.01], elGrams: 10 },
  { terms: ['cashews', 'cashew'], label: 'Cashews', per100g: [574, 18.2, 27.0, 5.9, 43.9, 7.8, 3.3, 0.03] },
  { terms: ['erdnussbutter', 'erdnussmus'], label: 'Erdnussmus', per100g: [598, 25.0, 12.0, 5.0, 50.0, 7.0, 8.0, 0.05], elGrams: 15 },
  { terms: ['pinienkerne'], label: 'Pinienkerne', per100g: [673, 13.7, 9.4, 3.6, 68.4, 4.9, 3.7, 0.01], elGrams: 10 },
  { terms: ['sonnenblumenkerne'], label: 'Sonnenblumenkerne', per100g: [584, 20.8, 12.3, 2.6, 51.5, 4.5, 8.6, 0.02], elGrams: 10 },
  { terms: ['kürbiskerne'], label: 'Kürbiskerne', per100g: [559, 30.2, 4.7, 1.4, 49.1, 8.7, 6.0, 0.02], elGrams: 10 },
  { terms: ['sesam', 'leinsamen', 'chiasamen', 'mohn'], label: 'Saaten', per100g: [560, 18.0, 10.0, 1.0, 48.0, 6.5, 14.0, 0.03], elGrams: 10, tlGrams: 3.5 },
  { terms: ['kokosraspel', 'kokosflocken'], label: 'Kokosraspel', per100g: [660, 6.9, 6.4, 6.4, 64.5, 57.2, 16.3, 0.09], elGrams: 8 },

  // --- Zucker & Süßungsmittel ---
  { terms: ['puderzucker', 'staubzucker'], label: 'Puderzucker', per100g: [398, 0, 99.5, 99.5, 0, 0, 0, 0], elGrams: 10, tlGrams: 4 },
  { terms: ['brauner zucker', 'rohrzucker', 'vollrohrzucker'], label: 'Brauner Zucker', per100g: [380, 0.1, 95.0, 94.0, 0, 0, 0, 0.07], elGrams: 12, tlGrams: 4 },
  { terms: ['honig'], label: 'Honig', per100g: [304, 0.3, 82.4, 82.1, 0, 0, 0.2, 0.01], density: 1.4, elGrams: 20, tlGrams: 7 },
  { terms: ['ahornsirup', 'agavendicksaft', 'sirup'], label: 'Sirup', per100g: [260, 0, 67.0, 60.0, 0, 0, 0, 0.03], density: 1.33, elGrams: 18, tlGrams: 6 },
  { terms: ['backmalz', 'malz'], label: 'Backmalz', per100g: [365, 9.0, 79.0, 14.0, 1.5, 0.3, 6.0, 0.02], tlGrams: 5 },
  { terms: ['marmelade', 'konfitüre'], label: 'Marmelade', per100g: [250, 0.4, 60.0, 56.0, 0.1, 0, 1.0, 0.03], elGrams: 20, tlGrams: 7 },
  { terms: ['zucker'], label: 'Zucker', per100g: [400, 0, 100.0, 100.0, 0, 0, 0, 0], elGrams: 12, tlGrams: 4 },

  // --- Fette & Öle ---
  { terms: ['butterschmalz', 'ghee'], label: 'Butterschmalz', per100g: [898, 0.1, 0, 0, 99.5, 62.0, 0, 0], elGrams: 14, tlGrams: 5 },
  { terms: ['butter'], label: 'Butter', per100g: [741, 0.7, 0.6, 0.6, 82.0, 54.0, 0, 0.03], elGrams: 15, tlGrams: 5 },
  { terms: ['margarine'], label: 'Margarine', per100g: [717, 0.2, 0.4, 0.2, 80.0, 22.0, 0, 0.4], elGrams: 15, tlGrams: 5 },
  { terms: ['olivenöl'], label: 'Olivenöl', per100g: [884, 0, 0, 0, 100.0, 13.8, 0, 0], density: 0.92, elGrams: 13.5, tlGrams: 4.5 },
  { terms: ['kokosöl', 'kokosfett'], label: 'Kokosöl', per100g: [890, 0, 0, 0, 99.0, 86.5, 0, 0], density: 0.92, elGrams: 13.5, tlGrams: 4.5 },
  { terms: ['rapsöl', 'sonnenblumenöl', 'sesamöl', 'pflanzenöl', 'speiseöl', 'leinöl', 'öl'], label: 'Pflanzenöl', per100g: [884, 0, 0, 0, 100.0, 10.0, 0, 0], density: 0.92, elGrams: 13.5, tlGrams: 4.5 },

  // --- Milchprodukte & Eier ---
  { terms: ['eigelb', 'eidotter'], label: 'Eigelb', per100g: [322, 16.0, 0.6, 0.3, 27.0, 8.7, 0, 0.12], pieceGrams: 18 },
  { terms: ['eiweiß', 'eiklar'], label: 'Eiweiß', per100g: [48, 11.0, 0.7, 0.7, 0.2, 0, 0, 0.4], pieceGrams: 35 },
  { terms: ['eier', 'ei'], label: 'Ei', per100g: [143, 12.6, 0.7, 0.4, 9.9, 3.1, 0, 0.35], pieceGrams: 55 },
  { terms: ['kokosmilch'], label: 'Kokosmilch', per100g: [197, 2.0, 2.8, 2.0, 19.8, 17.5, 0, 0.04], density: 0.99, elGrams: 15 },
  { terms: ['hafermilch', 'haferdrink', 'sojamilch', 'mandelmilch'], label: 'Pflanzendrink', per100g: [45, 0.8, 7.0, 4.0, 1.5, 0.2, 0.8, 0.1], density: 1.02 },
  { terms: ['buttermilch'], label: 'Buttermilch', per100g: [37, 3.5, 4.2, 4.2, 0.7, 0.4, 0, 0.15], density: 1.03 },
  { terms: ['vollmilch', 'milch'], label: 'Milch (3,5 %)', per100g: [64, 3.3, 4.8, 4.8, 3.5, 2.2, 0, 0.12], density: 1.03, elGrams: 15 },
  { terms: ['crème fraîche', 'creme fraiche'], label: 'Crème fraîche', per100g: [292, 2.4, 2.6, 2.6, 30.0, 20.0, 0, 0.08], elGrams: 15 },
  { terms: ['schmand'], label: 'Schmand', per100g: [240, 2.6, 3.0, 3.0, 24.0, 15.5, 0, 0.1], elGrams: 15 },
  { terms: ['saure sahne', 'sauerrahm'], label: 'Saure Sahne', per100g: [115, 3.0, 3.2, 3.2, 10.0, 6.5, 0, 0.1], elGrams: 15 },
  { terms: ['schlagsahne', 'schlagobers', 'sahne', 'rahm'], label: 'Schlagsahne', per100g: [292, 2.4, 3.2, 3.2, 30.0, 19.5, 0, 0.08], density: 0.99, elGrams: 15 },
  { terms: ['mascarpone'], label: 'Mascarpone', per100g: [402, 4.8, 2.5, 2.5, 41.0, 26.5, 0, 0.1], elGrams: 20 },
  { terms: ['ricotta'], label: 'Ricotta', per100g: [154, 11.3, 3.0, 2.5, 11.0, 7.0, 0, 0.25], elGrams: 20 },
  { terms: ['frischkäse'], label: 'Frischkäse', per100g: [248, 5.5, 2.5, 2.5, 24.0, 16.0, 0, 0.8], elGrams: 20 },
  { terms: ['magerquark', 'topfen'], label: 'Quark (mager)', per100g: [68, 12.2, 3.9, 3.9, 0.3, 0.2, 0, 0.1], elGrams: 20 },
  { terms: ['quark', 'skyr'], label: 'Quark/Skyr', per100g: [96, 11.0, 3.8, 3.8, 4.0, 2.5, 0, 0.1], elGrams: 20 },
  { terms: ['joghurt'], label: 'Joghurt (3,5 %)', per100g: [65, 3.8, 4.2, 4.2, 3.5, 2.3, 0, 0.12], elGrams: 15 },
  { terms: ['parmesan', 'parmigiano', 'pecorino', 'grana padano'], label: 'Parmesan', per100g: [402, 35.6, 0, 0, 28.4, 18.8, 0, 1.8], elGrams: 10 },
  { terms: ['mozzarella', 'burrata'], label: 'Mozzarella', per100g: [252, 18.5, 1.0, 0.7, 19.5, 12.5, 0, 0.6], pieceGrams: 125 },
  { terms: ['feta', 'schafskäse', 'hirtenkäse'], label: 'Feta', per100g: [264, 14.2, 0.7, 0.5, 22.0, 15.0, 0, 2.4], pieceGrams: 150 },
  { terms: ['gouda', 'emmentaler', 'bergkäse', 'cheddar', 'gruyère', 'käse'], label: 'Hart-/Schnittkäse', per100g: [356, 25.0, 0.1, 0, 28.0, 18.0, 0, 1.6] },

  // --- Gemüse, Pilze & Hülsenfrüchte ---
  { terms: ['tomatenmark'], label: 'Tomatenmark', per100g: [89, 4.3, 14.2, 11.5, 0.5, 0.1, 4.1, 0.3], elGrams: 20, tlGrams: 7 },
  { terms: ['pesto'], label: 'Pesto', per100g: [425, 5.0, 6.0, 2.0, 42.0, 6.5, 2.0, 2.2], elGrams: 18, tlGrams: 6 },
  { terms: ['san-marzano-tomaten', 'dosentomaten', 'passierte tomaten', 'tomaten', 'tomate', 'paradeiser', 'cherrytomaten'], label: 'Tomaten', per100g: [22, 1.0, 3.2, 2.8, 0.2, 0, 1.2, 0.05], pieceGrams: 90 },
  { terms: ['knoblauchzehe', 'knoblauchzehen', 'knoblauch'], label: 'Knoblauch', per100g: [142, 6.0, 28.4, 1.0, 0.5, 0.1, 2.1, 0.04], pieceGrams: 4 },
  { terms: ['frühlingszwiebel', 'lauchzwiebel'], label: 'Frühlingszwiebel', per100g: [32, 1.8, 5.5, 2.3, 0.2, 0, 2.6, 0.04], pieceGrams: 25 },
  { terms: ['schalotte', 'zwiebel'], label: 'Zwiebel', per100g: [34, 1.2, 6.6, 4.2, 0.2, 0, 1.8, 0.01], pieceGrams: 90 },
  { terms: ['karotte', 'möhre', 'rüebli'], label: 'Karotte', per100g: [36, 1.0, 6.8, 4.7, 0.2, 0, 3.6, 0.08], pieceGrams: 80 },
  { terms: ['sellerie', 'stangensellerie'], label: 'Sellerie', per100g: [21, 1.0, 2.2, 1.5, 0.2, 0, 2.2, 0.2], pieceGrams: 40 },
  { terms: ['lauch', 'porree'], label: 'Lauch', per100g: [31, 2.1, 4.5, 2.0, 0.3, 0, 2.5, 0.03], pieceGrams: 180 },
  { terms: ['paprikapulver'], label: 'Paprikapulver', per100g: [282, 14.1, 34.0, 10.3, 12.9, 2.1, 34.9, 0.17], tlGrams: 3 },
  { terms: ['paprika'], label: 'Paprika', per100g: [31, 1.1, 5.4, 4.2, 0.3, 0, 2.1, 0.01], pieceGrams: 160 },
  { terms: ['zucchini'], label: 'Zucchini', per100g: [19, 1.6, 2.2, 2.0, 0.4, 0.1, 1.1, 0.01], pieceGrams: 200 },
  { terms: ['aubergine', 'melanzani'], label: 'Aubergine', per100g: [24, 1.0, 3.0, 2.5, 0.2, 0, 3.0, 0.01], pieceGrams: 250 },
  { terms: ['gurke'], label: 'Gurke', per100g: [13, 0.6, 2.0, 1.7, 0.2, 0, 0.5, 0.01], pieceGrams: 300 },
  { terms: ['brokkoli'], label: 'Brokkoli', per100g: [34, 3.2, 2.7, 1.7, 0.4, 0.1, 3.0, 0.05] },
  { terms: ['blumenkohl', 'karfiol'], label: 'Blumenkohl', per100g: [25, 2.4, 2.3, 2.0, 0.3, 0.1, 2.6, 0.05] },
  { terms: ['spinat', 'babyspinat'], label: 'Spinat', per100g: [23, 2.8, 0.8, 0.4, 0.3, 0.1, 2.6, 0.18] },
  { terms: ['champignon', 'pilze', 'steinpilz'], label: 'Pilze', per100g: [22, 3.1, 0.6, 0.5, 0.3, 0.1, 2.0, 0.02] },
  { terms: ['kürbis', 'hokkaido'], label: 'Kürbis', per100g: [37, 1.2, 7.0, 2.8, 0.2, 0, 1.9, 0.01] },
  { terms: ['rotkohl', 'weißkohl', 'spitzkohl', 'kohl'], label: 'Kohl', per100g: [28, 1.5, 4.2, 3.2, 0.2, 0, 2.6, 0.04] },
  { terms: ['kichererbse'], label: 'Kichererbsen', per100g: [126, 7.0, 15.0, 2.5, 2.6, 0.3, 6.0, 0.4] },
  { terms: ['kidneybohne', 'weiße bohne', 'bohne'], label: 'Bohnen', per100g: [108, 7.5, 14.0, 1.5, 0.6, 0.1, 6.4, 0.3] },
  { terms: ['linse'], label: 'Linsen', per100g: [116, 9.0, 15.5, 1.8, 0.4, 0.1, 7.9, 0.02] },
  { terms: ['erbse'], label: 'Erbsen', per100g: [81, 5.4, 11.5, 5.5, 0.4, 0.1, 5.1, 0.01] },
  { terms: ['mais'], label: 'Mais', per100g: [96, 3.4, 17.5, 4.5, 1.2, 0.2, 2.7, 0.04] },
  { terms: ['avocado'], label: 'Avocado', per100g: [160, 1.9, 0.4, 0.4, 15.0, 2.1, 6.7, 0.02], pieceGrams: 150 },
  { terms: ['oliven', 'olive'], label: 'Oliven', per100g: [145, 1.0, 1.0, 0, 14.5, 2.0, 3.2, 2.8], pieceGrams: 4 },
  { terms: ['kaper'], label: 'Kapern', per100g: [23, 2.4, 1.7, 0.4, 0.9, 0.2, 3.2, 5.5], tlGrams: 5 },
  { terms: ['rucola', 'feldsalat', 'kopfsalat', 'salat'], label: 'Blattsalat', per100g: [18, 1.5, 1.6, 1.0, 0.3, 0, 1.5, 0.04] },
  { terms: ['ingwer'], label: 'Ingwer', per100g: [80, 1.8, 15.8, 1.7, 0.8, 0.2, 2.0, 0.03], pieceGrams: 20 },
  { terms: ['chilischote', 'chili'], label: 'Chili', per100g: [40, 1.9, 7.3, 5.3, 0.4, 0, 1.5, 0.02], pieceGrams: 10 },

  // --- Obst ---
  { terms: ['zitronensaft'], label: 'Zitronensaft', per100g: [22, 0.4, 6.9, 2.5, 0.2, 0, 0.3, 0], density: 1.03, elGrams: 15, tlGrams: 5 },
  { terms: ['zitronenabrieb', 'zitronenschale'], label: 'Zitronenschale', per100g: [47, 1.5, 5.4, 4.2, 0.3, 0, 10.6, 0.02], tlGrams: 3 },
  { terms: ['zitrone'], label: 'Zitrone', per100g: [29, 1.1, 3.2, 2.5, 0.3, 0, 2.8, 0], pieceGrams: 60 },
  { terms: ['limette'], label: 'Limette', per100g: [30, 0.7, 7.7, 1.7, 0.2, 0, 2.8, 0], pieceGrams: 45 },
  { terms: ['orangensaft'], label: 'Orangensaft', per100g: [45, 0.7, 9.8, 8.4, 0.2, 0, 0.2, 0], density: 1.04, elGrams: 15 },
  { terms: ['orange'], label: 'Orange', per100g: [47, 0.9, 9.2, 8.4, 0.1, 0, 2.4, 0], pieceGrams: 150 },
  { terms: ['apfel'], label: 'Apfel', per100g: [52, 0.3, 11.4, 10.4, 0.2, 0, 2.4, 0], pieceGrams: 150 },
  { terms: ['birne'], label: 'Birne', per100g: [57, 0.4, 12.4, 9.8, 0.1, 0, 3.1, 0], pieceGrams: 160 },
  { terms: ['banane'], label: 'Banane', per100g: [89, 1.1, 20.0, 12.2, 0.3, 0.1, 2.6, 0], pieceGrams: 120 },
  { terms: ['erdbeere'], label: 'Erdbeeren', per100g: [32, 0.7, 5.5, 4.9, 0.3, 0, 2.0, 0] },
  { terms: ['himbeere'], label: 'Himbeeren', per100g: [34, 1.2, 4.8, 4.4, 0.3, 0, 6.5, 0] },
  { terms: ['blaubeere', 'heidelbeere'], label: 'Heidelbeeren', per100g: [42, 0.7, 7.4, 6.0, 0.3, 0, 4.9, 0] },
  { terms: ['rosine', 'sultanine'], label: 'Rosinen', per100g: [299, 3.1, 68.0, 59.0, 0.5, 0.1, 3.7, 0.03], elGrams: 12 },

  // --- Fleisch, Fisch & Pflanzliche Proteine ---
  { terms: ['rinderhack', 'rindfleisch', 'rind'], label: 'Rindfleisch', per100g: [190, 20.0, 0, 0, 12.0, 5.0, 0, 0.18] },
  { terms: ['hackfleisch', 'faschiertes'], label: 'Hackfleisch', per100g: [220, 18.5, 0, 0, 16.0, 6.5, 0, 0.2] },
  { terms: ['hähnchenbrust', 'hühnerbrust', 'hähnchen', 'hühnchen', 'pute'], label: 'Geflügel', per100g: [115, 23.0, 0, 0, 2.4, 0.7, 0, 0.15] },
  { terms: ['pancetta', 'guanciale', 'speck', 'bacon'], label: 'Speck', per100g: [400, 14.0, 0.5, 0.5, 38.0, 13.0, 0, 3.5] },
  { terms: ['schinken', 'prosciutto'], label: 'Schinken', per100g: [145, 22.0, 0.5, 0.3, 6.0, 2.2, 0, 2.8] },
  { terms: ['salami', 'chorizo', 'wurst'], label: 'Wurst', per100g: [340, 18.0, 1.0, 0.5, 29.0, 11.0, 0, 3.0] },
  { terms: ['lachs'], label: 'Lachs', per100g: [208, 20.0, 0, 0, 13.5, 3.0, 0, 0.12] },
  { terms: ['thunfisch'], label: 'Thunfisch', per100g: [132, 28.0, 0, 0, 1.5, 0.4, 0, 0.9] },
  { terms: ['garnele', 'shrimps', 'scampi'], label: 'Garnelen', per100g: [99, 21.0, 0.2, 0, 1.2, 0.3, 0, 0.6] },
  { terms: ['tofu'], label: 'Tofu', per100g: [126, 13.0, 1.0, 0.5, 7.5, 1.2, 1.0, 0.03] },

  // --- Flüssigkeiten, Würzmittel & Kräuter ---
  { terms: ['wasser'], label: 'Wasser', per100g: [0, 0, 0, 0, 0, 0, 0, 0], density: 1.0, elGrams: 15, tlGrams: 5 },
  { terms: ['gemüsebrühe', 'hühnerbrühe', 'rinderbrühe', 'brühe', 'fond'], label: 'Brühe', per100g: [6, 0.4, 0.4, 0.2, 0.2, 0, 0, 0.8], density: 1.0 },
  { terms: ['weißwein', 'rotwein', 'wein'], label: 'Wein', per100g: [80, 0.1, 2.5, 1.0, 0, 0, 0, 0.01], density: 0.99 },
  { terms: ['sojasauce', 'sojasoße'], label: 'Sojasauce', per100g: [53, 8.0, 4.9, 0.4, 0.6, 0, 0.8, 14.0], density: 1.15, elGrams: 15, tlGrams: 5 },
  { terms: ['balsamico', 'apfelessig', 'weißweinessig', 'essig'], label: 'Essig', per100g: [22, 0, 3.0, 2.5, 0, 0, 0, 0.02], density: 1.02, elGrams: 15, tlGrams: 5 },
  { terms: ['senf'], label: 'Senf', per100g: [102, 5.0, 5.8, 4.0, 5.5, 0.4, 3.5, 3.2], elGrams: 15, tlGrams: 5 },
  { terms: ['mayonnaise', 'mayo'], label: 'Mayonnaise', per100g: [680, 1.2, 2.0, 1.5, 74.0, 6.0, 0, 1.4], elGrams: 15, tlGrams: 5 },
  { terms: ['ketchup'], label: 'Ketchup', per100g: [101, 1.3, 22.0, 19.0, 0.2, 0, 1.2, 2.0], elGrams: 15, tlGrams: 5 },
  { terms: ['meersalz', 'steinsalz', 'salz'], label: 'Salz', per100g: [0, 0, 0, 0, 0, 0, 0, 100.0], elGrams: 18, tlGrams: 6 },
  { terms: ['pfeffer'], label: 'Pfeffer', per100g: [251, 10.4, 38.6, 0.6, 3.3, 1.4, 25.3, 0.05], tlGrams: 2.5 },
  {
    terms: ['oregano', 'basilikum', 'petersilie', 'schnittlauch', 'rosmarin', 'thymian', 'dill', 'koriander', 'majoran', 'salbei', 'minze'],
    label: 'Kräuter',
    per100g: [45, 3.2, 4.5, 0.5, 0.8, 0.1, 4.0, 0.05],
    tlGrams: 1.5,
    elGrams: 5,
  },
  {
    terms: ['curry', 'zimt', 'muskat', 'kreuzkümmel', 'kurkuma', 'kardamom', 'nelken'],
    label: 'Gewürz',
    per100g: [280, 9.0, 40.0, 2.0, 7.0, 1.5, 25.0, 0.1],
    tlGrams: 2.5,
  },
];

// Precompute longest-first search index so e.g. "tomatenmark" always beats "tomate"
const SEARCH_INDEX: Array<{ term: string; entry: NutritionEntry }> = NUTRITION_DB.flatMap((entry) =>
  entry.terms.map((term) => ({ term, entry })),
).sort((a, b) => b.term.length - a.term.length);

function normalize(str: string): string {
  return str.trim().toLowerCase().replace(/\s+/g, ' ');
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function findNutritionEntry(rawName: string): NutritionEntry | null {
  // Handle slash alternatives like "Zucker/Honig/Backmalz" by picking the first segment first
  const segments = rawName.split('/').map((s) => normalize(s)).filter(Boolean);
  const candidates = segments.length > 0 ? [...segments, normalize(rawName)] : [normalize(rawName)];

  for (const candidate of candidates) {
    if (!candidate) continue;
    for (const { term, entry } of SEARCH_INDEX) {
      if (term.length <= 3) {
        const re = new RegExp(`(^|[^a-zäöüß])${escapeRegExp(term)}($|[^a-zäöüß])`, 'i');
        if (re.test(candidate)) return entry;
      } else if (candidate.includes(term)) {
        return entry;
      }
    }
  }
  return null;
}

function convertToGrams(amount: number, rawUnit: string, entry: NutritionEntry): number | null {
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const unit = normalize(rawUnit).replace(/\.$/, '');
  const density = entry.density ?? 1.0;

  if (unit === 'g' || unit === 'gr' || unit === 'gramm') return amount;
  if (unit === 'kg' || unit === 'kilogramm') return amount * 1000;
  if (unit === 'mg') return amount / 1000;
  if (unit === 'ml' || unit === 'milliliter') return amount * density;
  if (unit === 'cl') return amount * 10 * density;
  if (unit === 'dl') return amount * 100 * density;
  if (unit === 'l' || unit === 'liter') return amount * 1000 * density;
  if (unit === 'el' || unit === 'esslöffel') return amount * (entry.elGrams ?? 15);
  if (unit === 'tl' || unit === 'teelöffel') return amount * (entry.tlGrams ?? 5);
  if (unit === 'prise' || unit === 'prisen') return amount * 0.5;
  if (unit === 'zehe' || unit === 'zehen') return amount * (entry.pieceGrams ?? 4);
  if (unit === 'pck' || unit === 'päckchen' || unit === 'beutel') return amount * (entry.pckGrams ?? 10);
  if (unit === 'tasse' || unit === 'tassen' || unit === 'cup' || unit === 'cups') {
    return amount * 200 * density;
  }
  if (unit === 'dose' || unit === 'dosen') return amount * 400;
  if (unit === 'scheibe' || unit === 'scheiben') return amount * 25;
  if (unit === 'handvoll' || unit === 'bund') return amount * 25;
  if (
    unit === 'stück' ||
    unit === 'stk' ||
    unit === 'st' ||
    unit === '' ||
    unit === 'mal'
  ) {
    return amount * (entry.pieceGrams ?? 100);
  }
  return null;
}

export interface MatchedIngredientNutrition {
  name: string;
  matchedLabel: string;
  grams: number;
  kcal: number;
}

export interface CalculatedRecipeNutrition {
  source: 'manual' | 'estimated';
  hasData: boolean;
  perServing: NutritionValues;
  total: NutritionValues;
  per100g: NutritionValues | null;
  totalWeightGrams: number;
  matchedItems: MatchedIngredientNutrition[];
  unmatchedItems: string[];
  unquantifiedItems: string[];
  coverageRatio: number;
  /** Always contains the automatic estimate even when a manual override is active. */
  estimatedPerServing: NutritionValues;
  estimatedTotal: NutritionValues;
  estimatedTotalWeightGrams: number;
}

function emptyMacros(): NutritionValues {
  return {
    kcal: 0,
    protein: 0,
    carbs: 0,
    sugar: 0,
    fat: 0,
    saturatedFat: 0,
    fiber: 0,
    salt: 0,
  };
}

function scaleMacros(values: NutritionValues, factor: number): NutritionValues {
  return {
    kcal: values.kcal * factor,
    protein: values.protein * factor,
    carbs: values.carbs * factor,
    sugar: values.sugar * factor,
    fat: values.fat * factor,
    saturatedFat: values.saturatedFat * factor,
    fiber: values.fiber * factor,
    salt: values.salt * factor,
  };
}

export function calculateRecipeNutrition(
  ingredients: Ingredient[],
  baseServings: number,
  currentServings: number,
  manualOverride?: RecipeNutritionOverride,
): CalculatedRecipeNutrition {
  const safeBase = baseServings > 0 ? baseServings : 1;
  const safeCurrent = currentServings > 0 ? currentServings : safeBase;
  const scaleFactor = safeCurrent / safeBase;

  const estimatedTotal = emptyMacros();
  let totalWeightGrams = 0;
  const matchedItems: MatchedIngredientNutrition[] = [];
  const unmatchedItems: string[] = [];
  const unquantifiedItems: string[] = [];

  for (const ing of ingredients) {
    const cleanName = ing.name.trim();
    if (!cleanName) continue;

    if (!ing.amount || ing.amount <= 0 || normalize(ing.unit).startsWith('n.b')) {
      unquantifiedItems.push(cleanName);
      continue;
    }

    const scaledAmount = ing.amount * scaleFactor;
    const entry = findNutritionEntry(cleanName);
    if (!entry) {
      unmatchedItems.push(cleanName);
      continue;
    }

    const grams = convertToGrams(scaledAmount, ing.unit, entry);
    if (grams === null || grams <= 0) {
      unmatchedItems.push(cleanName);
      continue;
    }

    const factor = grams / 100;
    const itemKcal = entry.per100g[0] * factor;
    estimatedTotal.kcal += itemKcal;
    estimatedTotal.protein += entry.per100g[1] * factor;
    estimatedTotal.carbs += entry.per100g[2] * factor;
    estimatedTotal.sugar += entry.per100g[3] * factor;
    estimatedTotal.fat += entry.per100g[4] * factor;
    estimatedTotal.saturatedFat += entry.per100g[5] * factor;
    estimatedTotal.fiber += entry.per100g[6] * factor;
    estimatedTotal.salt += entry.per100g[7] * factor;
    totalWeightGrams += grams;

    matchedItems.push({
      name: cleanName,
      matchedLabel: entry.label,
      grams,
      kcal: itemKcal,
    });
  }

  const estimatedPerServing = scaleMacros(estimatedTotal, 1 / safeCurrent);
  const quantifiedTotal = matchedItems.length + unmatchedItems.length;
  const coverageRatio = quantifiedTotal > 0 ? matchedItems.length / quantifiedTotal : 0;

  if (manualOverride && manualOverride.basis === 'per-serving') {
    const perServing: NutritionValues = {
      kcal: manualOverride.kcal,
      protein: manualOverride.protein,
      carbs: manualOverride.carbs,
      sugar: manualOverride.sugar,
      fat: manualOverride.fat,
      saturatedFat: manualOverride.saturatedFat,
      fiber: manualOverride.fiber,
      salt: manualOverride.salt,
    };
    const total = scaleMacros(perServing, safeCurrent);
    const per100g = totalWeightGrams > 0 ? scaleMacros(total, 100 / totalWeightGrams) : null;
    return {
      source: 'manual',
      hasData: true,
      perServing,
      total,
      per100g,
      totalWeightGrams,
      matchedItems,
      unmatchedItems,
      unquantifiedItems,
      coverageRatio,
      estimatedPerServing,
      estimatedTotal,
      estimatedTotalWeightGrams: totalWeightGrams,
    };
  }

  const per100g = totalWeightGrams > 0 ? scaleMacros(estimatedTotal, 100 / totalWeightGrams) : null;
  return {
    source: 'estimated',
    hasData: matchedItems.length > 0 && totalWeightGrams > 0,
    perServing: estimatedPerServing,
    total: estimatedTotal,
    per100g,
    totalWeightGrams,
    matchedItems,
    unmatchedItems,
    unquantifiedItems,
    coverageRatio,
    estimatedPerServing,
    estimatedTotal,
    estimatedTotalWeightGrams: totalWeightGrams,
  };
}

export function formatKcal(value: number): string {
  return Math.round(value).toLocaleString('de-DE');
}

export function formatMacroGrams(value: number, decimals = 1): string {
  if (!Number.isFinite(value) || value < 0.05) {
    return '0 g';
  }
  const formatted = value.toLocaleString('de-DE', {
    minimumFractionDigits: value < 10 ? decimals : 0,
    maximumFractionDigits: value < 10 ? decimals : 1,
  });
  return `${formatted} g`;
}
