// Builds src/data/foodsSeed.json from USDA FoodData Central SR Legacy + Survey Foods downloads.
// Usage: node scripts/build-food-db.mjs <sr-legacy-json> <survey-json>
// Download sources (public domain, USDA FoodData Central):
//   https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_json_2018-04.zip
//   https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_survey_food_json_2024-10-31.zip
import fs from 'node:fs';
import path from 'node:path';

const [, , srPath, surveyPath] = process.argv;
if (!srPath || !surveyPath) { console.error('Pass the SR Legacy JSON and Survey JSON paths.'); process.exit(1); }
const sr = JSON.parse(fs.readFileSync(srPath, 'utf8')).SRLegacyFoods ?? [];
const sv = JSON.parse(fs.readFileSync(surveyPath, 'utf8')).SurveyFoods ?? [];

const N = (food, id) => {
  const list = food.foodNutrients ?? [];
  const hit = list.find((x) => Number(x.nutrient?.id) === id || Number(x.nutrientId) === id);
  return hit ? Number(hit.amount ?? hit.value) : null;
};
const round = (v, d = 1) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 10 ** d) / 10 ** d);
const num = (v) => (v == null || !Number.isFinite(v) ? 0 : Math.max(0, v));

function nutrients(food) {
  let kcal = N(food, 1008);
  const kj = N(food, 1062);
  if ((kcal == null || kcal <= 0) && kj) kcal = kj / 4.184;
  const proteinG = num(N(food, 1003));
  const fatG = num(N(food, 1004));
  const carbsG = num(N(food, 1005));
  if (kcal == null || kcal <= 0) kcal = proteinG * 4 + carbsG * 4 + fatG * 9;
  if (!kcal || kcal < 5) return null;
  return {
    kcal: Math.round(kcal),
    proteinG: round(proteinG, 1),
    carbsG: round(carbsG, 1),
    fatG: round(fatG, 1),
    fiberG: round(N(food, 1079), 1),
    sugarG: round(N(food, 2000), 1),
    satFatG: round(N(food, 1258), 1),
    sodiumMg: round(N(food, 1093), 0),
  };
}

const TITLE = (s) => s.replace(/\s+/g, ' ').trim();

// Category rules, most specific first.
const CATS = [
  ['supplements', /protein powder|whey protein|protein supplement|mass gainer|meal replacement|nutritional shake|formulated bar|protein bar|nutrition bar|nutritional drink|ensure|boost plus|sports nutrition|creatine/i],
  ['eggs', /\begg(s)?\b|omelet|omelette|frittata|quiche/i],
  ['fish-seafood', /fish|salmon|tuna|prawn|shrimp|crab|lobster|mussel|oyster|sardine|mackerel|tilapia|catfish|cod\b|halibut/i],
  ['meat-poultry', /chicken|beef|pork|lamb|mutton|goat|turkey|duck|bacon|sausage|ham\b|meat|burger patty|steak|veal/i],
  ['dairy', /milk|yogurt|yoghurt|cheese|paneer|curd|butter|ghee|cream|khoa|khoya|lassi|buttermilk/i],
  ['pulses-legumes', /bean|lentil|dal\b|dhal|chickpea|gram\b|pea\b|peas\b|rajma|chole|chana|moong|toor|urad|soybean|soya|tofu|tempeh|hummus|falafel/i],
  ['nuts-seeds', /almond|walnut|cashew|pistachio|peanut|groundnut|hazelnut|pecan|seed|chia|flax|sesame|tahini|nut\b/i],
  ['oils-fats', /oil\b|olive oil|mustard oil|coconut oil|ghee|margarine|lard|shortening/i],
  ['fruits', /apple|banana|mango|orange|grape|berry|berries|papaya|guava|pineapple|watermelon|melon|peach|pear|plum|kiwi|lemon|lime|pomegranate|avocado|fig|date|prune|apricot|cherry|coconut|jackfruit|lychee|sapota|chikoo|amla|fruit/i],
  ['vegetables', /potato|tomato|onion|spinach|palak|broccoli|carrot|cabbage|cauliflower|pepper|cucumber|lettuce|beans|brinjal|eggplant|okra|bhindi|pumpkin|gourd|beet|radish|turnip|mushroom|celery|asparagus|zucchini|squash|vegetable|mixed veg/i],
  ['indian-dishes', /idli|dosa|biryani|upma|sambar|rasam|chutney|samosa|pakora|chapati|roti|paratha|naan|puri|poori|khichdi|pulao|curry|masala|tandoori|kofta|korma|bhaji|thali|pani puri|vada|uttapam|kozhukattai|payasam|halwa|laddu|gulab|barfi|jalebi|rasgulla|kheer/i],
  ['grains-rice', /rice|poha|flattened rice|oats|quinoa|millet|wheat|flour|barley|corn|maize|pasta|noodle|vermicelli|semolina|rava|quinoa|buckwheat|couscous/i],
  ['breads-cereals', /bread|bagel|bun|roll|cracked wheat|muesli|granola|cereal|breakfast|rusk|biscuit|cracker|toast/i],
  ['sweets-desserts', /cake|pie|cookie|brownie|candy|chocolate|sweet|dessert|ice cream|halwa|laddu|gulab|barfi|jalebi|rasgulla|kheer|payasam|pastry|doughnut|muffin|pudding|sugar|honey|jam|jaggery|syrup/i],
  ['beverages', /beverage|tea\b|coffee|juice|cola|soda|drink|water|smoothie|shake|latte|beer|wine|alcohol|squash|milkshake/i],
  ['fast-food', /fast food|mcdonald|burger|pizza|french fries|hot dog|sandwich|wrap|tacos|burrito|chicken nugget|pizza chain/i],
  ['snacks', /snack|chips|crisp|popcorn|namkeen|bhujia|mixture|cracker|pretzel|peanuts/i],
  ['restaurant', /restaurant|diners|denny|applebee|t.g.i|olive garden|kentucky|kfc|subway|domino/i],
];

function categoryFor(name) {
  for (const [cat, re] of CATS) if (re.test(name)) return cat;
  return 'packaged';
}

function dietFor(name, cat) {
  const n = name.toLowerCase();
  const egg = cat === 'eggs' || /\begg(s)?\b|omelet|mayonnaise/i.test(n);
  const meat = cat === 'meat-poultry' || cat === 'fish-seafood' || /chicken|beef|pork|lamb|mutton|fish|salmon|tuna|prawn|shrimp|gelatin|meat|bacon|sausage/i.test(n);
  const dairy = cat === 'dairy' || /milk|yogurt|cheese|paneer|butter|ghee|cream|curd|whey|casein/i.test(n);
  const vegan = !egg && !meat && !dairy && !/honey/i.test(n);
  return { veg: !meat && !egg, vegan, egg };
}

function priceFor(cat) {
  const table = { eggs: 18, dairy: 22, 'meat-poultry': 55, 'fish-seafood': 90, 'pulses-legumes': 16, 'grains-rice': 9, 'breads-cereals': 18, vegetables: 12, fruits: 16, 'nuts-seeds': 110, 'oils-fats': 45, 'spices-condiments': 60, beverages: 12, snacks: 65, 'sweets-desserts': 55, 'fast-food': 35, restaurant: 40, packaged: 35, supplements: 250, 'indian-dishes': 18 };
  return table[cat] ?? 30;
}

// Curated serving overrides for common foods (grams per unit). Accurate household measures.
const SERVING_RULES = [
  [/^egg, whole, boiled|^egg, whole, cooked, hard-boiled|^egg, whole, boiled or poached/i, [['piece', 50], ['g', 1]]],
  [/^egg, whole, raw, fresh/i, [['piece', 50], ['g', 1]]],
  [/^egg, white/i, [['white', 33], ['g', 1]]],
  [/^egg, yolk/i, [['yolk', 17], ['g', 1]]],
  [/^egg, whole, cooked, fried/i, [['egg', 46], ['g', 1]]],
  [/^egg, whole, cooked, scrambled/i, [['serving', 100], ['g', 1]]],
  [/\\bomelet|omelette/i, [['serving', 120], ['g', 1]]],
  [/^chicken, broilers?.*breast|^chicken, breast/i, [['breast', 150], ['g', 1]]],
  [/^rice, (white|brown),.*cooked/i, [['bowl', 150], ['cup', 158], ['g', 1]]],
  [/^rice, brown, (long-grain|medium-grain), cooked/i, [['bowl', 150], ['cup', 195], ['g', 1]]],
  [/^rice, white,.*raw|^rice, brown,.*raw/i, [['cup', 185], ['g', 1]]],
  [/^bread, chapati|^bread, roti|chapati or roti/i, [['piece', 40], ['g', 1]]],
  [/^bread, paratha|paratha/i, [['piece', 60], ['g', 1]]],
  [/^bread, naan|naan/i, [['piece', 90], ['g', 1]]],
  [/^bread, white|^bread, whole-wheat|^bread, brown|bread, pumpernickel/i, [['slice', 28], ['g', 1]]],
  [/^idli/i, [['piece', 40], ['g', 1]]],
  [/poha/i, [['bowl', 150], ['g', 1]]],
  [/^egg, whole, cooked, (hard-boiled|poached)/i, [['piece', 50], ['g', 1]]],
  [/^egg, whole, cooked, fried/i, [['egg', 46], ['g', 1]]],
  [/^dosa/i, [['piece', 80], ['g', 1]]],
  [/biryani/i, [['bowl', 200], ['g', 1]]],
  [/^upma/i, [['bowl', 150], ['g', 1]]],
  [/sambar|rasam/i, [['bowl', 150], ['ml', 1], ['g', 1]]],
  [/^milk, (whole|lowfat|reduced fat|skim|toned)|^milk, nonfat/i, [['glass', 250], ['cup', 244], ['ml', 1]]],
  [/^yogurt, plain|^yogurt, greek, plain/i, [['bowl', 150], ['cup', 245], ['g', 1]]],
  [/(^| )oil|olive oil|mustard oil|coconut oil/i, [['tsp', 4.5], ['tbsp', 13.5], ['g', 1]]],
  [/ghee|butter, clarified/i, [['tsp', 4.5], ['tbsp', 13], ['g', 1]]],
  [/^butter\b/i, [['tsp', 4.7], ['tbsp', 14], ['g', 1]]],
  [/protein powder|whey protein|protein supplement/i, [['scoop', 30], ['g', 1]]],
  [/^banana/i, [['medium', 118], ['g', 1]]],
  [/^apple/i, [['medium', 182], ['g', 1]]],
  [/^orange/i, [['medium', 131], ['g', 1]]],
  [/^mango/i, [['medium', 200], ['g', 1]]],
  [/^papaya/i, [['cup', 145], ['g', 1]]],
  [/^paneer/i, [['cube', 15], ['g', 1]]],
  [/^cheese, paneer/i, [['cube', 15], ['g', 1]]],
  [/^peanut butter/i, [['tbsp', 16], ['g', 1]]],
  [/^oats/i, [['cup', 81], ['g', 1]]],
  [/^almond/i, [['piece', 1.2], ['tbsp', 9], ['g', 1]]],
  [/^peanuts.*roasted/i, [['tbsp', 9], ['g', 1]]],
  [/^potato/i, [['medium', 170], ['g', 1]]],
  [/^tomato/i, [['medium', 123], ['g', 1]]],
  [/^onion/i, [['medium', 110], ['g', 1]]],
  [/tea, (brewed|black|green)|^tea\b/i, [['cup', 240], ['ml', 1]]],
  [/coffee/i, [['cup', 240], ['ml', 1]]],
  [/juice/i, [['glass', 250], ['cup', 248], ['ml', 1]]],
  [/^cola|soda|soft drink/i, [['glass', 250], ['can', 330], ['ml', 1]]],
  [/^honey|sugar|jaggery/i, [['tsp', 4], ['tbsp', 12], ['g', 1]]],
];

const PORTION_LABELS = (unit, desc) => {
  const u = `${unit ?? ''} ${desc ?? ''}`.toLowerCase();
  if (/cup/.test(u)) return 'cup';
  if (/tablespoon|tbsp/.test(u)) return 'tbsp';
  if (/teaspoon|tsp/.test(u)) return 'tsp';
  if (/slice/.test(u)) return 'slice';
  if (/piece|each|unit|item/.test(u)) return 'piece';
  if (/glass/.test(u)) return 'glass';
  if (/bowl/.test(u)) return 'bowl';
  if (/scoop/.test(u)) return 'scoop';
  if (/egg/.test(u)) return 'piece';
  return null;
};

function servingsFor(name, cat, food) {
  for (const [re, list] of SERVING_RULES) if (re.test(name)) return list.map(([unit, grams]) => ({ unit, grams }));
  const out = [];
  for (const p of (food.foodPortions ?? []).slice(0, 12)) {
    const grams = Number(p.gramWeight);
    if (!grams || grams <= 0 || grams > 3000) continue;
    const label = PORTION_LABELS(p.measureUnit?.name ?? '', p.portionDescription ?? '');
    if (!label) continue;
    if (out.some((x) => x.unit === label && Math.abs(x.grams - grams) < grams * 0.25)) continue;
    out.push({ unit: label, grams: Math.round(grams * 10) / 10 });
    if (out.length >= 4) break;
  }
  out.push({ unit: 'serving', grams: 100 });
  out.push({ unit: 'g', grams: 1 });
  return out;
}

const KEYWORD_BUCKETS = [
  // eggs (preparation variants)
  /\begg,|omelet|omelette|frittata|quiche/i,
  // chicken, meat, fish
  /^chicken,|^beef,|^pork,|^lamb,|^goat,|^turkey,|^fish,|^salmon|^tuna|^prawn|^shrimp|^sardine|^mackerel|^tilapia|^cod\b/i,
  // dairy
  /^milk,|^yogurt,|^cheese,|^butter|^ghee|^cream,|paneer|lassi|buttermilk/i,
  // pulses, soya
  /^beans,|^lentils,|^chickpeas|^peas,|^soybeans|^tofu|^tempeh|chana|dal\b/i,
  // nuts and seeds
  /^nuts,|^almonds|^walnuts|^cashew|^pistachio|^peanuts|^seeds,|^chia|^flax|^sesame|peanut butter/i,
  // grains, breads, cereals
  /^rice,|^oats|^quinoa|^millet|^wheat|^flour,|^bread,|^pasta,|^noodles|^cereals|^muesli|^granola|poha/i,
  // fruits
  /^apples,|^bananas,|^oranges,|^mango|^grapes,|^berries,|^strawberries|^blueberries|^papaya|^guava|^pineapple|^watermelon|^peach|^pears,|^plums,|^kiwi|^lemon|^lime|^pomegranate|^avocado|^figs,|^dates,|^apricots|^cherries|^coconut/i,
  // vegetables
  /^potatoes,|^tomatoes,|^onions,|^spinach|^broccoli|^carrots,|^cabbage|^cauliflower|^peppers,|^cucumber|^lettuce|^eggplant|^okra|^pumpkin|^beets,|^radish|^mushrooms|^celery|^asparagus|^squash|^zucchini|^vegetables|^mixed vegetables/i,
  // oils and fats
  /^oil,|^olive oil|^mustard oil|^coconut oil|^margarine|^lard/i,
  // snacks, sweets, fast food, restaurant
  /^snacks,|^candies,|^cakes,|^cookies,|^pies,|^pastries|^ice cream|^puddings|^gelatin|^sugar|^honey|^jams|^syrups|^chocolate|^fast foods|^restaurant|^pizza|^burger/i,
  // beverages
  /^beverages,|^coffee|^tea\b|^juice|^soft drink|^alcoholic beverage|^water,|^smoothie/i,
  // supplements and bars
  /whey|protein powder|protein supplement|protein bar|nutrition bar|mass gainer|meal replacement|ensure|boost plus|nutritional drink/i,
  // Indian and regional dishes
  /idli|dosa|biryani|upma|sambar|rasam|chutney|samosa|pakora|chapati|roti|paratha|naan|puri|poori|khichdi|pulao|curry|masala|tandoori|kofta|korma|bhaji|thali|vada|uttapam|payasam|halwa|laddu|gulab|barfi|jalebi|rasgulla|kheer|palak paneer/i,
];

// Exclude noisy entries: raw animal parts, baby food, alcohol-heavy recipes not useful for logging, and duplicates with huge names.
const EXCLUDE = /groundcherries|alaska native|navajo|shoshone|puerto rican|restaurant, latino|meatless|imitation|babyfood|baby food|infant formula|alcoholic beverage, liqueur|usda commodity|school lunch|fast foods,.*(taco bell|burger king|mcdonald|wendy|kentucky)|restaurant, chinese|restaurant, italian|restaurant, mexican|dried,.*spices|spices,|leavening|yeast|vinegar|gelatin desserts, dry|alc|beverage,\.|^beverages, carbonated, low calorie|crude|tallow|suet|seal|whale|bear|beaver|opossum|squirrel|raccoon/i;

const seenNames = new Set();
const chosen = [];
function add(food, source, force = false) {
  const raw = TITLE(food.description ?? food.name ?? '');
  if (/^eggplant/i.test(raw) && categoryFor(raw) === 'eggs') return;
  if (!raw || raw.length < 3) return;
  const name = raw.replace(/\s*,\s*$/, '').replace(/\bNFS\b/g, '').trim();
  const key = name.toLowerCase();
  if (seenNames.has(key)) return;
  if (!force && (EXCLUDE.test(name) || name.length > 110)) return;
  const nut = nutrients(food);
  if (!nut) return;
  const cat = categoryFor(name);
  // Skip supplement-like entries with implausibly high calories or missing protein.
  if (cat === 'supplements' && nut.proteinG < 3 && !/ensure|boost|nutritional drink/i.test(name)) return;
  seenNames.add(key);
  const diet = dietFor(name, cat);
  const id = key.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 64) + '_' + chosen.length;
  chosen.push({ id, name, category: cat, brand: food.brandName || food.brandOwner || undefined, ...diet, servings: servingsFor(name, cat, food), per100: nut, pricePer100g: priceFor(cat), source });
}

// 1. All SR Legacy foods that match a keyword bucket (the SR Legacy set is the curated, commonly eaten list).
for (const food of sr) {
  const name = TITLE(food.description ?? '');
  if (KEYWORD_BUCKETS.some((re) => re.test(name))) add(food, 'USDA FoodData Central SR Legacy');
}
let srCount = 0;
// 2. Survey Foods: add Indian/regional dishes, eggs, and a limited set of prepared foods that are not already present.
for (const food of sv) {
  const name = TITLE(food.description ?? '');
  if (/idli|dosa|biryani|upma|sambar|rasam|chutney|samosa|pakora|chapati|roti|paratha|naan|puri|poori|khichdi|pulao|curry|masala|tandoori|kofta|korma|bhaji|thali|vada|uttapam|payasam|halwa|laddu|gulab|barfi|jalebi|rasgulla|kheer|palak paneer|egg,|chicken,|rice,|dal\b|lentil|yogurt|paneer/i.test(name)) add(food, 'USDA FoodData Central Survey Foods');
}
let surveyCount = 0;

// 3. Curated Indian foods and examples that the USDA data sets do not list, with typical values from
// standard Indian food composition tables. Marked clearly as curated estimates.
const CURATED = [
  ['rajma_cooked', 'Rajma (kidney beans, cooked)', 'pulses-legumes', 170, 11, 30, 0.5, 6.4, 2.5, 0.1, 3, [['bowl', 150], ['g', 1]], true, true, false, ['indian', 'budget', 'hostel']],
  ['chole_cooked', 'Chole (chickpeas, cooked)', 'pulses-legumes', 164, 8.9, 27.4, 2.6, 7.6, 4.8, 0.3, 6, [['bowl', 150], ['g', 1]], true, true, false, ['indian', 'budget', 'hostel']],
  ['toor_dal_cooked', 'Toor dal (pigeon peas, cooked)', 'indian-dishes', 121, 7.0, 21.0, 2.0, 5.5, 1.0, 0.3, 240, [['bowl', 150], ['g', 1]], true, true, false, ['indian', 'budget', 'hostel']],
  ['moong_dal_cooked', 'Moong dal (green gram, cooked)', 'indian-dishes', 105, 7.0, 18.0, 0.7, 5.0, 1.0, 0.2, 200, [['bowl', 150], ['g', 1]], true, true, false, ['indian', 'budget', 'hostel']],
  ['poha_cooked', 'Poha (flattened rice, cooked)', 'indian-dishes', 130, 2.6, 25.0, 3.0, 1.5, 1.0, 0.5, 220, [['bowl', 150], ['g', 1]], true, true, false, ['indian', 'budget', 'hostel']],
  ['sattu_flour', 'Sattu (roasted gram flour)', 'pulses-legumes', 406, 20.6, 65.0, 5.0, 12.0, 2.0, 0.8, 60, [['tbsp', 15], ['g', 1]], true, true, false, ['indian', 'budget', 'hostel']],
  ['soya_chunks_dry', 'Soya chunks (dry)', 'pulses-legumes', 345, 52.0, 33.0, 0.5, 13.0, 5.0, 0.3, 20, [['serving', 50], ['g', 1]], true, true, false, ['indian', 'budget', 'hostel', 'protein']],
  ['soya_chunks_cooked', 'Soya chunks (cooked curry)', 'indian-dishes', 120, 15.0, 9.0, 3.5, 3.5, 1.5, 0.8, 250, [['bowl', 150], ['g', 1]], true, true, false, ['indian', 'budget', 'hostel', 'protein']],
  ['palak_paneer', 'Palak paneer', 'indian-dishes', 150, 8.8, 7.0, 10.5, 2.0, 3.0, 5.0, 320, [['bowl', 150], ['g', 1]], true, false, false, ['indian', 'restaurant']],
  ['paneer_tikka', 'Paneer tikka', 'indian-dishes', 240, 15.0, 6.0, 17.0, 1.0, 4.0, 7.0, 420, [['piece', 30], ['g', 1]], true, false, false, ['indian', 'protein']],
  ['chicken_curry', 'Chicken curry (home-style)', 'indian-dishes', 180, 14.0, 5.0, 12.0, 1.0, 2.0, 4.0, 350, [['bowl', 200], ['piece', 60], ['g', 1]], false, false, false, ['indian', 'protein']],
  ['chicken_tandoori', 'Chicken tandoori', 'indian-dishes', 165, 25.0, 2.0, 6.0, 0.5, 1.0, 1.8, 380, [['piece', 100], ['g', 1]], false, false, false, ['indian', 'protein']],
  ['egg_curry', 'Egg curry (2 eggs, gravy)', 'indian-dishes', 150, 8.5, 4.0, 11.0, 1.0, 2.0, 3.0, 300, [['bowl', 200], ['g', 1]], false, false, true, ['indian', 'protein']],
  ['egg_bhurji', 'Egg bhurji (scrambled, masala)', 'indian-dishes', 170, 11.0, 3.0, 12.0, 0.5, 2.0, 3.5, 280, [['serving', 120], ['g', 1]], false, false, true, ['indian', 'protein']],
  ['curd_dahi', 'Curd (dahi, whole milk)', 'dairy', 98, 3.7, 4.9, 7.0, 0, 4.9, 4.5, 45, [['bowl', 150], ['cup', 200], ['g', 1]], true, false, false, ['indian', 'budget']],
  ['curd_lowfat', 'Curd (dahi, low fat)', 'dairy', 60, 4.0, 5.0, 2.5, 0, 5.0, 1.6, 50, [['bowl', 150], ['cup', 200], ['g', 1]], true, false, false, ['indian', 'budget']],
  ['masala_chai', 'Masala chai (milk tea, with sugar)', 'beverages', 55, 1.6, 8.5, 1.6, 0, 8.0, 1.0, 20, [['cup', 180], ['ml', 1]], true, false, false, ['indian']],
  ['sweet_lassi', 'Sweet lassi (whole milk)', 'beverages', 95, 3.0, 14.0, 3.0, 0, 13.0, 1.9, 40, [['glass', 250], ['ml', 1]], true, false, false, ['indian', 'protein']],
  ['gulab_jamun', 'Gulab jamun', 'sweets-desserts', 330, 4.0, 48.0, 14.0, 0.5, 40.0, 9.0, 70, [['piece', 40], ['g', 1]], true, false, false, ['indian', 'sweet']],
  ['besan_laddu', 'Besan laddu', 'sweets-desserts', 445, 9.0, 52.0, 22.0, 3.0, 35.0, 9.0, 40, [['piece', 30], ['g', 1]], true, false, false, ['indian', 'sweet']],
  ['khichdi', 'Khichdi (dal and rice)', 'indian-dishes', 120, 4.5, 19.0, 2.5, 2.0, 0.5, 0.5, 220, [['bowl', 200], ['g', 1]], true, true, false, ['indian', 'budget', 'hostel']],
  ['upma_curated', 'Upma (semolina, cooked)', 'indian-dishes', 150, 3.5, 22.0, 5.0, 1.5, 1.0, 1.0, 250, [['bowl', 150], ['g', 1]], true, true, false, ['indian', 'budget', 'hostel']],
  ['whey_isolate_generic', 'Whey protein isolate (generic, 90% protein)', 'supplements', 370, 90.0, 2.0, 1.0, 0, 1.0, 0.6, 200, [['scoop', 30], ['g', 1]], true, false, false, ['supplement', 'protein']],
  ['whey_concentrate_generic', 'Whey protein concentrate (generic, 80% protein)', 'supplements', 400, 80.0, 8.0, 6.0, 0, 6.0, 4.0, 250, [['scoop', 30], ['g', 1]], true, false, false, ['supplement', 'protein']],
  ['soy_protein_isolate', 'Soy protein isolate (generic, 90% protein)', 'supplements', 380, 90.0, 3.0, 1.5, 0.5, 2.0, 0.5, 400, [['scoop', 30], ['g', 1]], true, true, false, ['supplement', 'protein', 'vegan']],
  ['pea_protein_generic', 'Pea protein powder (generic, 80% protein)', 'supplements', 390, 80.0, 5.0, 5.0, 2.0, 2.0, 1.5, 350, [['scoop', 30], ['g', 1]], true, true, false, ['supplement', 'protein', 'vegan']],
  ['casein_generic', 'Casein protein (micellar, generic)', 'supplements', 355, 80.0, 6.0, 2.0, 0, 4.0, 1.2, 200, [['scoop', 30], ['g', 1]], true, false, false, ['supplement', 'protein']],
  ['mass_gainer_generic', 'Mass gainer powder (generic)', 'supplements', 380, 15.0, 70.0, 4.0, 2.0, 30.0, 2.0, 150, [['scoop', 100], ['serving', 100], ['g', 1]], true, false, false, ['supplement', 'gain']],
  ['creatine_monohydrate', 'Creatine monohydrate', 'supplements', 0, 0, 0, 0, 0, 0, 0, 0, [['tsp', 5], ['g', 1]], true, true, false, ['supplement']],
];

for (const [id, name, category, kcal, proteinG, carbsG, fatG, fiberG, sugarG, satFatG, sodiumMg, servings, veg, vegan, egg, tags] of CURATED) {
  if (seenNames.has(name.toLowerCase())) continue;
  seenNames.add(name.toLowerCase());
  const price = priceFor(category);
  chosen.push({
    id, name, category, veg, vegan, egg,
    servings: servings.map(([unit, grams]) => ({ unit, grams })),
    per100: { kcal: Math.round(kcal), proteinG, carbsG, fatG, fiberG, sugarG, satFatG, sodiumMg },
    pricePer100g: id === 'creatine_monohydrate' ? 1200 : price,
    tags, source: 'STRIVE curated estimate (typical Indian food composition values)',
  });
}

// Extra useful tags for search and meal planning.
for (const f of chosen) {
  const n = f.name.toLowerCase();
  const tags = new Set(f.tags ?? []);
  if (f.per100.proteinG >= 10) tags.add('protein');
  if (f.per100.carbsG >= 20) tags.add('carb');
  if (f.per100.fatG >= 10) tags.add('fat');
  if (f.veg) tags.add('veg');
  if (f.vegan) tags.add('vegan');
  if (f.egg) tags.add('egg');
  if (f.category === 'supplements') tags.add('supplement');
  if (/indian|dosa|idli|biryani|paneer|dal|rice|roti|chapati|upma|sambar/i.test(n)) tags.add('indian');
  f.tags = [...tags];
  if (f.id === 'creatine_monohydrate') f.per100.kcal = 0;
}


// Cap very large categories, preferring common, plainly named foods and preparation variants.
const CAPS = { 'meat-poultry': 260, dairy: 220, 'fish-seafood': 110, 'pulses-legumes': 150, 'nuts-seeds': 110, 'grains-rice': 210, 'breads-cereals': 130, vegetables: 200, fruits: 170, 'oils-fats': 45, snacks: 60, 'sweets-desserts': 90, 'fast-food': 50, 'restaurant': 20, beverages: 70, packaged: 60, eggs: 45, 'indian-dishes': 60, supplements: 40 };
const PREF = /(whole|raw|cooked|boiled|roasted|grilled|fried|baked|steamed|plain|fresh|white|brown|low.?fat|skim|whole.?wheat|breast|thigh|curry|masala)/i;
const MUST = /^Egg, whole, (raw, fresh|cooked, (poached|scrambled|omelet|fried|hard-boiled|soft-boiled))|^Egg, white, raw, fresh|^Egg, yolk, raw, fresh|^Milk, (whole|lowfat|reduced fat|skim|nonfat).*fluid|^Milk, whole, 3\.25%|^Milk, whole$|^Chicken, broilers? or fryers, breast,.*(roasted|grilled|stewed|cooked|raw)|^Chicken, broiler, breast|^Chicken, breast|^Rice, white, long-grain, regular, (cooked|raw|enriched)|^Bread, whole-wheat|^Bread, white, commercially|^Yogurt, plain|^Cheese, cheddar|^Cheese, mozzarella|^Banana, raw|^Apple, raw|^Oats$|^Lentils, mature seeds, cooked, boiled, without salt|^Beans, kidney, (all types|red), mature seeds, cooked, boiled, without salt|^Potatoes, (baked|boiled)|^Broccoli, (raw|cooked)|^Spinach, raw|^Tomato, red, ripe, raw|^Onion, raw|^Carrots, raw|^Almonds$|^Peanuts, all types, (dry-roasted|roasted)|^Oil, (olive|sunflower|soybean|coconut|mustard)|^Protein powder|^Beverages, Whey protein|^Beverages, ABBOTT, EAS whey|^Pasta, cooked, enriched|^Tofu, (firm|soft)|^Quinoa, cooked|^Fish, salmon|^Fish, tuna|^Bread, chapati|^Palak Paneer|^Samosa|^Pakora|^Dosa|^Idli|^Chutney|^Fish, cod|^Peanut butter/i;

const capped = [];
const byCat = new Map();
for (const f of chosen) {
  const arr = byCat.get(f.category) ?? [];
  arr.push(f); byCat.set(f.category, arr);
}
for (const [cat, arr] of byCat) {
  const mustHave = arr.filter((f) => MUST.test(f.name));
  const rest = arr.filter((f) => !MUST.test(f.name));
  if (cat === 'indian-dishes' || cat === 'supplements') { capped.push(...arr); continue; }
  const cap = CAPS[cat] ?? 80;
  rest.sort((a, b) => (Number(PREF.test(b.name)) - Number(PREF.test(a.name))) || a.name.length - b.name.length);
  capped.push(...mustHave, ...rest.slice(0, Math.max(0, cap - mustHave.length)));
}
chosen.length = 0; chosen.push(...capped);

for (const f of chosen) { if (f.source.includes('SR Legacy')) srCount++; else if (f.source.includes('Survey')) surveyCount++; }
const curatedCount = chosen.length - srCount - surveyCount;
const out = {
  meta: {
    generatedAt: '2026-12-28',
    sources: [
      { name: 'USDA FoodData Central SR Legacy', url: 'https://fdc.nal.usda.gov/', licence: 'Public domain (US Government work)', count: srCount },
      { name: 'USDA FoodData Central Survey Foods (FNDDS)', url: 'https://fdc.nal.usda.gov/', licence: 'Public domain (US Government work)', count: surveyCount },
      { name: 'STRIVE curated Indian and supplement estimates', url: '', licence: 'Project data; typical values from standard food composition tables. Estimates, not lab-measured.', count: chosen.length - srCount - surveyCount },
    ],
    note: 'Nutrients are per 100 g or 100 ml of the edible portion. Values are rounded. Prices are planning estimates in INR per 100 g and are not live shop prices.',
  },
  foods: chosen,
};
const target = path.resolve('src/data/foodsSeed.json');
fs.writeFileSync(target, JSON.stringify(out));
const serverTarget = path.resolve('src/server/foods.mjs');
fs.writeFileSync(serverTarget, `// AUTO-GENERATED by scripts/build-food-db.mjs from src/data/foodsSeed.json. Do not edit by hand.\nexport const FOOD_META = ${JSON.stringify(out.meta)};\nexport const FOOD_DB = ${JSON.stringify(chosen)};\n`);
console.log(`Wrote ${chosen.length} foods (${srCount} SR Legacy, ${surveyCount} Survey, ${chosen.length - srCount - surveyCount} curated) to ${target} (${(fs.statSync(target).size / 1024).toFixed(0)} KB)`);
const cats = {};
for (const f of chosen) cats[f.category] = (cats[f.category] ?? 0) + 1;
console.log(cats);
