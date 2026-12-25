# STRIVE reference anatomy study assets

These GLB files are exported from the two editable anatomy study files supplied by the project owner for STRIVE (`STRIVE-Male-Editable.blend` and `STRIVE-Female-Study-Editable.blend`):

- `male-muscles.glb`, `male-muscles-mobile.glb`, `male-skeleton.glb`, `male-skeleton-mobile.glb`
- `female-muscles.glb`, `female-muscles-mobile.glb`, `female-skeleton.glb`, `female-skeleton-mobile.glb`
- `female-soft-mobile.glb` (two closed, volumetric breast tissue meshes `Breast_Tissue_Left` and `Breast_Tissue_Right`, generated for STRIVE from `STRIVE-Female-Study-Editable.blend` by `work-anatomy-reference/build_breast_tissue.py`)
- `male-parts.json`, `female-parts.json` list the 362 muscle parts and 272 bones in each model.

Each model has 362 separately meshed muscles (203 superficial, 159 deep) and 272 separate bones. STRIVE exports them with their study paint colours preserved as flat materials. The `-mobile` files are decimated copies used on small screens; the desktop files are used on wide screens with at least 4 GB of device memory.

## Provenance and licence

The study files are derived from BodyParts3D (DBCLS, CC BY-SA 2.1 Japan) and Z-Anatomy (CC BY-SA 4.0). The exported GLBs and their adaptations are provided under CC BY-SA 4.0:

- https://creativecommons.org/licenses/by-sa/4.0/
- https://creativecommons.org/licenses/by-sa/2.1/jp/

## Required attribution

> STRIVE reference anatomy study GLBs (362 separately meshed muscles and 272 bones per model), derived from BodyParts3D (DBCLS, CC BY-SA 2.1 Japan) and Z-Anatomy (CC BY-SA 4.0), exported for STRIVE.

## Limits

The female muscle set is the study's female-proportioned muscle set. In the anatomy atlas the skin body surface comes from the licensed `open-anatomy-3d@0.1.0` GLBs (CC BY 4.0, see `../ATTRIBUTION.md`). The breast tissue layer (`Breast_Tissue_Left`, `Breast_Tissue_Right` in `female-soft-mobile.glb`) replaces the old flat study contour meshes. Each mesh is a closed quad mesh with a rounded dome front, a gently sloping upper pole, a fuller lower pole, a lateral taper toward the axilla and a posterior surface that follows a smooth fit of the real chest wall (pectoralis major, serratus anterior, rectus abdominis, obliques, ribs). It is a separate soft-tissue object, not muscle, with base colour `#C6A36B`, roughness 0.8 and metallic 0. It has no collision or validated tissue simulation. These are education models. STRIVE has not obtained qualified anatomical or exercise-technique review, and they are not suitable for diagnosis or clinical decisions.
