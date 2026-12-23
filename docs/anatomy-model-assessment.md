# STRIVE anatomy model assessment

## Recommendation

Replace the current grouped models before calling STRIVE's anatomy experience
complete. Keep them as provisional development assets while a properly licensed
male and female model set is sourced. The final assets should expose separate
muscle meshes, document how the female anatomy was authored, include commercial
redistribution rights, and carry a named anatomy/biomechanics review record.

No open asset examined here meets all of those conditions. The available open
sets improve mesh separation or female coverage, but none provides a fully
separated, complete, independently authored male and female muscular system
with a documented expert sign-off.

## Current STRIVE assets

The bundled `open-anatomy-3d@0.1.0` models are useful as a starting atlas but
do not meet the requested muscle-level selection or validation standard:

- The catalog has 41 combined muscle meshes. STRIVE maps its 55 registry
  records across 33 of those groups; 8 source groups have no matching STRIVE
  record.
- The male model was assembled from about 2,200 BodyParts3D meshes and reduced
  to named structures. The published package says these component meshes were
  merged and decimated; it does not provide individual STRIVE muscle heads.
- The female model uses a MakeHuman female surface. BodyParts3D anatomy was
  fitted to it using a thin-plate-spline warp, with female-specific HRA organs
  added. The package does not document a separately authored female muscular
  system or a qualified review.
- The assets are CC BY 4.0 and the app now keeps their attribution. That license
  permits commercial adaptation with attribution; it does not establish
  anatomical accuracy.

The GLBs load and provide useful regional muscle context, but their provenance
and merged mesh boundaries fail STRIVE's requirements for independent male and
female musculature, individual selection, and expert verification.

## Visual assessment and recommendation

In the mobile-sized local viewer, the male source reads as a muscular anatomy
sculpture, but exposes a skull and skeletal structures rather than a lifelike
human face and continuous muscular surface. The female source has a much
slimmer, less developed appearance and does not provide enough independently
authored muscle coverage to meet the requested muscular female model. The two
appearances cannot be made equivalent by lighting alone. The anatomy viewer
uses stronger non-metallic contrast, closer framing, and corrected anterior
and posterior camera directions. These are presentation changes; no mesh has
been enlarged or reshaped to suggest anatomy that the asset does not contain.

**Recommendation: replace both models for the production anatomy experience.**
Keep the current licensed GLBs as provisional development references until a
complete male/female asset set is selected. The reviewed open alternatives
below each have a material gap in female coverage or redistribution terms. A
commercial provider is a possible route only after STRIVE receives written
rights to integrate and redistribute the required meshes, plus a documented
review record. Avoid shipping one detailed male model beside an incomplete
female model as if they met the same quality bar.

## Separately meshed open references

| Source | Mesh and body coverage | License and review evidence | Fit for STRIVE |
|---|---|---|---|
| [Z-Anatomy models](https://github.com/Z-Anatomy/Models-of-human-anatomy) | Layered anatomical structures with separately addressable parts; commonly used as an adult male anatomy atlas. | Model archive states CC BY-SA 4.0. The source derives from BodyParts3D. No named STRIVE-specific clinical review record is supplied. | Stronger male mesh separation, but it is not a complete independent female model. Share-alike obligations need review before redistribution. |
| [Human Atlas](https://github.com/slorksmo/Human-Atlas) | 2,234 BodyParts3D male source meshes and a separate female reference assembly. Its attribution states the female HRA model has very limited native muscle coverage; 76 lower-limb muscles from a separate Visible Human female donor are added. It explicitly says there is no female upper-limb muscle source. | BodyParts3D and the cited Visible Human female lower-limb dataset are CC BY 4.0. The lower-limb work has a peer-reviewed [*Scientific Data* paper](https://doi.org/10.1038/s41597-022-01905-2), but the repository does not document a full-body expert sign-off. | Better individual male structures and some female leg muscles, but incomplete female muscle coverage and donor-mixed anatomy prevent it meeting the complete STRIVE requirement. |
| [Live Anatomy Atlas](https://github.com/musi27/live-anatomy-atlas) | 2,733 structures from Z-Anatomy, split into layers and regions. The repository describes a surgical exam revision atlas. | Core model CC BY-SA 4.0; its credits also identify included non-commercial kidney and inner-ear assets. Code is GPL-3.0-or-later. | More detail than the current groups, but not a ready-to-redistribute complete male/female set; commercial use would require removing or replacing non-commercial assets and handling share-alike terms. |
| [Complete Anatomy](https://www.3d4medical.com/) / [Visible Body](https://www.visiblebody.com/) | Commercial anatomy education platforms to evaluate for a licensed asset partnership. | No mesh export, embedding, or redistribution license was obtained in this review. | Potential route to expert-reviewed content only after the provider confirms the model's review process and grants STRIVE written integration rights. |

The open-source findings above come from each project's own README and asset
attribution files. Mesh count and a research publication are not equivalent to
expert review of every mesh. The app should not claim medical-grade accuracy
until qualified reviewers sign off on the shipped male and female assets.

## 3D demonstration added

The exercise catalog has no licensed animation clips. STRIVE therefore has one
anatomy-based movement preview for the dumbbell curl: it moves the bundled
forearm, hand, and bone meshes through a controlled elbow-flexion and return
cycle for the selected male or female model. The viewer now keeps the whole
figure in frame on a phone-sized layout and places view controls below the
canvas. Camera presets use the source model's anterior/posterior orientation.
The upper-arm mesh is still a combined regional group, and the preview has no
dumbbell asset, independent biceps boundary, or muscle-shape deformation. It
remains an illustrative unloaded preview, not a reviewed dumbbell-curl
animation. Other exercises continue to require their own verified animation
assets.

Both anatomy scenes were viewed in the local mobile-sized preview. The male
reads as a muscular anatomy sculpture; the female remains visibly slimmer and
does not meet the same muscular-coverage target. The curl scene loaded and
exposed the phase and camera controls. A production build passed after the
viewer updates. Screenshot capture pauses animation/timers, so a moving curl
frame was not manually verified; qualified anatomy and exercise-technique
review also remains outstanding.
