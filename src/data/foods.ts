/**
 * Budget food database for the STRIVE nutrition engine.
 * Prices are planning estimates in Indian rupees for a typical Indian city (2025-2026) and
 * can change by store and city. They are not verified live prices.
 * Macros are typical values per stated unit from standard food composition tables and are approximate.
 */
export interface Food {
  id: string;
  name: string;
  category: 'protein' | 'carb' | 'fat' | 'vegetable' | 'fruit' | 'dairy' | 'snack';
  unit: string;
  proteinG: number;
  carbsG: number;
  fatG: number;
  calories: number;
  priceInr: number;
  veg: boolean;
  tags: string[];
}

export const FOODS: Food[] = [
  { id: 'egg', name: 'Whole egg', category: 'protein', unit: '1 egg (50 g)', proteinG: 6.3, carbsG: 0.4, fatG: 4.8, calories: 72, priceInr: 7, veg: false, tags: ['protein', 'budget'] },
  { id: 'egg_white', name: 'Egg white', category: 'protein', unit: '1 white (33 g)', proteinG: 3.6, carbsG: 0.2, fatG: 0.1, calories: 17, priceInr: 5, veg: false, tags: ['protein', 'budget'] },
  { id: 'milk_toned', name: 'Toned milk', category: 'dairy', unit: '250 ml', proteinG: 8, carbsG: 12, fatG: 7.5, calories: 145, priceInr: 15, veg: true, tags: ['protein', 'budget'] },
  { id: 'curd', name: 'Curd (dahi)', category: 'dairy', unit: '200 g', proteinG: 7, carbsG: 9, fatG: 8, calories: 137, priceInr: 18, veg: true, tags: ['protein', 'budget'] },
  { id: 'paneer', name: 'Paneer', category: 'dairy', unit: '100 g', proteinG: 18, carbsG: 3, fatG: 20, calories: 265, priceInr: 45, veg: true, tags: ['protein'] },
  { id: 'soya_chunks', name: 'Soya chunks (dry)', category: 'protein', unit: '50 g dry', proteinG: 26, carbsG: 16, fatG: 1, calories: 172, priceInr: 10, veg: true, tags: ['protein', 'budget', 'hostel'] },
  { id: 'dal_toor', name: 'Toor dal (cooked)', category: 'protein', unit: '1 bowl (150 g cooked, 50 g dry)', proteinG: 12, carbsG: 30, fatG: 1, calories: 175, priceInr: 9, veg: true, tags: ['protein', 'budget', 'hostel'] },
  { id: 'chana', name: 'Chana (black gram, cooked)', category: 'protein', unit: '1 bowl (150 g cooked, 50 g dry)', proteinG: 12, carbsG: 28, fatG: 2, calories: 175, priceInr: 8, veg: true, tags: ['protein', 'budget', 'hostel'] },
  { id: 'moong', name: 'Moong dal (cooked)', category: 'protein', unit: '1 bowl (150 g cooked, 50 g dry)', proteinG: 11, carbsG: 27, fatG: 0.5, calories: 160, priceInr: 10, veg: true, tags: ['protein', 'budget', 'hostel'] },
  { id: 'rajma', name: 'Rajma (cooked)', category: 'protein', unit: '1 bowl (150 g cooked, 50 g dry)', proteinG: 11, carbsG: 30, fatG: 0.5, calories: 170, priceInr: 10, veg: true, tags: ['protein', 'budget', 'hostel'] },
  { id: 'chicken', name: 'Chicken breast (raw, cooked weight lower)', category: 'protein', unit: '100 g raw', proteinG: 22, carbsG: 0, fatG: 2.5, calories: 115, priceInr: 30, veg: false, tags: ['protein'] },
  { id: 'peanuts', name: 'Roasted peanuts', category: 'fat', unit: '30 g', proteinG: 8, carbsG: 5, fatG: 15, calories: 175, priceInr: 5, veg: true, tags: ['protein', 'budget', 'snack'] },
  { id: 'sattu', name: 'Sattu (roasted gram flour)', category: 'protein', unit: '40 g', proteinG: 9, carbsG: 24, fatG: 2, calories: 150, priceInr: 6, veg: true, tags: ['protein', 'budget', 'hostel'] },
  { id: 'whey_scoop', name: 'Whey protein (optional)', category: 'protein', unit: '1 scoop (30 g)', proteinG: 24, carbsG: 3, fatG: 2, calories: 120, priceInr: 70, veg: true, tags: ['protein', 'supplement', 'optional'] },
  { id: 'rice', name: 'Cooked rice', category: 'carb', unit: '1 bowl (150 g cooked, ~55 g raw)', proteinG: 4, carbsG: 40, fatG: 0.5, calories: 180, priceInr: 7, veg: true, tags: ['carb', 'budget', 'hostel'] },
  { id: 'roti', name: 'Whole-wheat roti', category: 'carb', unit: '2 rotis (60 g atta)', proteinG: 7, carbsG: 42, fatG: 1.5, calories: 215, priceInr: 6, veg: true, tags: ['carb', 'budget', 'hostel'] },
  { id: 'poha', name: 'Poha (flattened rice)', category: 'carb', unit: '50 g dry', proteinG: 3, carbsG: 38, fatG: 1, calories: 175, priceInr: 5, veg: true, tags: ['carb', 'budget', 'hostel'] },
  { id: 'oats', name: 'Rolled oats', category: 'carb', unit: '50 g', proteinG: 6, carbsG: 33, fatG: 3.5, calories: 190, priceInr: 10, veg: true, tags: ['carb', 'hostel'] },
  { id: 'banana', name: 'Banana', category: 'fruit', unit: '1 medium', proteinG: 1.3, carbsG: 27, fatG: 0.3, calories: 105, priceInr: 5, veg: true, tags: ['carb', 'budget'] },
  { id: 'bread', name: 'Brown bread', category: 'carb', unit: '2 slices', proteinG: 6, carbsG: 30, fatG: 2, calories: 160, priceInr: 10, veg: true, tags: ['carb', 'hostel'] },
  { id: 'oil', name: 'Cooking oil', category: 'fat', unit: '10 g (1 tbsp)', proteinG: 0, carbsG: 0, fatG: 10, calories: 90, priceInr: 2, veg: true, tags: ['fat', 'budget'] },
  { id: 'mixed_veg', name: 'Mixed vegetables', category: 'vegetable', unit: '150 g', proteinG: 2, carbsG: 10, fatG: 0.5, calories: 55, priceInr: 12, veg: true, tags: ['vegetable', 'budget'] },
  { id: 'palak', name: 'Spinach (palak)', category: 'vegetable', unit: '100 g', proteinG: 2.9, carbsG: 3.6, fatG: 0.4, calories: 23, priceInr: 8, veg: true, tags: ['vegetable', 'budget'] },
  { id: 'groundnut_chikki', name: 'Groundnut chikki', category: 'snack', unit: '1 piece (25 g)', proteinG: 5, carbsG: 15, fatG: 8, calories: 150, priceInr: 8, veg: true, tags: ['snack', 'budget'] },
];

export const FOOD_BY_ID: Record<string, Food> = Object.fromEntries(FOODS.map((f) => [f.id, f]));
