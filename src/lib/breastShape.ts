import * as THREE from 'three';

/**
 * Reshape a female breast soft-tissue mesh so it matches the reference anatomy display:
 * a broad, flattened pad that follows the pectoral region from near the sternum to the
 * anterior axillary line, with a fuller lower curve, a gentle upper slope toward the
 * armpit and a restrained projection above the pectoralis major.
 *
 * The study contour meshes (CC BY-SA 4.0) sit in model space with these bounds per side:
 *   |x| 0.006..0.142, y 1.186..1.344, z 0.050..0.176
 * The pectoralis major covers |x| 0.003..0.187, y 1.182..1.413, z 0.001..0.133.
 * The transform keeps the mesh on the chest wall and keeps the same coordinates as the
 * muscle meshes, so the layer can be skinned or aligned with them.
 */
export function shapeBreastGeometry(geometry: THREE.BufferGeometry): void {
  const position = geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
  if (!position) return;
  const X_MEDIAL = 0.006;
  const Y_BOTTOM = 1.186;
  const Z_BACK = 0.05;
  const Z_FRONT = 0.072; // front face after shaping: about 1.7 cm in front of the sternocostal pectoralis (z 0.133)
  const WIDTH_SCALE = 1.14; // reach the anterior axillary line
  const HEIGHT_SCALE = 1.22; // top edge toward the clavicle
  const DEPTH_SCALE = 0.62; // flattened profile, like the reference pads
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const side = x < 0 ? -1 : 1;
    const ax = Math.abs(x);
    const nx = X_MEDIAL + (ax - X_MEDIAL) * WIDTH_SCALE;
    // Upper-outer edge rises toward the axilla, like the reference soft-tissue pad.
    const outer = THREE.MathUtils.clamp((ax - 0.06) / 0.085, 0, 1);
    const upper = THREE.MathUtils.clamp((y - 1.25) / 0.095, 0, 1);
    const ny = Y_BOTTOM + (y - Y_BOTTOM) * HEIGHT_SCALE + 0.02 * outer * upper;
    // Lower-inner region keeps the most projection; upper-outer region flattens toward the armpit.
    const taper = 1 - 0.3 * outer * upper;
    const nz = Z_BACK + (z - Z_BACK) * DEPTH_SCALE * taper;
    position.setXYZ(i, side * nx, ny, nz);
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
}
