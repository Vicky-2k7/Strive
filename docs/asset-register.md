# STRIVE asset register

Commercial-use review of every third-party asset used by the anatomy and 3D exercise demonstration features. "Integration location" is the code or folder that reads the asset.

| Asset | Source / creator | Licence | Commercial use | Redistribution | Attribution | Modifications | Integration location |
|---|---|---|---|---|---|---|---|
| `public/assets/anatomy/reference/*-muscles*.glb`, `*-skeleton*.glb` (362 muscles, 272 bones per gender) | Exported from the owner-supplied STRIVE study files, derived from BodyParts3D (DBCLS) and Z-Anatomy | CC BY-SA 4.0 (upstream CC BY-SA 2.1 Japan and CC BY-SA 4.0) | Allowed, including commercial, with attribution and share-alike | Allowed under the same licence; derivative GLBs must stay CC BY-SA 4.0 | Required: see `reference/ATTRIBUTION.md` and the credits panel in the viewers | Decimated `-mobile` copies; runtime skinning weights and joint anchors computed in code; colours replaced by activation materials at runtime; motion applied procedurally | `src/lib/exerciseRig.ts`, `src/components/ExerciseViewer.tsx`, `src/components/AnatomyViewer.tsx` |
| `public/assets/anatomy/reference/female-soft-mobile.glb` (2 closed meshes: `Breast_Tissue_Left`, `Breast_Tissue_Right`, 4,802 vertices and 4,800 quads each) | Generated for STRIVE from the owner-supplied `STRIVE-Female-Study-Editable.blend` with `work-anatomy-reference/build_breast_tissue.py`; editable result in `work-anatomy-reference/breast-build/STRIVE-Female-Anatomy.blend`; same upstream sources as the reference anatomy GLBs | CC BY-SA 4.0 (upstream CC BY-SA 2.1 Japan and CC BY-SA 4.0) | Allowed, including commercial, with attribution and share-alike | Allowed under the same licence | Required: see `reference/ATTRIBUTION.md` and the viewer credits panel | Old flat `Surface studies` contours removed; new volumetric soft-tissue meshes with material `#C6A36B`, roughness 0.8, metallic 0; loaded only for the female model in the anatomy viewer; runtime toggle hides or shows the layer; never highlighted or selected as muscle | `src/components/AnatomyViewer.tsx`, `src/screens/AnatomyScreen.tsx`, `src/data/visualAssets.ts` |
| `public/assets/anatomy/male.glb`, `female.glb`, `catalog.json` | `open-anatomy-3d@0.1.0` | CC BY 4.0 | Allowed with attribution | Allowed with attribution | Required: `public/assets/anatomy/ATTRIBUTION.md` | Skin/soft tissue used only for model bounds in the anatomy viewer; joint anchors used for catalog points | `src/components/AnatomyViewer.tsx`, `src/data/visualAssets.ts` |
| `public/assets/anatomy/body-journey/*` | Store Play Studio, derived from BodyParts3D and Z-Anatomy | CC BY-SA 4.0 | Allowed with attribution and share-alike | Allowed under the same licence | Required: `body-journey/ATTRIBUTION.md` | Not loaded by the current exercise viewer; kept for reference | `src/lib/detailedAnatomy.ts` (part names and colour palette reused for the reference muscle mapping) |
| Procedural equipment (barbell, dumbbells, kettlebell, plates, bench, cable stack, machine stack, pull-up bar, band, sled) | Original STRIVE code in `src/lib/exerciseProps.ts` | STRIVE original work | Yes | Yes | None | Built from Three.js primitives at runtime | `src/lib/exerciseProps.ts` |
| Exercise motion data (72 movement patterns) | Original STRIVE code in `src/data/exerciseMotions.ts` | STRIVE original work | Yes | Yes | None | Authored joint-angle estimates, not captured or expert-reviewed motion | `src/data/exerciseMotions.ts`, `src/lib/exerciseRig.ts` |
| `public/strive-logo.webp`, icons | Owner-supplied | Owner holds all rights | Yes, owner's work | Not for redistribution | None | Resized WebP derivatives | splash, sign-in, onboarding, Home, manifest |
| Fonts Barlow Condensed and Inter | Google Fonts | SIL Open Font License 1.1 | Yes | Allowed under OFL | None required in UI | None | `index.html` |

## Assets reviewed and not integrated

| Source | Reason it is not shipped |
|---|---|
| Eklirik "Human Muscle Anatomy v2 – 173 Animated Exercises" | Paid product; raw animated files may not be bundled or redistributed openly. Reference for the target look only. |
| Muscle & Motion | Paid subscription; terms forbid reuse in another app. Reference only. |
| MoveKit, SOMAVIQ | Sell rendered animation video clips under their own licences, not rigged 3D files. Not licensed for integration here. |
| ManyHand, MoveAnatomy | Web apps with no downloadable assets. Reference for UX only. |
| TurboSquid, Sketchfab, Mixamo | Individual licences vary and none was purchased or granted for STRIVE. Mixamo characters also may not be bundled for redistribution in this form. |
| `github.com/abhitsian/kinetic-atlas` | Code MIT, anatomy model CC BY-SA, but it uses a single male rig and has not been checked or reviewed for this app. Could be evaluated later. |
| Mesh2Motion | CC0 rigged motion samples exist, but retargeting them onto the reference anatomy meshes has not been done or reviewed. |

## Licence position for STRIVE

- The reference anatomy GLBs are CC BY-SA 4.0. STRIVE may use them commercially if it keeps the attribution and shares the adapted model under the same licence. The STRIVE code (viewer, rig, motions, props) is separate original work.
- No paid or restricted third-party animation files are bundled. All exercise motion is STRIVE's own procedural data on top of the licensed reference models.
- The generated animation is an educational estimate. It has not had qualified anatomy, biomechanics or exercise-technique review.
