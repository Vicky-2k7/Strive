# STRIVE — No More Excuses.

Mobile-first fitness and anatomy web app. Built with React, TypeScript, Vite, Tailwind CSS and Three.js. Data is stored in the browser (`localStorage`).

This repository is a **working foundation, not the finished commercial product** described in the full specification. The sections below state exactly what works and what does not.

## Quick start

```bash
npm install
npm run dev        # http://127.0.0.1:5173
npm run build      # tsc --noEmit && vite build
```

Catalogue integrity and asset checks (uses Bun to run TypeScript directly):

```bash
npm run validate
npm run assets:manifest
```

## What is implemented

| Area | Status | Notes |
|---|---|---|
| Brand | Partial | Latest owner-supplied logo appears on splash, sign-in, onboarding and Home. Optimized WebP derivatives and a PWA manifest are present. |
| Auth | Local only | Register, sign in, sign out, delete data. Accounts live in this browser only. Passwords are salted and hashed (SHA-256 via Web Crypto, non-cryptographic fallback in insecure contexts). No email verification, no password recovery, no cloud sync. |
| Guest mode | Works | “Continue as Guest / Skip for Now” uses the required defaults: muscle gain, 6 days, beginner, no injuries, full gym equipment. Age, height, weight and sex stay unset. |
| Onboarding | Works | 8 stages with progress, back/next, skip-this-step, auto-save/resume, editable later, imperial/metric units, body metrics preview. |
| Body metrics | Works | BMI, Mifflin–St Jeor BMR, TDEE, goal calorie range, protein/carb/fat ranges, water guide. Only shown when age, sex, height and weight exist. |
| Anatomy registry | Partial | 55 muscles (31 superficial, 24 deep) with origin, insertion, actions, nerve, synergists, antagonists, training notes. Not the full skeletal muscle system. |
| 3D anatomy models | Partial | The muscle and skeleton views use an exported reference anatomy study built from the owner-supplied editable models: each gender has 362 separately meshed muscles (203 superficial, 159 deep) and 272 separate bones, with the study's colour separation preserved. Mobile screens load decimated GLBs; wide screens with at least 4 GB use the full files. Breast soft tissue and joint anchors come from the CC BY 4.0 `open-anatomy-3d@0.1.0` GLBs. STRIVE has not obtained expert anatomical review, and the female muscle set is the study's female set, not independently verified by an anatomist. |
| Anatomy modes | Partial | Rotation, zoom, four view presets, reset, fullscreen, muscle-part selection and focus, mapped STRIVE muscle education, isolation, 3D demo (turntable around the selected muscle), skeleton, combined, X-ray and catalog joint points are wired to the viewer. All 55 STRIVE muscle records map to at least one reference mesh part, and every reference muscle part can be tapped in the model. There is no Body surface mode; the body surface mesh stays loaded only to set the model bounds. |
| Muscle education | Works | Beginner/advanced depth, 14 glossary terms, full anatomy details, exercises tab with roles. Muscles with no direct exercise show a disclosure. |
| Exercise catalogue | Partial | 149 exercises, all with unique ids, muscle mappings (primary/secondary/stabiliser), setup, execution, breathing, mistakes, safety, sets/reps/rest and variations. The Train library filters by body region and by each individual muscle (55 records); Chest returns 23 and Back 43 exercises. This is short of the historical 271 exercise list (that list was not present in this workspace). |
| 3D exercise demonstrations | Working, unreviewed | Every exercise opens a 3D demonstration built by a reusable pipeline: a runtime 17-bone rig is skinned to the 362-muscle reference study model (male or female), driven by one of 72 authored motion patterns, with procedural equipment (barbell, ez-bar, dumbbells, kettlebell, plates, bench/seat, cable stack, machine stack, pull-up bar, band, sled). Primary muscles glow orange, secondary amber and stabilisers teal, and working muscles bulge as effort rises. Controls: play/pause, restart, previous/next phase, timeline scrub, speed (0.5x/1x/2x), loop, front/rear/side/reset view, zoom, fullscreen, skeleton toggle. The motion is authored joint-angle data, not captured or expert-reviewed animation, and the 298 per-exercise reviewed GLB slots remain missing. Cable fly variations (cable crossover, low-to-high, high-to-low) use two cable columns, two cables joined to the hands and high or low pulleys to match the variation. |
| Muscle activation | Partial | Primary, secondary and stabilising muscle names are shown and labelled illustrative, not EMG. Mesh highlighting needs tagged anatomy assets. |
| Workout programs | Works | Generator uses goal, experience, days, session length, equipment and limitations. Full-body, upper/lower and push/pull/legs logic; beginner volume is reduced; with 6 days a beginner gets lighter sessions. |
| Training calendar | Partial | Program days and rest days; today’s workout rotates with completed sessions. Drag-to-reschedule is not built. |
| Active workout | Works | Sets, weight/reps entry with units, complete-set toggle, rest timer with ±15 s, pause, replace exercise, skip exercise, skip workout with reason, notes, RPE, finish and save, resume after reload. |
| Warm-up / cooldown | Works | Generated from the day’s target muscles; sheet view. |
| Cardio | Works | Treadmill walk/jog/run, incline walk, cycling, outdoor walk/run, distance/speed/incline/resistance/effort/heart-rate/notes, calorie estimate only when weight is known. |
| Injury awareness | Partial | Limitation flags filter program choice, flag exercises and suggest alternatives; anatomy highlights related areas. No diagnosis, no treatment plans. |
| Nutrition | Partial | Estimates and education; no meal plans, food allergies or dietary preferences yet. |
| Discipline | Works | Daily check-in, skip reasons, streak, adherence, motivational quotes, skip-pattern summary. Reminders are stored only; no notifications are sent while the app is closed. |
| Progress | Works | Real stats only: workouts, weekly rings, volume, time, 4-week consistency, calendar, weight sparkline, measurements, PR estimates (Epley), muscle distribution bars, recovery check-ins. |
| Profile & data | Works | Edit profile, preferences, equipment, limitations, rebuild program, units, export/import JSON, delete all data. |
| STRIVE Pro | Not built | No payments, no entitlement checks, nothing is locked. |

## Known limitations and blockers

1. **Exercise motion quality.** Every exercise uses a procedural rig on the CC BY-SA reference study models. Joint angles are authored STRIVE estimates with eased transitions and four phase captions (the requested 10-step educational sequence is not built). The rig has 17 bones and forward kinematics only: no inverse kinematics, joint limits, scapula or clavicle bones, forearm twist, patella tracking or contact constraints. Muscle "contraction" is a bulge and glow of the working meshes, not fibre-level deformation. Equipment is generic (a machine is a weight stack plus seat, not its real frame) and has no collision detection. Five of the 149 exercises have a literature check; the rest use the written catalogue text only (see `docs/exercise-research.md` and `docs/exercise-registry.md`). No qualified anatomy, biomechanics or exercise-technique review has been done. Do not describe the animation as medical-grade, expert-validated or motion-captured.
2. **Reviewed animation assets.** All 149 current exercises are covered by the 72 motion patterns and the procedural rig. The 298 per-exercise GLB slots (149 male, 149 female) remain missing; they were intended for separately reviewed skinned clips. Paid animation sets (Eklirik, Muscle & Motion, MoveKit, SOMAVIQ) were not purchased or bundled, and ManyHand and MoveAnatomy offer no downloadable assets.
3. **Catalogue and limitations.** 149 of the planned 271 exercises exist in this workspace; the historical 271 list is not present. There are no treadmill, cycling, warm-up, cooldown or stretching exercises in the catalogue. Correct-versus-incorrect technique demonstrations (no incorrect technique is shown), timed breathing, tendons/ligaments, joint and muscle selection in the exercise viewer, deep-anatomy and joint-motion modes, and exercise-specific machines are not built. Several variations share one motion pattern (for example incline, decline and flat press). The female model uses the same motion data with its own skeleton anchors; it was not screenshot-reviewed for every exercise. The female breast soft-tissue layer is a spring-based approximation on the chest bone with no bench or floor collision, not a validated tissue simulation.
4. **Backend.** Accounts and data remain local to this browser. There is no cloud authentication, synchronization, password recovery, email verification, cloud photo storage or push reminder service. The app is hosted publicly; see Deployment below.
5. **Catalogue coverage.** 149 of the planned 271 exercises are present. Ten registry muscles have no direct exercise and are disclosed in the UI. The requirements audit is in `docs/requirements-audit.md` and the licence register is in `docs/asset-register.md`.
6. **Other gaps:** progress photos, tendon/ligament datasets, correct-vs-incorrect demonstrations, drag-to-reschedule, food preferences/allergies, subscriptions, and automated application tests.
7. **Current checks:** `npm run build` and `npm run validate` pass. The validation checks every exercise pattern has a motion spec, keys run from 0 to 1, angles are finite and in a plausible range, and phase timing matches the written phases (72 patterns used / 72 defined, no motion problems). Headless Chromium checks opened all 149 exercise pages (sweep), the female model, and the new viewer controls (Muscles / Muscles + bones / Bones, bone opacity, target isolation, equipment and soft-tissue toggles, Left/Right/Top/Close-up views, frame step, male/female switch) with the timeline kept unchanged when modes change. Details and screenshots are listed in `docs/requirements-audit.md`. A 2–4 second rig build was measured in the headless software renderer on desktop; real phone performance, physical-device gestures and expert technique reviews were not checked. A Train filter check (`work-anatomy-reference/filter-check.log`) confirmed in the UI: Chest shows 23 of 149 exercises, Back shows 43, the specific-muscle selector (Pectoralis major) shows 22, clearing all shows 149, the same Chest count appears at a 390 x 844 mobile viewport, and no console errors occurred. Screenshots of the three cable fly variations were reviewed: two connected cables, high pulleys for cable crossover and high-to-low, low pulleys for low-to-high. 59 per-exercise motion overrides are now defined; the 15 added on 2026-12-23 give dumbbell presses, T-bar row, rear-delt fly, smith squat, three lunge variants, rope and single-arm pushdowns, alternating curls, banded lateral walk, standing cable adduction, single-leg calf raise and suitcase carry their own pose. All were checked numerically (0 keys below the floor) and four were viewed in screenshots.

## Deployment

- Public site (production, published): https://strive-q281ak.freebuff.site
- Hosted build: `dist-deploy` with `worker.mjs` and `deploy.json` (Cloudflare Workers static assets with a single-page-app fallback to `index.html`).
- Host file limit: 25 MiB per file. The two full-resolution desktop muscle GLBs (about 39 MB each) are larger than that limit. In `dist-deploy` they are replaced by Meshopt-compressed copies of the full models (5.4 MB each, all 362 named muscle meshes kept). The local `dist` build keeps the uncompressed files. `AnatomyViewer` falls back to the mobile muscle file if a full file fails to load.
- Git: local repository only. No STRIVE remote exists in the connected GitHub account and no push credentials are available locally, so the commit is not on GitHub.
- Live checks (2026-12-23): headless Chromium loaded the live site and confirmed the Train filters (Chest 23 of 149, Back 43, Pectoralis major 22, 149 when cleared), the three cable fly pages, the female anatomy Combined view with the breast-tissue layer, the 390 x 844 mobile Chest filter, and 0 console errors.

## Project structure

```
public/strive-logo.webp     latest owner-supplied official logo
public/icons/*              180/192/512px WebP logo derivatives
public/manifest.webmanifest PWA name, theme and icon metadata
src/assets/ui-reference.jpg UI mockup reference
src/types.ts                shared types
src/data/muscles.ts         muscle education registry
src/data/visualAssetManifest.json per-model/per-exercise assets and QA status
src/data/visualAssets.ts    typed anatomy/exercise asset lookup
src/data/exercisesA.ts      chest, back, shoulders
src/data/exercisesB.ts      arms, forearms, core, legs, glutes, calves, functional
src/data/patternPhases.ts   phase text for each movement pattern
src/data/metadata.ts        catalogue index, filters, goals, limitations, aliases
src/lib/store.ts            local state, persistence, local accounts, export/import
src/lib/fitness.ts          body metrics, program/warm-up/cooldown generation, analytics
src/lib/exerciseRig.ts      runtime skeleton, automatic skin weights, pose solver, muscle highlight and bulge
src/lib/exerciseProps.ts    procedural equipment placed from live joint positions
src/data/exerciseMotions.ts 72 authored motion patterns and pose sampler for all 149 exercises
src/components/AnatomyViewer.tsx   licensed GLB anatomy viewer with fallback to the mobile muscle file; explicit missing-asset state
src/components/ExerciseViewer.tsx  3D exercise demonstration viewer (procedural rig, playback and camera controls)
src/screens/*               Auth, Onboarding, Home, Anatomy, Train, ExerciseDetail, ActiveWorkout, Progress, Profile
scripts/validate.ts         catalogue integrity check
scripts/generate-exercise-registry.ts  writes docs/exercise-registry.json/.md and docs/exercise-tracker.csv
scripts/generate-visual-asset-manifest.ts asset and verification matrix generator
docs/visual-asset-verification.csv one row per current exercise
docs/3d-asset-pipeline.md   asset requirements and review workflow
docs/asset-register.md      licence register for all anatomy and exercise assets
docs/requirements-audit.md  requirement-by-requirement status and evidence
docs/exercise-research.md   sources, what was read, bench press example, soft-tissue notes, gaps
docs/exercise-registry.md   master list of all 149 exercises with research and test status
docs/exercise-registry.json full per-exercise records
docs/exercise-tracker.csv    completion matrix (every exercise: not ready for release)
worker.mjs, deploy.json      static-asset worker and deploy manifest for the hosted site
```

## Asset licensing

- `public/strive-logo.webp`: latest logo supplied by the project owner in chat. The 180, 192 and 512px WebP files are resized derivatives. All rights remain with the owner.
- `public/assets/anatomy/male.glb` and `female.glb`: adapted `open-anatomy-3d@0.1.0` models, CC BY 4.0. Attribution and license are in `public/assets/anatomy/ATTRIBUTION.md` and `LICENSE-MODELS.md` and are exposed from the viewer.
- `public/assets/anatomy/reference/*` (including `female-soft-mobile.glb`, the female study's two breast contour meshes): exported from the owner-supplied STRIVE editable anatomy blend files, CC BY-SA 4.0, derived from BodyParts3D (CC BY-SA 2.1 Japan) and Z-Anatomy (CC BY-SA 4.0). Provenance is in `public/assets/anatomy/reference/ATTRIBUTION.md`.
- `public/assets/anatomy/body-journey/*`: Body Journey muscle meshes and filtered part catalog, CC BY-SA 4.0, derived from BodyParts3D (CC BY-SA 2.1 Japan) and Z-Anatomy (CC BY-SA 4.0). Provenance and attribution are in `public/assets/anatomy/body-journey/ATTRIBUTION.md`; the full license and source description are included alongside the models. Used by the dumbbell-curl preview.
- `src/assets/ui-reference.jpg`: supplied by the project owner as a UI reference only.
- The 3D exercise demonstrations use the CC BY-SA 4.0 reference study GLBs above, skinned and posed at runtime. The rig, motion data and equipment props are original STRIVE code. No paid or restricted third-party animation files are bundled. Empty GLB slots and pending verification fields remain in `src/data/visualAssetManifest.json`; do not mark them verified based on file presence or loader checks alone.
- Full licence review for every asset: `docs/asset-register.md`.
- Fonts: Barlow Condensed and Inter via Google Fonts (SIL Open Font License).
