# STRIVE reference anatomy study assets

These GLB files are exported from the two editable anatomy study files supplied by the project owner for STRIVE (`STRIVE-Male-Editable.blend` and `STRIVE-Female-Study-Editable.blend`):

- `male-muscles.glb`, `male-muscles-mobile.glb`, `male-skeleton.glb`, `male-skeleton-mobile.glb`
- `female-muscles.glb`, `female-muscles-mobile.glb`, `female-skeleton.glb`, `female-skeleton-mobile.glb`
- `female-soft-mobile.glb` (the study's `Surface studies` breast contour meshes, used as a soft-tissue layer in the female exercise viewer)
- `male-parts.json`, `female-parts.json` list the 362 muscle parts and 272 bones in each model.

Each model has 362 separately meshed muscles (203 superficial, 159 deep) and 272 separate bones. STRIVE exports them with their study paint colours preserved as flat materials. The `-mobile` files are decimated copies used on small screens; the desktop files are used on wide screens with at least 4 GB of device memory.

## Provenance and licence

The study files are derived from BodyParts3D (DBCLS, CC BY-SA 2.1 Japan) and Z-Anatomy (CC BY-SA 4.0). The exported GLBs and their adaptations are provided under CC BY-SA 4.0:

- https://creativecommons.org/licenses/by-sa/4.0/
- https://creativecommons.org/licenses/by-sa/2.1/jp/

## Required attribution

> STRIVE reference anatomy study GLBs (362 separately meshed muscles and 272 bones per model), derived from BodyParts3D (DBCLS, CC BY-SA 2.1 Japan) and Z-Anatomy (CC BY-SA 4.0), exported for STRIVE.

## Limits

The female muscle set is the study's female-proportioned muscle set. In the anatomy atlas the body surface and breast soft tissue come from the licensed `open-anatomy-3d@0.1.0` GLBs (CC BY 4.0, see `../ATTRIBUTION.md`). In the exercise viewer the breast soft-tissue layer comes from `female-soft-mobile.glb`; it is a simple study-mesh approximation with no collision or validated tissue simulation. These are education models. STRIVE has not obtained qualified anatomical or exercise-technique review, and they are not suitable for diagnosis or clinical decisions.
