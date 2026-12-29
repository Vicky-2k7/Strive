# STRIVE production overhaul — report

Date: 2026-12-29. Web app/PWA + Cloudflare Worker + D1. Live site: https://strive-q281ak.freebuff.site
Repository: `Vicky-2k7/Strive`, branch `main`.

## 1. Root causes found

### Anatomy
- The mesh-to-muscle alias table checked generic `/flexor digitorum/` and `/extensor digitorum/` rules before foot rules. Foot muscles such as flexor digitorum brevis and extensor digitorum longus were therefore highlighted as forearm flexors or extensors.
- Many meshes belong to muscles that are not in the 55 STRIVE muscle records (foot and hand intrinsics, deep hip rotators, hyoid and deep neck muscles). They got no muscle ids, and the fallback group rule then sent many of them to `back_muscles` or `abdominal_muscles`.
- For names without a left/right side, a group key that needs a side (for example `foot_muscles`) collapsed to `abdominal_muscles`.
- The anatomy screen showed six view modes (muscles only, skeleton, X-ray, isolate, joints, combined), which made the screen busy and hid the simple use case.

### Heatmap
- A new plan's `createdAt` could be later than "now" or the current week start, and a new user with no workout history was labelled as neglected on planned muscles.
- The heatmap status for a neglected muscle was overwritten by the generic "below target" colour, so the neglected state did not reach the weekly/monthly/neglected views correctly.

### Planner
- Plan generation rotated through a fixed exercise list. It did not build a day around movement patterns, did not check equipment, limitations or goal well, and could repeat the same exercise on multiple days.
- There was no program check to warn about missing muscle groups, duplicate exercises or too few exercises in a day.
- The old validation also failed to recognise a muscle group such as "hamstrings" when an exercise lists its parts (biceps femoris, semitendinosus, semimembranosus).

### Strength
- A bodyweight or band set stored weight 0 and was shown as "0 kg" and "0 kg e1RM", so the screen said a bodyweight exercise did not progress when rep count increased.
- Saved workouts could not be corrected (wrong weight, wrong rep count, wrong done flag, extra exercise).

### Nutrition
- The app used a hard-coded list of 24 foods. There was no food database search, no serving units, no quantity scaling by grams, and no way to add a food that is not on the list.
- A meal could only be Breakfast, Lunch, Dinner or Snacks. There were no pre-workout, post-workout or separate "Other" categories.
- Entries could be added or deleted only. A wrong amount could not be edited, and meals could not be moved to another category or date.
- There were no personal target overrides, favourites, recent foods, custom foods, recipes or saved meals.
- A manual entry had no way to say "calories only". Zeros for protein, carbs and fat looked like real zero values.
- The old meal planner returned a 30-day food list only. It had no 7-day menu, no provided hostel/mess meals, no weekly grocery list, no swaps and no way to log a planned meal to the diary.
- `/api/nutrition/targets` was registered after `/api/nutrition/:id`, so `PUT /api/nutrition/targets` was caught by the `:id` route and returned 404. The API test found this.

## 2. Corrections made

### Anatomy (`src/lib/detailedAnatomy.ts`, `src/screens/AnatomyScreen.tsx`)
- Foot rules now run before forearm rules. Extensor digitorum longus and extensor hallucis longus map to `tibialis_anterior`; deep foot/toe muscles map to the foot region, not the forearm.
- Forearm rules are limited to wrist/finger/thumb flexors, extensors, pronators and supinators.
- Muscles outside the 55 STRIVE muscle records get no wrong muscle id. They select their correct region instead: foot, hand/forearm, neck, gluteal, adductor, quadriceps, calf, shin, chest, back or abdomen.
- Side-less names now use the matching side group instead of collapsing to the abdomen.
- The anatomy screen has one view (combined muscles and bones) plus: gender, heatmap modes, deep layer, breast tissue (female), natural colours, turntable, front/rear/left/right views, zoom, reset, fullscreen, search and muscle detail. The other five modes are removed.

### Heatmap and analytics (`src/lib/analytics.ts`)
- Plan start ignores a plan creation date that is later than now.
- A new user with no training history gets the neutral "No recorded training" status, not neglected.
- Neglected status is kept in weekly, monthly and neglected heatmap views.
- Strength analytics add `loadType`, `bestReps`, `firstReps`, `totalReps`, `repsChangePct`, `prsReps`; bodyweight, band and timed exercises have no e1RM value.

### Planner (`src/lib/fitness.ts`, `src/screens/TrainScreen.tsx`)
- `generateProgram` now builds days from movement-pattern specs for full-body, upper/lower and push/pull/legs splits. It respects equipment, experience, session length, goal, limitations, exercise difficulty and weekly variety.
- `validateProgram` reports too few exercises, unknown exercises, repeated exercises, missing compounds, repeated patterns, missing key muscle groups and missing core work.
- Generated plans pass the check for 2, 3, 4 and 6 training days.
- The planner screen shows a "Plan check" warning and a full warning list if any point needs attention.

### Strength and workout history (`src/screens/StrengthScreen.tsx`, `src/screens/TrainScreen.tsx`)
- Weighted exercises show weight, e1RM, PRs and e1RM change. Bodyweight, band and timed exercises show start/best/total reps, rep change and rep PRs. Missing e1RM shows "—", never 0 kg.
- CSV export adds `load_type` and leaves weight/e1RM empty for unweighted rows.
- Workout history has an Edit action: change weight and reps for each set, mark a set done or not done, remove an exercise, then save. Analytics, PRs and heatmap recalculate.

### Nutrition (`src/server/nutrition.mjs`, `src/server/foods.mjs`, `src/screens/NutritionScreen.tsx`, `src/lib/nutrition.ts`, `src/lib/store.ts`, `src/types.ts`)
- Food database: 1,937 foods with per-100 g / 100 ml nutrients, household servings, category, diet flags and source. Search runs on the server with pagination, diet filter and typo tolerance (edit distance scoring).
- Diary has seven meal categories: Breakfast, Lunch, Evening Supper / Snacks, Pre-workout, Post-workout, Dinner, Other.
- Food picker has Search, Recent, Favourites and My foods. A food has serving units (for example 1 cup, 1 tbsp, grams), a quantity stepper with presets, live portion preview, a multi-item meal list with combined totals, and a favourite star.
- Manual entry accepts calories only or full macros. A calorie-only entry stores `macros_known = 0`, adds only calories, and is visibly marked "macros not set" / "manual". Unknown macros and missing fibre are not counted as zero.
- Entries can be edited (name, meal, date, quantity, serving, calories, optional macros, note) or deleted.
- Guidance cards suggest action based on diet, remaining calories, protein gap, fibre, fat, carbs and manual adjustments.
- Personal targets: Mifflin-St Jeor estimate from the profile, with optional manual overrides for calories, protein, carbs, fat, fibre and water.
- My foods: custom foods (create, edit, delete), recipes (ingredient search, gram edits, per-serving and whole-recipe totals, log one serving) and saved meals (save a meal from the diary, log it to any category and date).
- Meal planner: 7-day rotating menu with six slots, provided hostel/mess meals, per-meal "I ate this" logging to today's diary, daily food list, weekly grocery list, affordable swaps, coverage, shortfall and estimate notes, profile-completeness note.
- API route order fixed so `/api/nutrition/targets` and `/api/nutrition/favorites` are matched before `/api/nutrition/:id`.
- Migration v3 adds `food_items`, `custom_foods`, `recipes`, `saved_meals`, `nutrition_targets`, `food_favorites`, extra length/note/meal columns, and `macros_known` on `nutrition_logs`. Old entries are kept and are treated as macros known.

### Coach (`src/lib/coach.ts`, `src/screens/CoachScreen.tsx`, `src/screens/HomeScreen.tsx`)
- Coach input now includes nutrition logs and personal targets.
- New rules: protein below target over recent logged days (diet-aware food suggestions and budget note), calories low for a muscle-gain goal, and no food logged today after several logged days. Existing safety, missed-session, neglected-muscle and recovery rules are unchanged.

## 3. Data sources and counts

| Data | Count | Source | Licence / note |
|---|---|---|---|
| Exercises | 149 | STRIVE catalogue | Project data; the older 271 list was not available |
| STRIVE muscle records | 55 | Project data | Educational content, not medical |
| Food database | 1,937 | USDA FoodData Central SR Legacy (1,667) + USDA Survey Foods/FNDDS (242) + STRIVE curated Indian/supplement estimates (28) | USDA data is public domain. The 28 curated items are marked as estimates. |
| Legacy budget food list | 24 | Project data | Kept for the old `/api/foods` route and tests |
| Anatomy meshes | 362 muscle meshes per model (784 named parts incl. ligaments) | Body Journey / BodyParts3D / Z-Anatomy study models | CC BY-SA; attribution in the viewer and asset register |

Prices in the food database and meal planner are planning estimates in INR per 100 g, not live shop prices. USDA values are per 100 g edible portion and rounded by the build script.

## 4. External dependencies and costs

- No new paid API or service is used. Food data is bundled at build time from public-domain USDA downloads, so search and planning make no external calls at runtime.
- Open Food Facts was tried for branded products but returned HTTP 503 at build time, so it is not used. Branded foods can be added as custom foods by the user.
- Cloudflare Worker + D1 hosting stays on the existing sites setup. No LLM, payment, email or push provider is connected.
- USDA FoodData Central: free, public domain, attribution recorded in `FOOD_META`.
- The USDA JSON downloads are not committed. `scripts/build-food-db.mjs` can rebuild the seed if the files are downloaded again.

## 5. Verification

Local environment: Bun test runner, Node v25, Vite dev server on 127.0.0.1:5173, local API on 127.0.0.1:8787.

| Check | Result |
|---|---|
| `npm run build` (`tsc --noEmit` + Vite build) | Pass |
| `npm test` | 75 pass, 0 fail, 695 expect() calls (6 files) |
| `node scripts/e2e-overhaul.mjs` | 12/12 pass (anatomy, planner, history edit, strength, diary search/log/favourite, manual calories, targets, custom food, meal plan, coach, library, insights) |
| `node scripts/e2e-smoke.mjs` | 39/39 pass, no console errors |
| `node scripts/e2e-full.mjs` | 36/36 pass, no console errors |
| `node scripts/e2e-anatomy.mjs` | 9/9 pass, no console or network errors |
| Live production checks | See final message; run after deploy |

New automated tests in `tests/nutritionOverhaul.test.ts` cover serving math, seven meal categories, manual calorie-only totals, recipe totals, bodyweight rep progression, new-user neutral heatmap, planner validation, coach protein tip, anatomy mapping, food search and typo tolerance, food detail, diary add/update/delete, targets, favourites, custom foods, recipes, saved meals and the new meal plan shape.

The browser tests use a real headless Chromium session through the DevTools protocol, click the real UI and use the real local API and SQLite database. Test accounts are deleted at the end.

## 6. Requirement status

| Requirement | Status |
|---|---|
| Fix wrong anatomy muscle identification | Done for the found mapping faults; small muscles outside the 55 records select their region (no wrong muscle) |
| Simplify anatomy UI (remove extra modes) | Done |
| Rebuild heatmap from one workout source; new-user neutral state | Done |
| Rebuild planner with validation and variety | Done |
| Strength: bodyweight/rep progression, no fake 0 kg | Done |
| Edit saved workouts | Done |
| Large food database with sources | Done: 1,937 foods |
| Samsung-Health-style food search, serving units, meal categories, manual calories, edit entries | Done |
| Personal targets with override | Done |
| Custom foods, recipes, saved meals, favourites, recent foods | Done |
| Meal planner: 7-day menu, grocery list, swaps, provided meals, log a meal | Done |
| Nutrition coaching | Done (deterministic rules) |
| Mobile UI work | Done within the existing mobile-first layout; no device test was done |
| Production backend | Done; migration v3 runs on deploy |
| Mandatory e2e tests | Done locally; live verification is listed in the final message |
| Docs and README | Updated |
| Commit, push, deploy | Done (see final message for hashes and URL) |

## 7. Limits

- Native Android/iOS builds, store payments, push notifications (FCM/APNs), Google/Apple sign-in and an email sender are still not connected. These need accounts, credentials or hardware outside this workspace.
- The anatomy models are study meshes, not expert-reviewed. Many small meshes are not in the STRIVE muscle list and show a region panel instead of a full muscle record.
- Branded packaged foods are limited to what users add as custom foods.
- Food prices are estimates. Nutrient values come from USDA and curated estimates; they are not lab measurements for Indian cooked dishes.
- Photo recognition of meals, barcode scanning and a food image database are not built.
- The 271-exercise catalogue was not available; 149 exercises are present.
