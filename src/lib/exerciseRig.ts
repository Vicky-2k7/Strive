import * as THREE from 'three';
import { detailedPartInfoByName, type DetailedPartInfo } from './detailedAnatomy';
import { shapeBreastGeometry } from './breastShape';

export type V3 = [number, number, number];
/** Joint rotations in degrees (XYZ Euler, model axes: +x is the model's left, +y up, +z front). `rootPos` offsets the pelvis in metres. */
export type RigPose = Partial<Record<string, V3>> & { rootPos?: V3 };

type Side = 'L' | 'R';

interface BoneDef {
  name: string;
  parent: string | null;
  anchor: string;
  segment: [string, string];
  radius: number;
  side?: Side;
}

function baseAnchors(gender: 'male' | 'female'): Record<string, V3> {
  const shoulderX = gender === 'male' ? 0.19 : 0.17;
  const shoulderY = 1.4;
  const elbowX = gender === 'male' ? 0.305 : 0.283;
  const elbowY = gender === 'male' ? 1.135 : 1.14;
  const wristX = gender === 'male' ? 0.37 : 0.36;
  const wristY = gender === 'male' ? 0.915 : 0.925;
  const handX = gender === 'male' ? 0.435 : 0.43;
  const handY = gender === 'male' ? 0.8 : 0.81;
  const hipX = gender === 'male' ? 0.095 : 0.1;
  const left: Record<string, V3> = {
    pelvis: [0, 0.95, -0.01],
    waist: [0, 1.06, -0.005],
    chest: [0, 1.27, -0.045],
    neck: [0, 1.455, -0.02],
    head: [0, 1.56, 0],
    headTop: [0, 1.7, 0.02],
    shoulderL: [shoulderX, shoulderY, 0],
    elbowL: [elbowX, elbowY, 0],
    wristL: [wristX, wristY, 0.02],
    handL: [handX, handY, 0.1],
    hipL: [hipX, 0.905, 0],
    kneeL: [0.105, 0.455, 0],
    ankleL: [0.105, 0.075, 0],
    toeL: [0.14, 0.02, 0.17],
  };
  const out: Record<string, V3> = { ...left };
  for (const [key, value] of Object.entries(left)) {
    if (key.endsWith('L')) {
      out[`${key.slice(0, -1)}R`] = [-value[0], value[1], value[2]];
    }
  }
  return out;
}

const ANCHORS: Record<'male' | 'female', Record<string, V3>> = {
  male: baseAnchors('male'),
  female: baseAnchors('female'),
};

export const RIG_BONES: BoneDef[] = [
  { name: 'root', parent: null, anchor: 'pelvis', segment: ['pelvis', 'waist'], radius: 0.125 },
  { name: 'spine', parent: 'root', anchor: 'waist', segment: ['waist', 'chest'], radius: 0.115 },
  { name: 'chest', parent: 'spine', anchor: 'chest', segment: ['chest', 'neck'], radius: 0.155 },
  { name: 'neck', parent: 'chest', anchor: 'neck', segment: ['neck', 'head'], radius: 0.05 },
  { name: 'head', parent: 'neck', anchor: 'head', segment: ['head', 'headTop'], radius: 0.105 },
  { name: 'upperArmL', parent: 'chest', anchor: 'shoulderL', segment: ['shoulderL', 'elbowL'], radius: 0.052, side: 'L' },
  { name: 'forearmL', parent: 'upperArmL', anchor: 'elbowL', segment: ['elbowL', 'wristL'], radius: 0.042, side: 'L' },
  { name: 'handL', parent: 'forearmL', anchor: 'wristL', segment: ['wristL', 'handL'], radius: 0.05, side: 'L' },
  { name: 'upperArmR', parent: 'chest', anchor: 'shoulderR', segment: ['shoulderR', 'elbowR'], radius: 0.052, side: 'R' },
  { name: 'forearmR', parent: 'upperArmR', anchor: 'elbowR', segment: ['elbowR', 'wristR'], radius: 0.042, side: 'R' },
  { name: 'handR', parent: 'forearmR', anchor: 'wristR', segment: ['wristR', 'handR'], radius: 0.05, side: 'R' },
  { name: 'thighL', parent: 'root', anchor: 'hipL', segment: ['hipL', 'kneeL'], radius: 0.085, side: 'L' },
  { name: 'shinL', parent: 'thighL', anchor: 'kneeL', segment: ['kneeL', 'ankleL'], radius: 0.058, side: 'L' },
  { name: 'footL', parent: 'shinL', anchor: 'ankleL', segment: ['ankleL', 'toeL'], radius: 0.042, side: 'L' },
  { name: 'thighR', parent: 'root', anchor: 'hipR', segment: ['hipR', 'kneeR'], radius: 0.085, side: 'R' },
  { name: 'shinR', parent: 'thighR', anchor: 'kneeR', segment: ['kneeR', 'ankleR'], radius: 0.058, side: 'R' },
  { name: 'footR', parent: 'shinR', anchor: 'ankleR', segment: ['ankleR', 'toeR'], radius: 0.042, side: 'R' },
];

export interface RigMesh {
  mesh: THREE.SkinnedMesh;
  info: DetailedPartInfo | null;
  base: Float32Array;
  centroid: THREE.Vector3;
  axis: THREE.Vector3;
}

export interface RigMaterials {
  inactive: THREE.MeshStandardMaterial;
  primary: THREE.MeshStandardMaterial;
  secondary: THREE.MeshStandardMaterial;
  stabilizer: THREE.MeshStandardMaterial;
  bone: THREE.MeshStandardMaterial;
  softTissue: THREE.MeshStandardMaterial;
}

export const RIG_COLORS = {
  inactive: '#5f6a73',
  primary: '#f27a2c',
  secondary: '#e5b23f',
  stabilizer: '#4c8f8a',
  bone: '#d8d2c2',
  softTissue: '#c9a36b',
} as const;

function makeMaterials(): RigMaterials {
  return {
    inactive: new THREE.MeshStandardMaterial({ color: RIG_COLORS.inactive, roughness: 0.82, metalness: 0 }),
    primary: new THREE.MeshStandardMaterial({ color: RIG_COLORS.primary, emissive: '#b8430a', emissiveIntensity: 0.45, roughness: 0.62, metalness: 0 }),
    secondary: new THREE.MeshStandardMaterial({ color: RIG_COLORS.secondary, emissive: '#9b6a0c', emissiveIntensity: 0.35, roughness: 0.66, metalness: 0 }),
    stabilizer: new THREE.MeshStandardMaterial({ color: RIG_COLORS.stabilizer, emissive: '#1c4a46', emissiveIntensity: 0.25, roughness: 0.8, metalness: 0 }),
    bone: new THREE.MeshStandardMaterial({ color: RIG_COLORS.bone, roughness: 0.72, metalness: 0, transparent: true, opacity: 0.55, depthWrite: false }),
    softTissue: new THREE.MeshStandardMaterial({ color: RIG_COLORS.softTissue, roughness: 0.9, metalness: 0, transparent: true, opacity: 0.94 }),
  };
}

export class ExerciseRig {
  readonly group = new THREE.Group();
  readonly bones = new Map<string, THREE.Bone>();
  readonly skeleton: THREE.Skeleton;
  readonly muscles: RigMesh[] = [];
  readonly boneMeshes: RigMesh[] = [];
  readonly materials: RigMaterials = makeMaterials();
  private readonly anchors: Record<string, V3>;
  private readonly pelvis: V3;
  private contracting: RigMesh[] = [];
  private euler = new THREE.Euler();
  private lastNormals = 0;

  // Soft-tissue layer (female study breast meshes). It follows the chest bone and adds a
  // small damped-spring lag for gravity and chest acceleration. It is not muscle and is
  // never highlighted as a contracting muscle.
  readonly softTissue: THREE.Mesh[] = [];
  private softRoot: THREE.Group | null = null;
  private softVisible = true;
  private softSupport = true;
  private softOffset = new THREE.Vector3();
  private softVelocity = new THREE.Vector3();
  private softPrevPos = new THREE.Vector3();
  private softPrevVel = new THREE.Vector3();
  private softHasPrev = false;
  private softQ = new THREE.Quaternion();
  private tmpV = new THREE.Vector3();

  constructor(gender: 'male' | 'female', muscleScene: THREE.Object3D, skeletonScene: THREE.Object3D, softScene?: THREE.Object3D | null) {
    this.anchors = ANCHORS[gender];
    this.pelvis = this.anchors.pelvis;

    for (const def of RIG_BONES) {
      const bone = new THREE.Bone();
      bone.name = def.name;
      const at = this.anchors[def.anchor];
      const parentAt = def.parent ? this.anchors[RIG_BONES.find((b) => b.name === def.parent)!.anchor] : ([0, 0, 0] as V3);
      bone.position.set(at[0] - parentAt[0], at[1] - parentAt[1], at[2] - parentAt[2]);
      this.bones.set(def.name, bone);
      if (def.parent) this.bones.get(def.parent)!.add(bone);
      else this.group.add(bone);
    }
    this.group.updateMatrixWorld(true);
    const ordered = RIG_BONES.map((def) => this.bones.get(def.name)!);
    this.skeleton = new THREE.Skeleton(ordered);

    const segments = RIG_BONES.map((def) => {
      const [a, b] = def.segment.map((key) => this.anchors[key]);
      return { a, b, radius: def.radius, side: def.side };
    });

    muscleScene.updateMatrixWorld(true);
    muscleScene.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (!mesh.isMesh) return;
      const info = detailedPartInfoByName(mesh.name);
      const skinned = this.skinMesh(mesh, segments, 'per-vertex');
      if (!skinned) return;
      this.muscles.push({ ...skinned, info });
      this.group.add(skinned.mesh);
    });

    skeletonScene.updateMatrixWorld(true);
    skeletonScene.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (!mesh.isMesh) return;
      // Per-vertex skinning keeps every bone inside the muscle envelope when joints bend.
      // Rigid single-bone binding made long bones and the pelvis swing out of the limbs.
      const skinned = this.skinMesh(mesh, segments, 'per-vertex');
      if (!skinned) return;
      this.group.add(skinned.mesh);
      skinned.mesh.material = this.materials.bone;
      skinned.mesh.visible = false;
      this.boneMeshes.push({ ...skinned, info: null });
    });

    if (gender === 'female' && softScene) {
      const chestBone = this.bones.get('chest')!;
      const chestAt = this.anchors.chest;
      this.softRoot = new THREE.Group();
      // The chest bone sits at the chest anchor in model space at rest. Shift the group
      // back so the meshes keep their exported model-space coordinates.
      this.softRoot.position.set(-chestAt[0], -chestAt[1], -chestAt[2]);
      chestBone.add(this.softRoot);
      softScene.updateMatrixWorld(true);
      softScene.traverse((node) => {
        const mesh = node as THREE.Mesh;
        if (!mesh.isMesh) return;
        const geometry = mesh.geometry.clone();
        shapeBreastGeometry(geometry);
        const clone = new THREE.Mesh(geometry, this.materials.softTissue);
        clone.name = mesh.name;
        clone.frustumCulled = false;
        clone.renderOrder = 2;
        this.softRoot!.add(clone);
        this.softTissue.push(clone);
      });
    }

    this.setHighlight([], [], []);
    this.setPose({});
  }

  get hasSoftTissue(): boolean {
    return this.softTissue.length > 0;
  }

  setSoftTissueVisible(visible: boolean): void {
    this.softVisible = visible;
    for (const mesh of this.softTissue) mesh.visible = visible;
  }

  /** `supported` = sports-bra level support (reduces motion). This is a simple educational factor. */
  setSoftTissueSupport(supported: boolean): void {
    this.softSupport = supported;
  }

  /**
   * Advances the soft-tissue layer. Call after `setPose` each frame.
   * The displacement is a damped spring driven by gravity in the chest frame and chest
   * acceleration. It is an educational approximation, not a validated tissue simulation.
   */
  updateSoftTissue(dt: number): void {
    if (!this.softRoot || this.softTissue.length === 0) return;
    const chest = this.bones.get('chest')!;
    const m = chest.matrixWorld.elements;
    this.softQ.setFromRotationMatrix(chest.matrixWorld);
    const step = THREE.MathUtils.clamp(dt, 0.001, 0.05);
    if (!this.softHasPrev) {
      this.softPrevPos.set(m[12], m[13], m[14]);
      this.softHasPrev = true;
    }
    // Chest velocity and acceleration in world space (m/s, m/s^2).
    const vx = (m[12] - this.softPrevPos.x) / step;
    const vy = (m[13] - this.softPrevPos.y) / step;
    const vz = (m[14] - this.softPrevPos.z) / step;
    const ax = THREE.MathUtils.clamp((vx - this.softPrevVel.x) / step, -30, 30);
    const ay = THREE.MathUtils.clamp((vy - this.softPrevVel.y) / step, -30, 30);
    const az = THREE.MathUtils.clamp((vz - this.softPrevVel.z) / step, -30, 30);
    this.softPrevPos.set(m[12], m[13], m[14]);
    this.softPrevVel.set(vx, vy, vz);
    // World-space target: gravity pulls the tissue down; acceleration leaves it behind.
    const amp = this.softSupport ? 0.35 : 1.0;
    this.tmpV.set(-ax * 0.016 * amp, -1 * 0.011 * amp - ay * 0.016 * amp, -az * 0.016 * amp);
    // Convert the offset into chest-bone local space.
    this.tmpV.applyQuaternion(this.softQ.clone().invert());
    const max = 0.03;
    if (this.tmpV.length() > max) this.tmpV.setLength(max);
    // Semi-implicit spring-damper.
    const k = 110; const c = 13;
    this.softVelocity.x += (this.tmpV.x - this.softOffset.x) * k * step - this.softVelocity.x * c * step;
    this.softVelocity.y += (this.tmpV.y - this.softOffset.y) * k * step - this.softVelocity.y * c * step;
    this.softVelocity.z += (this.tmpV.z - this.softOffset.z) * k * step - this.softVelocity.z * c * step;
    this.softOffset.addScaledVector(this.softVelocity, step);
    if (this.softOffset.length() > max) this.softOffset.setLength(max);
    for (const mesh of this.softTissue) mesh.position.copy(this.softOffset);
  }

  private skinMesh(
    source: THREE.Mesh,
    segments: Array<{ a: V3; b: V3; radius: number; side?: Side }>,
    mode: 'per-vertex' | 'rigid',
  ): { mesh: THREE.SkinnedMesh; base: Float32Array; centroid: THREE.Vector3; axis: THREE.Vector3 } | null {
    const geometry = source.geometry as THREE.BufferGeometry;
    const position = geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (!position || position.count === 0) return null;
    const count = position.count;
    const base = new Float32Array(count * 3);
    const skinIndex = new Uint16Array(count * 4);
    const skinWeight = new Float32Array(count * 4);
    const ratio = new Float32Array(segments.length);
    let cx = 0; let cy = 0; let cz = 0;
    let rigidBone = 0;
    let rigidScore = Infinity;

    for (let i = 0; i < count; i += 1) {
      const x = position.getX(i); const y = position.getY(i); const z = position.getZ(i);
      base[i * 3] = x; base[i * 3 + 1] = y; base[i * 3 + 2] = z;
      cx += x; cy += y; cz += z;
      let bestIdx = 0; let secondIdx = 0; let bestScore = -Infinity; let secondScore = -Infinity;
      for (let s = 0; s < segments.length; s += 1) {
        const seg = segments[s];
        if (seg.side === 'L' && x < -0.035) { ratio[s] = Infinity; continue; }
        if (seg.side === 'R' && x > 0.035) { ratio[s] = Infinity; continue; }
        const d = segmentDistance(x, y, z, seg.a, seg.b);
        const r = Math.max(d, 0.004) / seg.radius;
        ratio[s] = r;
        const score = 1 / (r * r * r * r);
        if (score > bestScore) { secondScore = bestScore; secondIdx = bestIdx; bestScore = score; bestIdx = s; }
        else if (score > secondScore) { secondScore = score; secondIdx = s; }
      }
      if (!Number.isFinite(bestScore)) { bestIdx = 0; bestScore = 1; secondIdx = 0; secondScore = 0; }
      if (!Number.isFinite(secondScore)) { secondScore = 0; }
      const total = bestScore + secondScore || 1;
      skinIndex[i * 4] = bestIdx; skinIndex[i * 4 + 1] = secondIdx;
      skinWeight[i * 4] = bestScore / total; skinWeight[i * 4 + 1] = secondScore / total;
      const localBest = ratio[bestIdx] ?? Infinity;
      if (localBest < rigidScore) { rigidScore = localBest; rigidBone = bestIdx; }
    }

    if (mode === 'rigid') {
      for (let i = 0; i < count; i += 1) {
        skinIndex[i * 4] = rigidBone; skinIndex[i * 4 + 1] = 0;
        skinWeight[i * 4] = 1; skinWeight[i * 4 + 1] = 0;
      }
    }

    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4));
    geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4));
    if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();

    const mesh = new THREE.SkinnedMesh(geometry, this.materials.inactive);
    mesh.name = source.name;
    mesh.frustumCulled = false;
    mesh.bind(this.skeleton, new THREE.Matrix4());
    if (mode === 'rigid') mesh.bindMatrix = new THREE.Matrix4();

    const centroid = new THREE.Vector3(cx / count, cy / count, cz / count);
    geometry.computeBoundingBox();
    const box = geometry.boundingBox;
    const size = box ? box.getSize(new THREE.Vector3()) : new THREE.Vector3(1, 0, 0);
    const axis = new THREE.Vector3(0, 1, 0);
    if (size.x >= size.y && size.x >= size.z) axis.set(1, 0, 0);
    else if (size.z > size.y) axis.set(0, 0, 1);
    return { mesh, base, centroid, axis };
  }

  setPose(pose: RigPose): void {
    for (const def of RIG_BONES) {
      const bone = this.bones.get(def.name)!;
      const r = pose[def.name];
      if (r) {
        this.euler.set(THREE.MathUtils.degToRad(r[0]), THREE.MathUtils.degToRad(r[1]), THREE.MathUtils.degToRad(r[2]), 'XYZ');
        bone.quaternion.setFromEuler(this.euler);
      } else {
        bone.quaternion.identity();
      }
    }
    const rp = pose.rootPos ?? [0, 0, 0];
    const root = this.bones.get('root')!;
    root.position.set(this.pelvis[0] + rp[0], this.pelvis[1] + rp[1], this.pelvis[2] + rp[2]);
    this.group.updateMatrixWorld(true);
  }

  setHighlight(primary: string[], secondary: string[], stabilizers: string[]): void {
    const p = new Set(primary); const s = new Set(secondary); const st = new Set(stabilizers);
    const contracting: RigMesh[] = [];
    for (const item of this.muscles) {
      const ids = item.info?.muscleIds ?? [];
      const isPrimary = ids.some((id) => p.has(id));
      const isSecondary = !isPrimary && ids.some((id) => s.has(id));
      const isStabilizer = !isPrimary && !isSecondary && ids.some((id) => st.has(id));
      item.mesh.material = isPrimary ? this.materials.primary : isSecondary ? this.materials.secondary : isStabilizer ? this.materials.stabilizer : this.materials.inactive;
      if (isPrimary || isSecondary) contracting.push(item);
    }
    this.contracting = contracting;
  }

  setMusclesVisible(visible: boolean): void {
    for (const item of this.muscles) item.mesh.visible = visible;
  }

  setSkeletonVisible(visible: boolean): void {
    for (const item of this.boneMeshes) item.mesh.visible = visible;
  }

  setBoneOpacity(opacity: number): void {
    this.materials.bone.opacity = THREE.MathUtils.clamp(opacity, 0.12, 0.95);
  }

  /** Primary isolation mode: fade muscles that are not primary, secondary or stabilisers. */
  setIsolation(on: boolean): void {
    const mat = this.materials.inactive;
    mat.transparent = on;
    mat.opacity = on ? 0.16 : 1;
    mat.depthWrite = !on;
    mat.needsUpdate = true;
    this.materials.softTissue.opacity = on ? 0.28 : 0.9;
  }

  /** Bulges the working muscles. `amount` is 0..1. */
  setContraction(amount: number, now: number): void {
    const a = THREE.MathUtils.clamp(amount, 0, 1);
    if (a <= 0.001 && this.contracting.every((m) => m.mesh.userData.relaxed !== false)) return;
    const refreshNormals = now - this.lastNormals > 70;
    if (refreshNormals) this.lastNormals = now;
    for (const item of this.contracting) {
      item.mesh.userData.relaxed = a <= 0.001;
      const positions = item.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      const { base, centroid, axis } = item;
      const along = 1 - 0.09 * a;
      const across = 1 + 0.13 * a;
      for (let i = 0; i < positions.count; i += 1) {
        const dx = base[i * 3] - centroid.x; const dy = base[i * 3 + 1] - centroid.y; const dz = base[i * 3 + 2] - centroid.z;
        const d = dx * axis.x + dy * axis.y + dz * axis.z;
        const px = dx - axis.x * d; const py = dy - axis.y * d; const pz = dz - axis.z * d;
        positions.setXYZ(i, centroid.x + axis.x * d * along + px * across, centroid.y + axis.y * d * along + py * across, centroid.z + axis.z * d * along + pz * across);
      }
      positions.needsUpdate = true;
      if (refreshNormals) item.mesh.geometry.computeVertexNormals();
    }
  }

  setEffortGlow(effort: number): void {
    this.materials.primary.emissiveIntensity = 0.3 + effort * 0.55;
    this.materials.secondary.emissiveIntensity = 0.22 + effort * 0.35;
  }

  boneWorld(name: string, out = new THREE.Vector3()): THREE.Vector3 {
    return this.bones.get(name)!.getWorldPosition(out);
  }

  dispose(): void {
    for (const item of [...this.muscles, ...this.boneMeshes]) {
      item.mesh.geometry?.dispose();
    }
    for (const mesh of this.softTissue) mesh.geometry?.dispose();
    this.softRoot?.removeFromParent();
    for (const material of Object.values(this.materials)) material.dispose();
    this.skeleton.dispose();
  }
}

function segmentDistance(x: number, y: number, z: number, a: V3, b: V3): number {
  const abx = b[0] - a[0]; const aby = b[1] - a[1]; const abz = b[2] - a[2];
  const apx = x - a[0]; const apy = y - a[1]; const apz = z - a[2];
  const len = abx * abx + aby * aby + abz * abz;
  let t = len > 0 ? (apx * abx + apy * aby + apz * abz) / len : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const dx = apx - abx * t; const dy = apy - aby * t; const dz = apz - abz * t;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}
