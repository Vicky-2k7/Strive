# STRIVE deployment guide

## What is deployed

- Public site: https://strive-q281ak.freebuff.site (Freebuff Sites; Cloudflare Worker + static assets + D1 binding `DB`).
- Manifest: `deploy.json` lists `worker.mjs`, `src/server/api.mjs`, `schema.mjs`, `seed.mjs`, `foods.mjs`, `nutrition.mjs`, `clientdata.mjs` and `assetsDirectory: "dist-deploy"` with SPA fallback.

## Build the hosted folder

The host rejects files over 25 MiB. The two uncompressed desktop muscle GLBs in `dist/` are about 40 MB, so the hosted copy swaps in Meshopt-compressed versions (about 5.6 MB each, still 362 named muscle meshes).

```bash
npm install
npm run build
rm -rf dist-deploy && cp -r dist dist-deploy
cp work-anatomy-reference/opt/male-muscles.glb dist-deploy/assets/anatomy/reference/male-muscles.glb
cp work-anatomy-reference/opt/female-muscles.glb dist-deploy/assets/anatomy/reference/female-muscles.glb
```

`work-anatomy-reference/` is not in git. If it is missing, recreate the compressed files with
`npx @gltf-transform/cli meshopt dist/assets/anatomy/reference/male-muscles.glb work-anatomy-reference/opt/male-muscles.glb --level high` (same for female). `AnatomyViewer` falls back to the `-mobile` GLBs if a full file fails to load, so the site still works without them.

## Required secrets / settings

Set these in the hosting panel (Freebuff Sites → project → Settings → Secrets) or your own Cloudflare Worker secrets:

| Name | Required | Purpose |
|---|---|---|
| `OWNER_EMAILS` | Yes for the owner dashboard | Comma-separated owner account emails. Register/sign in with that email to get the Owner Admin menu. Without it nobody has owner access. |
| `PRO_MONTHLY_INR`, `PRO_YEARLY_INR` | Optional | Fallback prices if not set from the dashboard |
| Payment provider keys | Only before enabling paid plans | Currently checkout returns 503; keep Freemium mode off until a provider and verified webhook exist |
| FCM / APNs keys | Only for native push | Not needed by the web app |

Database binding: D1 database named `DB`. The schema, migrations and seed data (149 exercises, 55 muscles, 24 legacy budget foods, 1,937 food-database rows, default Open Access config) are created automatically on the first API request. No manual migration step is needed. Existing account data is preserved when new code is deployed because every migration is additive. Migration v3 adds the food database, custom foods, recipes, saved meals, targets, favourites and the `macros_known` column on `nutrition_logs`; old entries keep their history and are treated as macros known.

Food database rebuild: `scripts/build-food-db.mjs` reads the downloaded USDA FoodData Central SR Legacy and Survey Foods JSON files plus the curated estimate list and writes `src/data/foodsSeed.json`, `src/server/foods.mjs` and the SQL seed part of `src/server/schema.mjs`. The generated files are committed, so a normal build does not need the USDA downloads.

## Deploy

```bash
# From the workspace with deploy.json and dist-deploy ready:
# use the Freebuff Sites tool: deploy manifestPath=deploy.json, environment=production, then set_published=true
```

After deploy, verify:

```bash
curl https://strive-q281ak.freebuff.site/api/health          # expect {"ok":true,"db":true,"exercises":149}
curl "https://strive-q281ak.freebuff.site/api/food-db/search?q=paneer&limit=1"   # expect foods[] and total
curl https://strive-q281ak.freebuff.site/api/access          # expect access.mode "open"
curl -s -X POST https://strive-q281ak.freebuff.site/api/auth/guest
curl -s -X POST https://strive-q281ak.freebuff.site/api/subscription/checkout -H 'content-type: application/json' -d '{"plan":"monthly"}'
```

Then open the site in a browser: public pages render signed out; guest registration works; Pro features are unlocked; `/api/admin/overview` returns 403 for non-owners.

## Local development

```bash
npm install
npm run dev            # API on 127.0.0.1:8787 + Vite on 127.0.0.1:5173 (.dev-strive.db)
OWNER_EMAIL=you@example.com npm run dev   # also enables Owner Admin for that email
```

Register that email in the local app, finish onboarding, then open the Owner Admin item in the menu.

Useful scripts:

```bash
npm run build
npm run validate
npm test
node scripts/e2e-smoke.mjs http://127.0.0.1:5173
OWNER_EMAIL=owner@strive.test npm run dev   # then: node scripts/e2e-admin.mjs
node scripts/e2e-anatomy.mjs http://127.0.0.1:5173
node scripts/e2e-gymbro.mjs http://127.0.0.1:5173     # two accounts, deletes both
node scripts/e2e-full.mjs http://127.0.0.1:5173       # full app walk, deletes the account
# Live checks use a URL argument; the owner script reads its account from env vars:
# E2E_OWNER_EMAIL=you@example.com E2E_OWNER_PASSWORD='...' E2E_OWNER_NAME='Your Name' E2E_OWNER_USERNAME=your_username node scripts/e2e-admin.mjs https://strive-q281ak.freebuff.site
# node scripts/e2e-anatomy.mjs https://strive-q281ak.freebuff.site
# node scripts/e2e-gymbro.mjs https://strive-q281ak.freebuff.site
```

## Payment provider and mobile release — not configured

These need accounts and credentials that are not in this workspace:

1. **Web payments:** connect Razorpay/Cashfree (or Stripe) keys, add a signed webhook route that upserts the `entitlements` row after signature verification, and set `source` / `current_period_end`. Keep `monetization_enabled = 0` and `access_mode = open` until then.
2. **Android release:** install JDK 17+ and Android SDK, create a signing keystore, add a native Expo/React Native project, configure RevenueCat with a Google Play product, then build the AAB/APK (for example `eas build -p android`). A physical-device test is still required.
3. **iOS release:** Apple Developer account, signing profile, App Store Connect product, APNs key, and a Mac with Xcode.
4. **Native push:** Firebase project + `google-services.json` (Android) and APNs key (iOS); send tokens to a server endpoint that calls FCM/APNs. The current notification model is in-app only.
5. **Native mobile app:** the current product is a mobile-first PWA/web app plus shared API. A React Native/Expo client does not exist yet; the API, session cookie auth and entitlement contract are ready to be shared with it.
