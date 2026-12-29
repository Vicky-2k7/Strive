# STRIVE — No More Excuses.

Premium fitness, muscular anatomy and workout intelligence platform. Mobile-first web app / PWA built with React, TypeScript, Vite, Tailwind CSS and Three.js, with a Cloudflare Worker JSON API and a D1 (SQLite) database.

**Launch mode: Open Access.** Every Free and STRIVE Pro feature is free for everyone right now. There are no ads, no payment details, no trial expiry and no mandatory upgrade screens. The owner can change access mode, feature tiers and pricing from the owner dashboard without a rebuild.

- Public site: https://strive-q281ak.freebuff.site
- Public pages: `#/welcome` (overview), `#/download`, `#/privacy`, `#/terms`, `#/support`
- GitHub: https://github.com/Vicky-2k7/Strive
- API reference: `docs/API.md`
- Deployment: `docs/DEPLOYMENT.md`
- Full brief audit and blockers: `docs/COMPLETION-AUDIT.md`
- Anatomy/exercise audit: `docs/requirements-audit.md`

## Quick start

```bash
npm install
npm run dev                                  # API 127.0.0.1:8787 + web 127.0.0.1:5173
OWNER_EMAIL=you@example.com npm run dev      # also enables Owner Admin for that email
```

Checks (Bun runs TypeScript tests directly; set `FREEBUFF_BUN` if Bun is not on PATH):

```bash
npm run build
npm run validate
npm test
node scripts/e2e-smoke.mjs http://127.0.0.1:5173        # 39 browser checks (needs dev servers)
OWNER_EMAIL=owner@strive.test npm run dev               # then: node scripts/e2e-admin.mjs
node scripts/e2e-anatomy.mjs http://127.0.0.1:5173      # 9 checks: anatomy toggle, re-click deselect, camera restore
node scripts/e2e-gymbro.mjs http://127.0.0.1:5173       # 23 checks: two accounts; deletes both test accounts
node scripts/e2e-full.mjs http://127.0.0.1:5173         # 36 checks: full app walk from login; deletes the test account
node scripts/e2e-overhaul.mjs http://127.0.0.1:5173 http://127.0.0.1:8787   # 12 checks: overhaul features; deletes the test account
# Every e2e script also accepts a live URL, for example:
# E2E_OWNER_EMAIL=you@example.com E2E_OWNER_PASSWORD='...' node scripts/e2e-admin.mjs https://strive-q281ak.freebuff.site
```

## What is implemented

### Access modes, entitlements and owner dashboard (launch requirement)

- Central server-controlled entitlements with three modes in `app_config`:
  - **Open Access** (default): every user gets `plan: "pro"` from `source: "open_access"`; all features true; no ads.
  - **Freemium**: only after the owner enables monetization. Plan comes from the verified `entitlements` row; each feature is free or Pro according to the owner's allocation.
  - **Testing**: normal users keep free launch access; the owner can simulate a Free or Pro login to verify restrictions.
- Owner dashboard at `#/admin` (menu item "Owner Admin" for owner accounts only):
  - switch mode, enable/disable monetization, enable/disable ads, set trial days and announcement
  - configure monthly/yearly INR prices and Free/Pro feature allocation
  - promotional codes and direct promotional grants
  - feature usage (30 days), AI operating cost, feedback and support messages, retention/engagement stats, recent accounts
- Owner access is server-enforced on every `/api/admin/*` route (`403 owner_only`). Configuration: `OWNER_EMAILS` secret (comma-separated emails), or `OWNER_EMAIL` in local dev. Accounts with the owner email get `users.role = 'owner'` on register/login.
- Switching effective mode notifies all users in-app first. Users can turn individual notification categories off in Profile.
- Payments stay honest: in Open Access/Testing `POST /api/subscription/checkout` returns `409 no_payment_needed`; in Freemium it returns `503 payment_unavailable` until a real provider and verified webhook are connected. No fake activation. Client-side tampering cannot unlock Pro API routes.
- Promo codes, direct grants, feedback form (Profile) and public support contact form all persist in the database.

### Product features

| Area | Status | Notes |
|---|---|---|
| Auth | Working | Email register/login, guest, recovery-code reset, logout, account deletion. HttpOnly SameSite cookie sessions, PBKDF2 password hashes, rate limits. Google/Apple sign-in not built (needs OAuth credentials). |
| Onboarding | Working | All requested fields, Skip → defaults (muscle gain, 6 days/week, beginner, no limitations). Editable in Profile. |
| Navigation | Working | Bottom bar: Home, Anatomy, Workout, Progress, Profile. Menu/sidebar adds Exercise Library, Adaptive Coach, Gym Buddies, Challenges, Nutrition, Recovery, Reports, Strength, Physique, Muscle Intelligence, Notifications, Subscription, Academy, Settings, Owner Admin (owner). |
| Home dashboard | Working | Today's workout, streak, weekly consistency, volume, PRs, scheduled and under-trained muscles, completion %, buddy activity, quick-start, upcoming sessions, recommendations — all from real data. |
| 3D Anatomy | Working | Male/female study models (362 separate muscles, 272 bones each), 360° orbit, zoom/touch, search, deep layer, natural colours, turntable, presets/reset, fullscreen, heatmap. One simple view mode: the extra modes (muscles only, skeleton, X-ray, isolate, joints) are removed from the screen. Foot and hand meshes no longer map to forearm or back muscles; small muscles outside the 55 STRIVE muscle records select their region (for example foot, neck or forearm region) instead of a wrong muscle. Not medically reviewed. |
| Exercise library | Working | 149 exercises with muscles, equipment, difficulty, steps, breathing, mistakes, safety, alternatives, rep ranges; region/muscle/equipment/difficulty/goal filters. Historical 271 list was not available. |
| Workout planning/logging | Working | Pattern-based plan generator (equipment, experience, goal, limitations aware) with a plan check (`validateProgram`); generated plans pass the check for 2, 3, 4 and 6 days. Custom routines, live session check-off, sets/reps/weight/RPE, rest timer, warm-up sets, notes, replace/reorder, save/resume, finish. Saved workouts can be edited in Workout history (weights, reps, done sets, remove exercise). Offline-first queue with idempotent sync. |
| Progress | Working | Body weight, measurements, estimated 1RM (Epley), volume, frequency, PRs, consistency, weekly/monthly comparisons, charts. Real data only. |
| Muscle balance | Working | 3D training heatmap (weekly/monthly/frequency/volume/neglected/strength/recovery), direct/indirect sets, recovery estimates labelled as estimates. |
| Gym Buddies | Working | Username search, invite links with copy, WhatsApp share and offline QR code, requests, leaderboards, challenges, reactions, privacy, block/report. Free limits (1 Gym Bro, 3 routines) enforced server-side in Freemium mode; Pro unlocks unlimited Gym Bros and up to 7 routines. |
| Adaptive Coach | Working | Deterministic explainable rules over the user's plan, sessions, recovery, weight and nutrition (low protein and low calorie tips follow the user's diet and budget). Safety items always free. No paid LLM provider connected. |
| Nutrition | Working | Diary with seven meal categories (Breakfast, Lunch, Evening Supper / Snacks, Pre-workout, Post-workout, Dinner, Other), food search over 1,937 foods (USDA FoodData Central SR Legacy + Survey Foods + 28 marked curated Indian/supplement estimates), household serving units with gram scaling, multi-item meal list, recent foods, favourites, manual calorie or full-macro entries (unknown macros are never invented), edit/delete entries, personal targets with manual override, insights (7-day average), custom foods, recipes with ingredient search and gram edits, saved meals, and a meal planner with a 7-day rotating menu, provided hostel/mess meals, weekly grocery list, swaps, “I ate this” logging and shortfall notes. |
| Recovery | Working | Sleep/soreness/fatigue check-ins, estimated recovery score and trends. |
| Reports / Strength / Physique | Working | Weekly/monthly reports, progression tables and plateau detection, body weight/measurements, private progress photos. |
| Notifications | Working (in-app) | Notifications for buddy activity, challenges, PRs, billing announcements; per-category switches in Profile. Push (FCM/APNs) and scheduled phone reminders not connected. |
| Offline | Partial | Workout logging queue, cached state, browser asset caching. Profile/social changes need connection. No service worker anatomy bundle. |
| Backend | Working | Cloudflare Worker + D1, idempotent migrations in `src/server/schema.mjs` (v1 core + v2 owner/usage/AI-cost/feedback/promo + v3 food database, custom foods, recipes, saved meals, targets, favourites and `macros_known`), 149 exercises, 55 muscles, 24 budget foods and 1,937 searchable foods seeded automatically, default config. |
| Public website | Working | Overview, feature showcase, Free vs Pro comparison (from live config), reference pricing, FAQ, download options, privacy policy, terms of service, support/contact form. |
| Owner Admin | Working | Owner-only `#/admin`, API-tested and browser-tested. |

## Known limits and external blockers

These items need accounts or hardware that are not in this workspace. Details and steps: `docs/COMPLETION-AUDIT.md` and `docs/DEPLOYMENT.md`.

1. **Native mobile app / APK / AAB / iOS build** — not built. The product is a mobile-first web app + PWA. Building React Native/Expo apps needs JDK + Android SDK + signing keystore + Play Console, and Apple Developer + Mac for iOS; no physical device test was possible here.
2. **Store/web payments** — RevenueCat, Google Play Billing, Apple In-App Purchase and web payment providers are not connected. Checkout is honest: `503 payment_unavailable` (Freemium) or `409 no_payment_needed` (launch). No fake purchases.
3. **Push notifications** — FCM/APNs not connected; in-app notifications and per-category preferences work.
4. **Google/Apple sign-in** — not built (no OAuth credentials). Email + guest + recovery code work.
5. **Email delivery** — password reset uses a one-time recovery code shown at registration; no email sender connected.
6. **Anatomy/exercise accuracy** — models are open study meshes, not expert-reviewed; no medical claims. Female breast tissue is an anatomical-display mesh, not a tissue simulation.
7. **Owner access in production** — the `OWNER_EMAILS` Worker secret is set on the live site. The owner account was registered and verified live on 2026-12-27: the Owner Admin menu opens the dashboard and the 8-check owner browser test passes on production. To use a different email, change the secret in Sites → Secrets. Without payment/ad provider secrets, leave Freemium mode off (Open Access is the default).
8. **Catalogue** — 149 exercises are present; the older 271 list was not in the workspace.

QR/WhatsApp sharing and server-side Free limits for Gym Bros and routines are built and tested.

## Project structure

```
worker.mjs                  Cloudflare Worker: /api routes + static assets with SPA fallback
deploy.json                 Sites deploy manifest (worker + src/server modules + dist-deploy)
src/server/api.mjs          API routes, auth, entitlements, open access/testing, admin, social, sync
src/server/nutrition.mjs    Food diary, food database search, custom foods, recipes, saved meals, targets, favourites, meal planner
src/server/foods.mjs        Generated food database (1,937 foods, per 100 g values and sources)
src/server/schema.mjs       Idempotent migrations and seed runner
src/server/clientdata.mjs   client exercise/seed bridge
src/server/seed.mjs         seed data exporter
src/App.tsx                 Router, public site routes, bottom nav, sidebar, desktop/mobile shell
src/screens/PublicSiteScreen.tsx   Public website: welcome, download, privacy, terms, support
src/screens/AdminScreen.tsx        Owner-only administrative dashboard
src/screens/*               Auth, onboarding, home, anatomy, library, workouts, progress, coach, nutrition, recovery, social, reports, subscription, notifications, profile
src/lib/store.ts            Client store, offline cache/queue, API calls, isPro/hasFeature, admin API calls
src/lib/*                   analytics, coach, nutrition, academy, fitness, detailed anatomy
src/components/AnatomyViewer.tsx   3D anatomy viewer (three.js, GLB study models)
src/data/*                  149 exercises, 55 muscle records, motions/patterns, metadata
public/assets/anatomy/*     Licensed GLB models and attribution
src/data/foodsSeed.json     Food database seed source (built by scripts/build-food-db.mjs from USDA files and curated estimates)
scripts/*                   dev servers, validation, e2e smoke/admin/anatomy/gymbro/full/overhaul, food DB builder, seed/manifest tools
tests/*                     Bun unit and API integration tests (75 tests)
docs/API.md                 Endpoint reference and entitlement contract
docs/DEPLOYMENT.md          Build, secrets, deploy, verification and external blockers
docs/COMPLETION-AUDIT.md    Full brief audit with status and external blockers
docs/requirements-audit.md  Anatomy/exercise requirement audit and historical verification log
docs/asset-register.md      Licence register
docs/PRODUCTION-OVERHAUL.md Overhaul report: root causes, fixes, data sources, tests, limits
docs/exercise-registry.*    Exercise catalogue registry (149 records)
.env.example                Environment/secrets template
```

## Asset licensing

- `public/strive-logo.webp` and icon derivatives: owner-supplied brand assets.
- `public/assets/anatomy/reference/*`: study anatomy models exported from owner-supplied editable blends, CC BY-SA 4.0, derived from BodyParts3D (CC BY-SA 2.1 Japan) and Z-Anatomy. Provenance in `public/assets/anatomy/reference/ATTRIBUTION.md`.
- `public/assets/anatomy/*` (open-anatomy-3d) and `body-journey/*`: CC BY 4.0 / CC BY-SA 4.0 with attribution files alongside.
- Fonts: Barlow Condensed and Inter via Google Fonts (SIL OFL).
- Full asset register: `docs/asset-register.md`.
