# STRIVE 3D asset pipeline

## Bundled anatomy models

The app now includes two distinct anatomy GLBs from `open-anatomy-3d@0.1.0`:

- `public/assets/anatomy/male.glb`
- `public/assets/anatomy/female.glb`

The package models are adapted works licensed CC BY 4.0. The full required
credit and upstream sources are kept in
[`public/assets/anatomy/ATTRIBUTION.md`](../public/assets/anatomy/ATTRIBUTION.md);
the model license is in
[`public/assets/anatomy/LICENSE-MODELS.md`](../public/assets/anatomy/LICENSE-MODELS.md).
The app includes the package attribution in the viewer. The package code is
MIT licensed; the model and catalog license is CC BY 4.0.

The GLBs use `EXT_meshopt_compression`. `AnatomyViewer` configures Three.js
`GLTFLoader` with `MeshoptDecoder`, then resolves mesh node names against the
package catalog. The catalog has 147 structure records: 135 meshed structures
and 12 joint hotspots. It contains 41 grouped muscle meshes and 28 skeleton
meshes. The viewer hides the skin, organs, vessels and nerves in the fitness
view; the female breast soft-tissue meshes can be shown separately.

STRIVE has 55 muscle education records. The source models do not provide one
independent mesh for every record. The app maps applicable records to grouped
source meshes, and the UI identifies the selected group and exposes its mapped
records. Selecting a grouped mesh is not evidence that individual muscle
boundaries are represented. Some source groups have no direct STRIVE record.

## Supported anatomy interactions

The viewer supports male/female model switching, named muscle-group selection,
camera focus, drag rotation, pinch and wheel zoom, front/rear/left/right
presets, reset, fullscreen, activation colors, discomfort highlighting,
muscle-group isolation, skeleton, combined, X-ray and joint-point views.
Attribution is accessible in each anatomy viewer.

The current assets do not author per-muscle boundaries, superficial/deep
separation, exploded-layer offsets, tendons or ligaments. Those modes are not
presented as if they work. The assets do not provide exercise animation clips
or muscle contraction deformation.

Model mesh mapping, anatomical accuracy and the distinct male/female anatomy
are still pending independent visual and qualified anatomy review. Presence
and successful loading do not prove accuracy.

## Required exercise assets

The current application catalog contains 149 exercise IDs. A historical
conversation mentions 271 exercise labels and 127 outstanding animations, but
those lists are not in this checkout. Preserve the catalog that is present;
do not infer or silently remove the historical items.

For each current exercise and each anatomy model, add an exercise-specific
file:

```text
public/assets/exercises/male/<exerciseId>.glb
public/assets/exercises/female/<exerciseId>.glb
```

Each file must contain a skinned character, synchronized equipment when used,
and one complete exercise-specific clip named exactly as `<exerciseId>`. It
must include the concentric and eccentric portions of the repetition. The GLB
scene root must carry `userData.strive.phaseProgress`: a normalized,
strictly-increasing array from `0` to `1` with one more value than the written
exercise phases.

The loader checks for a skinned mesh, a non-empty exact-name clip and valid
phase timing. Those checks do not verify technique, deformation, contact,
clipping, range of motion or visual quality. Each male and female clip must be
reviewed separately.

## Runtime procedural rig (current exercise demonstrations)

Since no reviewed exercise GLB clips could be licensed, the exercise viewer builds the character at runtime from the bundled reference study GLBs:

1. `src/lib/exerciseRig.ts` creates a 17-bone skeleton (`root`, `spine`, `chest`, `neck`, `head`, upper arm / forearm / hand and thigh / shin / foot per side) from joint positions measured on each gender's skeleton GLB. The 362 muscle meshes get automatic two-bone skin weights from a radius-normalised distance to each bone segment; the 272 bone meshes are skinned per vertex by the same distance weights (earlier they were bound rigidly to one bone, which made pelvis and long-bone meshes swing out of the body in strong poses).
2. `src/data/exerciseMotions.ts` holds 72 motion specs, one for each movement pattern used by the 149 exercises. A spec is a list of keyframes: joint rotations in degrees for the rig bones, a pelvis offset, an `effort` value 0..1, a loop duration, a camera hint, an equipment anchor (`hands`, `back`, `hips` or `none`) and whether the figure is on the floor or a bench. All specs use the four-phase timing `[0, 0.25, 0.5, 0.75, 1]`, matching the four written phase captions of every exercise. A cycle spec declares `start: 'bottom'` (default: opens in the stretched pose, lifts, holds the top, lowers) or `start: 'top'` (opens at the top, lowers, lifts, finishes at the top), so the written order of steps and the animation order always agree. `src/data/patternPhases.ts` holds the four captions per pattern plus `EXERCISE_PHASE_OVERRIDES` for exercises whose written steps differ from their pattern.
3. `src/lib/exerciseProps.ts` builds generic equipment from Three.js primitives and places it each frame from the solved joint positions (hands, chest, pelvis). A dumbbell sits in each hand and takes that hand's world rotation; a barbell spans the hands, upper back or hips; a bench is a flat pad or a seat under the torso; cable and machine stacks add a column and, for cables, a line to the hand, hands or ankle that works, with high or low pulleys to match the movement. For the cable fly variations (`cable_fly` pattern) the props add two columns, a pulley wheel on the inner face of each column and two cables that each connect one hand to its own pulley: high pulleys (1.92 m) for cable crossover and high-to-low, low pulleys (0.3 m) for low-to-high. Dip bars appear for the dip pattern, a bar with posts for the pull-up pattern, a single dumbbell for the suitcase carry, and the sled with a pull strap for the sled patterns. With a side camera the stack moves to the far side of the figure.

4. For the female model the viewer also loads `female-soft-mobile.glb` (two breast contour meshes exported from the study's `Surface studies` collection). They are reshaped by `src/lib/breastShape.ts` into broad, flattened tan pads that follow the lower pectoral area (wide, full lower curve, upper-outer taper toward the armpit), matching the supplied reference study figures; the base model's round breast meshes are hidden when these contour meshes load. They are attached to the chest bone, use a separate soft-tissue material and are never highlighted. `updateSoftTissue(dt)` adds a damped-spring offset driven by gravity in the chest frame and chest acceleration (cap 3 cm). A sports-bra toggle scales the motion to 35 %. This is an approximation, not a collision-aware tissue simulation.
5. View modes (Muscles, Muscles + bones, Bones), bone opacity, target isolation, equipment visibility, soft-tissue visibility, sports-bra support, camera presets and male/female switching all act on the running scene without rebuilding the rig, so the animation time is kept. The default view is Muscles + bones with soft tissue on.
6. Per-exercise overrides (`EXERCISE_MOTION_OVERRIDES`, 63 entries) replace the shared pattern pose for variations with a different body position, grip or lever. `motionFor(pattern, exerciseId)` returns the override first. Validate with `npm run validate`; check floor contact and hand heights with `bun scripts/check-motion-poses.ts`. The anatomy atlas uses Combined view as default and loads the same female soft-tissue meshes as a non-selectable, neutral layer.

Highlighting maps each mesh name through `detailedPartInfoByName` to STRIVE muscle ids. Group aliases (`quadriceps`, `hamstrings`, `calves`, `glutes`) are expanded before matching. Primary muscles use the orange material, secondary amber, stabilisers teal and other muscles slate grey. Each frame the working muscles receive a small bulge along their dominant axis (shortening 9 %, thickening 13 % at full effort) and a stronger emissive glow. This is an activation cue, not fibre-level deformation.

Limits: motion is authored data, not motion capture; joints are hinges; equipment is generic; camera framing is fixed per family; limbs can pass close to the bench or equipment in some poses. The output needs qualified technique and anatomy review before any claim of correctness.

## License and verification record

`src/data/visualAssetManifest.json` is the source of truth. `docs/visual-asset-verification.csv`
is generated from its exercise entries. File presence is recorded as
`present-unreviewed`; it never marks an animation as passed automatically.
The anatomy model license review is recorded as passed after reading the
bundled CC BY 4.0 terms and attribution. Anatomy mapping, accuracy and
male/female visual reviews remain pending.

Regenerate and validate with:

```sh
npm run assets:manifest
npm run validate
```

These scripts require Bun on `PATH`, or a valid `FREEBUFF_BUN` executable path.

## Current audit

- Anatomy: 2 licensed GLB sets present; licence reviews recorded in `docs/asset-register.md`; expert anatomy and visual review remain pending.
- Anatomy coverage: 362 separately meshed muscles and 272 bones per gender. All 55 STRIVE muscle records map to at least one mesh part, and every part is tappable.
- Exercise demonstrations: 149 of 149 exercises covered by 72 motion patterns, 59 per-exercise motion overrides and the runtime rig. Validated by `npm run validate` (motion keys, angles, phase timing). Floor contact and hand heights checked numerically in a second pass; no key below floor. Cable fly variations now use two stacks, two pulleys and two connected cables at the correct pulley height; frames were reviewed. Still not expert-reviewed.
- Reviewed exercise GLB clips: 0 of 149 male and 0 of 149 female assets are present. The manifest still lists them as missing; the procedural rig does not mark them present.
- The exercise verification matrix includes one row per exercise. A present asset does not count as manually or professionally verified.

## Hosted deployment

The public site at https://strive-q281ak.freebuff.site is built from `dist-deploy`, a copy of the production build in which the two 39 MB desktop muscle GLBs are replaced by Meshopt-compressed copies (5.4 MB each) made with `@gltf-transform/cli meshopt --level high`. Each compressed file keeps its 362 named muscle meshes. Cloudflare Workers static assets limit each file to 25 MiB. The local build keeps the uncompressed files. If a full-resolution muscle file fails to load in `AnatomyViewer`, the viewer loads the mobile-resolution muscle file instead.
