# STRIVE API reference

Base path: `/api`. The API runs as a Cloudflare Worker (`worker.mjs` + `src/server/*.mjs`) with a D1 database bound as `env.DB`.
The same handler runs locally on Bun (`scripts/dev-api.mjs`) over SQLite.

All state-changing requests from a browser must be same-origin. Sessions use the `strive_session` cookie
(`HttpOnly`, `SameSite=Lax`, `Secure` over HTTPS, 30 days). Errors return JSON `{ "error": "...", "code"?: "..." }`.
Private responses send `cache-control: no-store`.

## Authentication and account

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/health` | public | `{ ok, db, exercises, time }` |
| POST | `/api/auth/register` | public | `{ email, password (8+), name, username, invite? }` → sets session; returns one-time `recoveryCode` |
| POST | `/api/auth/login` | public | `{ email, password }` |
| POST | `/api/auth/guest` | public | Creates a guest account and session |
| POST | `/api/auth/recover` | public | `{ email, recoveryCode, newPassword }` → new recovery code, old sessions revoked |
| POST | `/api/auth/logout` | public | Clears session cookie |
| GET | `/api/auth/me` | user | `{ user, entitlement, pricing, access }` |
| PUT | `/api/profile` | user | Profile fields; values are validated and clamped |
| PUT | `/api/settings` | user | `{ theme, privacy: { shareActivity, profileVisible } }` |
| GET | `/api/me/export` | user | JSON export of the user's own data (no password fields, no photo bytes) |
| DELETE | `/api/me` | user | Body `{ confirm: "DELETE" }`; removes account and personal data |
| POST | `/api/import/legacy` | user | Imports old local STRIVE state, idempotent |

Rate limits: register, guest and login 20–25 per 10 minutes per IP; recovery 10 per 10 minutes; feedback and contact per hour; usage 300 per 10 minutes per user; promo redeem 10 per 10 minutes per user.

## App data

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/bootstrap` | user | Full app state: profile, settings, program, plans, sessions, weights, measurements, photos metadata, nutrition, recovery, friends, activity, challenges, notifications, entitlement, pricing, access, invite |
| PUT | `/api/plan` | user | Saves a workout routine (id, split, days); upsert by id-owned plan |
| GET | `/api/sessions` | user | Workout history with exercises and sets |
| PUT | `/api/sessions/:id` | user | Idempotent offline-first workout save; recomputes PRs; returns `{ session, newPRs }` |
| DELETE | `/api/sessions/:id` | user | Deletes own session and recomputes PRs |
| POST | `/api/weights` | user | `{ date, weightKg, note? }` upsert by date |
| POST | `/api/measurements` | user | `{ date, chest?, waist?, hips?, arm?, thigh?, calf?, shoulders?, notes? }` |
| POST | `/api/photos` | user | `{ date, dataUrl, label? }` JPEG/PNG/WebP under about 400 KB, private |
| GET | `/api/photos/:id/data` | owner of photo | Returns data URL; other users get 403 |
| DELETE | `/api/photos/:id` | owner of photo | |
| POST | `/api/nutrition` | user | `{ date, meal, items[] }`; `meal` is one of breakfast, lunch, snack, preworkout, postworkout, dinner, other |
| PUT | `/api/nutrition/:id` | user | Edit an entry: date, meal, name, quantity, serving, calories, optional macros (or `macrosKnown: false`), note |
| DELETE | `/api/nutrition/:id` | user | Delete own entry |
| GET | `/api/nutrition/targets` | user | Personal target overrides |
| PUT | `/api/nutrition/targets` | user | `{ calories?, proteinG?, carbsG?, fatG?, fiberG?, waterMl? }`; null clears an override |
| POST | `/api/nutrition/favorites` | user | `{ key, name }` add a food favourite |
| DELETE | `/api/nutrition/favorites/:key` | user | Remove a food favourite |
| GET | `/api/food-db/search?q=&category=&diet=&limit=&offset=` | public | Paginated food search with typo tolerance; returns `{ foods, total, query, attribution }` |
| GET | `/api/food-db/:id` | public | One food with servings, per-100 g nutrients and source |
| POST | `/api/custom-foods` | user | `{ name, brand?, servingLabel, servingGrams, kcal, proteinG, carbsG, fatG, fiberG?, ... }` |
| PUT/DELETE | `/api/custom-foods/:id` | owner | Update or delete a custom food |
| POST | `/api/recipes` | user | `{ name, servings, ingredients[] }` |
| PUT/DELETE | `/api/recipes/:id` | owner | Update or delete a recipe |
| POST | `/api/saved-meals` | user | `{ name, meal, items[] }` |
| DELETE | `/api/saved-meals/:id` | owner | Delete a saved meal |
| POST | `/api/recovery` | user | `{ date, sleepHours, sleepQuality, soreness, fatigue, notes? }` |
| POST | `/api/nutrition/meal-plan` | feature `meal_planner` | Budget meal plan from the user's profile and food database: `days`, `schedule` (7-day menu), `items`, `groceryList`, `swaps`, `shortfall`, `coverage`, `targets`, `estimates`, `mealIdeas`; logs feature use |
| GET | `/api/foods` | public | Legacy 24-food budget reference table |
| GET | `/api/muscles` | public | Muscle reference table |
| GET | `/api/exercises?muscle=` | public | Exercise catalogue (149 records) |

## Gym Bro, challenges, notifications

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/users/search?q=` | user | Only profiles that allow search |
| POST | `/api/friends/:action` | user | `action` = request, accept, decline, remove, block, unblock, report |
| GET | `/api/friends/:id/summary` | user | Shared summary only (no private data); requires accepted friendship and sharing on |
| GET | `/api/leaderboard?period=week\|month` | user | Scored from real records; hidden users excluded |
| GET | `/api/invite` | user | Personal invite code |
| POST | `/api/challenges` | user | Create challenge; custom type/dates/targets need feature `custom_challenges` (client-side) |
| GET | `/api/challenges/:id` | user | Private challenges require membership/invite |
| POST | `/api/challenges/:id/join` | user | |
| POST | `/api/notifications/read` | user | `{ id? }`; marks one or all read |

## Access modes, entitlements, pricing

The owner controls the launch mode in the database (`app_config`). **Open Access Mode is the default.**
Paid restrictions only apply when mode is `freemium` **and** `monetization_enabled = 1`.

| Mode | Effect |
|---|---|
| `open` | Every user is entitled to `plan: "pro"`, `source: "open_access"`; all features true; no ads |
| `freemium` | Effective plan comes from the verified `entitlements` row. Each feature is allowed if plan is pro or its tier is `free` |
| `testing` | Normal users keep open launch access. The owner can store a per-user simulated `free`/`pro` plan in `testing_simulation` |

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/access` | public | `{ access, pricing }` for the public website and app |
| GET | `/api/entitlement/check` | user | `{ plan, pro, mode, features, simulated }` |
| GET | `/api/subscription` | user | `{ entitlement, pricing }` |
| POST | `/api/subscription/restore` | user | Server-side check of the verified entitlement; never invents a subscription |
| POST | `/api/subscription/checkout` | user | In `open`/`testing`: 409 `no_payment_needed`. In `freemium`: 503 `payment_unavailable` until a real provider is connected. Never activates Pro |
| POST | `/api/promo/redeem` | user | `{ code }` → server-verified Pro until code days expire |
| POST | `/api/feedback` | user | `{ category, message, contact? }` |
| POST | `/api/contact` | public | `{ name, email, message }` from the support page |
| POST | `/api/usage` | user | `{ feature, costInr? }`; records feature use and, for `ai_assistant`, estimated AI cost |

Entitlement object:

```json
{
  "plan": "pro",
  "active": true,
  "source": "open_access",
  "mode": "open",
  "simulated": false,
  "features": { "muscle_intel": true, "meal_planner": true },
  "adsEnabled": false,
  "trialDays": 0,
  "currentPeriodEnd": null
}
```

### Feature keys

`muscle_intel`, `advanced_heatmap`, `adaptive_coach`, `strength_analytics`, `meal_planner`,
`recovery_trends`, `progress_photos`, `advanced_reports`, `custom_challenges`.

The client reads `entitlement.features` (`hasFeature`) for screen gating. Server-side Pro routes check
the same server-computed feature map, so changing local storage or client state cannot unlock a Pro API.

## Owner-only admin API

Every `/api/admin/*` route requires an authenticated owner account: `users.role = 'owner'` or the account
email listed in the Worker secret `OWNER_EMAILS` (or `OWNER_EMAIL` locally). Other accounts get
`403 { code: "owner_only" }`.

| Method | Path | Body / notes |
|---|---|---|
| GET | `/api/admin/overview` | Config, stats (accounts, active users, workouts, returning rate, verified Pro rows), 30-day feature usage, AI requests/cost, feedback, promo codes, recent accounts |
| PUT | `/api/admin/config` | `{ accessMode?, monetizationEnabled?, adsEnabled?, trialDays?, priceMonthlyInr?, priceYearlyInr?, announcement?, featureTiers? }`. Switching to `freemium` requires `monetizationEnabled: true`; users are notified when the effective mode changes |
| POST | `/api/admin/simulate` | Only in `testing` mode. `{ plan: "free" \| "pro" \| "off", userId? }` |
| GET | `/api/admin/feedback` | Feedback list |
| PUT | `/api/admin/feedback/:id` | `{ status: "new" \| "reviewed" \| "closed" }` |
| POST | `/api/admin/promo` | `{ code?, days, maxUses }` → promotional code |
| PUT | `/api/admin/promo/:id` | `{ active: boolean }` |
| POST | `/api/admin/promo/grant` | `{ identifier (email or username), days }` → direct promotional Pro grant |

## Database migrations

`src/server/schema.mjs` holds idempotent migrations that run on the first API request per Worker isolate:
version 1 = core schema (users, sessions, profiles, settings, exercises, routines, workouts, sets, PRs, body logs,
nutrition, recovery, foods, friendships, challenges, notifications, entitlements, subscription events, config),
version 2 = owner role, usage events, AI cost events, feedback and promo codes.
`schema_migrations` records applied versions.

## Not connected (explicit blockers)

- Real payments / store billing (Razorpay/Cashfree/Google Play/App Store/RevenueCat) — no credentials in this workspace.
- Email delivery for password reset (recovery codes work today).
- Push notifications (FCM/APNs) — in-app notifications work today.
- Supabase Auth/Storage and FastAPI/PostgreSQL — the shipped backend is Cloudflare Worker + D1 (see docs/COMPLETION-AUDIT.md).
