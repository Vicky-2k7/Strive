import * as THREE from 'three';
import type { Equipment, Pattern } from '../types';
import type { ExerciseRig } from './exerciseRig';
import type { MotionSpec } from '../data/exerciseMotions';

const steel = () => new THREE.MeshStandardMaterial({ color: '#aab1b8', roughness: 0.38, metalness: 0.72 });
const rubber = () => new THREE.MeshStandardMaterial({ color: '#23272b', roughness: 0.86, metalness: 0.02 });
const pad = () => new THREE.MeshStandardMaterial({ color: '#2c3b33', roughness: 0.78, metalness: 0 });
const frame = () => new THREE.MeshStandardMaterial({ color: '#3b4248', roughness: 0.6, metalness: 0.35 });
const cableMat = () => new THREE.MeshStandardMaterial({ color: '#d5dde3', roughness: 0.5, metalness: 0.4 });
const up = new THREE.Vector3(0, 1, 0);
const unitCylinder = new THREE.CylinderGeometry(1, 1, 1, 14);

function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, pos?: [number, number, number], rot?: [number, number, number]): THREE.Mesh {
  const m = new THREE.Mesh(geometry, material);
  if (pos) m.position.set(...pos);
  if (rot) m.rotation.set(...rot);
  return m;
}

function setSegment(target: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, radius: number): void {
  const dir = b.clone().sub(a);
  const len = Math.max(dir.length(), 0.001);
  target.position.copy(a).addScaledVector(dir, 0.5);
  target.scale.set(radius, len, radius);
  target.quaternion.setFromUnitVectors(up, dir.normalize());
}

function makeDumbbell(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(unitCylinder, steel(), [0, 0, 0], [0, 0, Math.PI / 2]));
  g.children[0].scale.set(0.011, 0.17, 0.011);
  for (const side of [-1, 1]) {
    g.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.035, 20), rubber(), [side * 0.095, 0, 0], [0, 0, Math.PI / 2]));
    g.add(mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.014, 12), steel(), [side * 0.07, 0, 0], [0, 0, Math.PI / 2]));
  }
  return g;
}

function makeBarbell(ez = false): THREE.Group {
  const g = new THREE.Group();
  const bar = mesh(unitCylinder, steel(), [0, 0, 0], [0, 0, Math.PI / 2]);
  bar.scale.set(0.014, 1.5, 0.014);
  g.add(bar);
  if (ez) {
    for (const side of [-1, 1]) {
      const grip = mesh(unitCylinder, steel(), [side * 0.38, 0, 0], [0, 0, Math.PI / 2]);
      grip.scale.set(0.016, 0.2, 0.016);
      g.add(grip);
    }
  }
  for (const side of [-1, 1]) {
    g.add(mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.03, 26), rubber(), [side * 0.6, 0, 0], [0, 0, Math.PI / 2]));
    g.add(mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 22), rubber(), [side * 0.565, 0, 0], [0, 0, Math.PI / 2]));
    g.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 14), steel(), [side * 0.68, 0, 0], [0, 0, Math.PI / 2]));
  }
  return g;
}

function makeBench(): THREE.Group {
  const g = new THREE.Group();
  const cushion = mesh(new THREE.BoxGeometry(1, 1, 1), pad());
  g.add(cushion);
  const rail = mesh(new THREE.BoxGeometry(1, 1, 1), frame(), [0, -0.09, 0]);
  g.add(rail);
  const legA = mesh(new THREE.BoxGeometry(0.05, 1, 0.05), frame());
  const legB = legA.clone();
  g.add(legA, legB);
  g.userData.parts = { cushion, rail, legA, legB };
  return g;
}

function makeKettlebell(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.SphereGeometry(0.11, 22, 16), rubber(), [0, -0.12, 0]));
  g.add(mesh(new THREE.TorusGeometry(0.07, 0.018, 10, 20, Math.PI), steel(), [0, -0.03, 0]));
  return g;
}

function makeStack(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(0.34, 2.0, 0.16), frame(), [0, 1.0, 0]));
  for (let i = 0; i < 6; i += 1) {
    g.add(mesh(new THREE.BoxGeometry(0.26, 0.07, 0.3), rubber(), [0, 0.35 + i * 0.11, 0]));
  }
  return g;
}

function makeSled(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(0.62, 0.5, 0.5), frame(), [0, 0.38, 0]));
  for (const side of [-1, 1]) {
    g.add(mesh(new THREE.BoxGeometry(0.06, 0.08, 0.9), steel(), [side * 0.26, 0.04, 0]));
  }
  for (const side of [-1, 1]) {
    g.add(mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.04, 18), rubber(), [side * 0.34, 0.32, 0], [0, 0, Math.PI / 2]));
  }
  return g;
}

function makePlate(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.035, 24), rubber(), [0, 0, 0], [Math.PI / 2, 0, 0]));
  return g;
}

/** Procedural equipment placed from the rig's live joint positions. */
export class ExerciseProps {
  readonly group = new THREE.Group();
  private readonly updaters: Array<() => void> = [];
  rig: ExerciseRig | null = null;
  private readonly owned: Array<THREE.BufferGeometry | THREE.Material> = [];

  add(updater: () => void): void {
    this.updaters.push(updater);
  }

  track<T extends THREE.BufferGeometry | THREE.Material>(item: T): T {
    this.owned.push(item);
    return item;
  }

  update(rig: ExerciseRig): void {
    this.rig = rig;
    for (const fn of this.updaters) fn();
  }

  dispose(): void {
    for (const item of this.owned) item.dispose();
    this.owned.length = 0;
  }
}

export function createProps(equipment: Equipment[], pattern: Pattern, motion: MotionSpec, exerciseId?: string): ExerciseProps {
  const props = new ExerciseProps();
  const has = (item: Equipment) => equipment.includes(item);
  const hasBar = has('barbell') || has('ez-bar') || has('smith');
  const floorPattern = pattern === 'sled_push' || pattern === 'sled_pull';

  const handL = new THREE.Vector3();
  const handR = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const chest = new THREE.Vector3();
  const pelvis = new THREE.Vector3();
  const kneeL = new THREE.Vector3();
  const kneeR = new THREE.Vector3();
  const ankleL = new THREE.Vector3();
  const footR = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const tmp = new THREE.Vector3();
  const barAxis = new THREE.Vector3(1, 0, 0);
  // Single-hand cable attachments: the cable must run to the hand that holds it, not to the midpoint of both hands.
  const singleHandCable: Record<string, 'L' | 'R'> = { single_arm_pushdown: 'R', single_arm_cable_row: 'L', bayesian_curl: 'L', high_cable_curl: 'R', cable_lateral_raise: 'R' };
  const ankleCable = exerciseId === 'cable_hip_abduction' || exerciseId === 'cable_hip_adduction';
  const kickbackCable = exerciseId === 'cable_kickback';
  const singleDumbbell = exerciseId === 'suitcase_carry';
  const kneeBand = exerciseId === 'banded_lateral_walk' || exerciseId === 'clamshell';

  const refresh = (rig: ExerciseRig) => {
    rig.boneWorld('handL', handL);
    rig.boneWorld('handR', handR);
    mid.copy(handL).add(handR).multiplyScalar(0.5);
    rig.boneWorld('chest', chest);
    rig.boneWorld('root', pelvis);
  };

  if (hasBar) {
    const bar = makeBarbell(has('ez-bar') && !has('barbell'));
    props.group.add(bar);
    const anchor = motion.anchor;
    props.add(() => {
      const rig = props.rig;
      if (!rig) return;
      refresh(rig);
      if (anchor === 'back') {
        rig.bones.get('chest')!.getWorldQuaternion(q);
        tmp.set(0, 0.16, -0.1).applyQuaternion(q);
        bar.position.copy(chest).add(tmp);
        bar.quaternion.copy(q);
      } else if (anchor === 'hips') {
        rig.bones.get('root')!.getWorldQuaternion(q);
        tmp.set(0, 0.14, 0.02).applyQuaternion(q);
        bar.position.copy(pelvis).add(tmp);
        bar.quaternion.copy(q);
      } else {
        // Hand-held bar: sit at the midpoint and run the bar through both hands so the grip stays on the bar.
        bar.position.copy(mid);
        tmp.copy(handR).sub(handL);
        if (tmp.lengthSq() > 1e-6) {
          tmp.normalize();
          bar.quaternion.setFromUnitVectors(barAxis, tmp);
        } else {
          bar.quaternion.identity();
        }
      }
    });
  } else if (has('dumbbell')) {
    const dl = makeDumbbell(); const dr = makeDumbbell();
    props.group.add(dl, dr);
    props.add(() => {
      const rig = props.rig;
      if (!rig) return;
      refresh(rig);
      // One-hand carries hold a single dumbbell in the working right hand.
      dl.visible = !singleDumbbell;
      dl.position.copy(handL);
      dr.position.copy(handR);
      // The dumbbell handle follows each hand's rotation in every exercise, so curls, presses,
      // hammer curls and raises keep the handle inside the grip instead of floating in world axes.
      rig.bones.get('handL')!.getWorldQuaternion(dl.quaternion);
      rig.bones.get('handR')!.getWorldQuaternion(dr.quaternion);
    });
  } else if (has('kettlebell')) {
    const bell = makeKettlebell();
    props.group.add(bell);
    props.add(() => {
      const rig = props.rig;
      if (!rig) return;
      refresh(rig);
      bell.position.copy(mid);
    });
  } else if (has('plates') && !has('dumbbell')) {
    const plate = makePlate();
    props.group.add(plate);
    props.add(() => {
      const rig = props.rig;
      if (!rig) return;
      refresh(rig);
      plate.position.copy(mid);
    });
  }

  const stack = has('cable') || has('machine') || has('leg-press');
  if (stack && pattern === 'cable_fly' && has('cable')) {
    // Cable fly variations: two columns (one per hand), two connected cables and a pulley height per variation.
    // Cable crossover and high-to-low use high pulleys; low-to-high uses low pulleys.
    const pulleyY = exerciseId === 'low_to_high_fly' ? 0.3 : 1.92;
    const leftColumn = makeStack();
    const rightColumn = makeStack();
    const cableL = mesh(unitCylinder, cableMat());
    const cableR = mesh(unitCylinder, cableMat());
    const pulleyGeom = new THREE.CylinderGeometry(0.055, 0.055, 0.05, 18);
    const pulleyL = mesh(pulleyGeom, steel());
    const pulleyR = mesh(pulleyGeom, steel());
    pulleyL.rotation.x = Math.PI / 2;
    pulleyR.rotation.x = Math.PI / 2;
    props.track(pulleyGeom);
    props.group.add(leftColumn, rightColumn, cableL, cableR, pulleyL, pulleyR);
    props.add(() => {
      const rig = props.rig;
      if (!rig) return;
      refresh(rig);
      const z = mid.z + 0.45;
      leftColumn.position.set(-1.12, 0, z);
      rightColumn.position.set(1.12, 0, z);
      // Pulleys sit on the inner face of each column, in front of the weight stack, so each cable stays visible.
      const pl = new THREE.Vector3(-0.92, pulleyY, z + 0.08);
      const pr = new THREE.Vector3(0.92, pulleyY, z + 0.08);
      pulleyL.position.copy(pl);
      pulleyR.position.copy(pr);
      // Connect each hand to the pulley on its own side so the two cables do not cross over the body.
      const [leftHand, rightHand] = handL.x <= handR.x ? [handL, handR] : [handR, handL];
      setSegment(cableL, leftHand, pl, 0.008);
      setSegment(cableR, rightHand, pr, 0.008);
    });
  } else if (stack) {
    const column = makeStack();
    props.group.add(column);
    const cable = mesh(unitCylinder, cableMat());
    props.track(cable.geometry);
    if (has('cable') || floorPattern) props.group.add(cable);
    props.add(() => {
      const rig = props.rig;
      if (!rig) return;
      refresh(rig);
      if (ankleCable) {
        // Ankle cuff: low pulley beside the working leg and the cable tied to the ankle.
        rig.boneWorld('footL', ankleL);
        column.position.set(-0.85, 0, ankleL.z + 0.35);
        const pulley = tmp.set(-0.62, 0.24, ankleL.z + 0.3);
        setSegment(cable, ankleL, pulley, 0.008);
        return;
      }
      if (kickbackCable) {
        // Cable kickback: the strap sits on the working right ankle and runs back to a low pulley behind the body.
        rig.boneWorld('footR', footR);
        column.position.set(-0.85, 0, pelvis.z - 0.55);
        const pulley = tmp.set(-0.62, 0.22, pelvis.z - 0.42);
        setSegment(cable, footR, pulley, 0.008);
        return;
      }
      // With a side camera the column sits on the far side (-x) so it never blocks the figure.
      const baseSide = pattern === 'row_cable' ? 1 : pattern === 'face_pull' || pattern === 'pallof' ? -1 : 1;
      const side = motion.camera === 'side' ? -Math.abs(baseSide) : baseSide;
      column.position.set(side * 1.0, 0, mid.z + (pattern === 'pallof' ? 0.15 : pattern === 'row_cable' ? -0.15 : 0.45));
      if (!has('cable')) return;
      const high = ['pushdown', 'pulldown', 'face_pull', 'woodchop', 'straight_arm_pulldown', 'crunch'].includes(pattern) || exerciseId === 'high_cable_curl';
      const low = ['row_cable', 'cable_lateral_raise', 'external_rotation', 'kickback', 'kickback_triceps', 'curl', 'preacher_curl', 'abduction', 'adduction', 'bayesian_curl'].includes(pattern);
      const pulley = new THREE.Vector3(column.position.x, high ? 1.95 : low ? 0.3 : 1.0, column.position.z);
      const single = singleHandCable[exerciseId ?? ''];
      const attached = single === 'L' ? handL : single === 'R' ? handR : mid;
      setSegment(cable, attached, pulley, 0.008);
    });
  }

  if (has('pullup-bar') || pattern === 'pullup') {
    const bar = mesh(unitCylinder, steel(), [0, 0, 0], [0, 0, Math.PI / 2]);
    bar.scale.set(0.02, 1.3, 0.02);
    props.group.add(bar);
    const postGeom = new THREE.BoxGeometry(0.05, 2.6, 0.05);
    props.track(postGeom);
    const postL = mesh(postGeom, frame(), [-0.66, 1.3, 0]);
    const postR = mesh(postGeom, frame(), [0.66, 1.3, 0]);
    props.group.add(postL, postR);
    props.add(() => {
      const rig = props.rig;
      if (!rig) return;
      refresh(rig);
      bar.position.set(0, Math.max(handL.y, handR.y) + 0.03, mid.z);
      postL.position.z = mid.z;
      postR.position.z = mid.z;
    });
  }

  if (pattern === 'dip') {
    // Parallel dip bars: one bar under each hand with a support down to the floor.
    const barGeom = unitCylinder.clone();
    const gripGeom = unitCylinder.clone();
    const postGeom = new THREE.BoxGeometry(0.05, 1, 0.05);
    props.track(barGeom);
    props.track(gripGeom);
    props.track(postGeom);
    const dipBars: Array<{ bar: THREE.Mesh; grip: THREE.Mesh; post: THREE.Mesh; side: number }> = [];
    for (const side of [-1, 1]) {
      const bar = mesh(barGeom, steel(), [side * 0.36, 1.2, 0], [Math.PI / 2, 0, 0]);
      bar.scale.set(0.02, 0.95, 0.02);
      const grip = mesh(gripGeom, rubber(), [side * 0.36, 1.22, 0], [Math.PI / 2, 0, 0]);
      grip.scale.set(0.028, 0.18, 0.028);
      const post = mesh(postGeom, frame(), [side * 0.36, 0.6, 0]);
      props.group.add(bar, grip, post);
      dipBars.push({ bar, grip, post, side });
    }
    props.add(() => {
      const rig = props.rig;
      if (!rig) return;
      refresh(rig);
      const topY = Math.max(handL.y, handR.y) + 0.04;
      for (const item of dipBars) {
        item.bar.position.set(item.side * 0.36, topY, mid.z);
        item.grip.position.set(item.side * 0.36, topY + 0.02, mid.z);
        item.post.scale.set(0.05, Math.max(0.1, topY), 0.05);
        item.post.position.set(item.side * 0.36, topY / 2, mid.z);
      }
    });
  }

  if (has('band')) {
    const band = mesh(unitCylinder, new THREE.MeshStandardMaterial({ color: '#3f8f6b', roughness: 0.8 }));
    props.track(band.geometry);
    props.group.add(band);
    props.add(() => {
      const rig = props.rig;
      if (!rig) return;
      refresh(rig);
      if (kneeBand) {
        // Loop band around the legs, just above the knees (lateral walks) or around the thighs (clamshell).
        rig.boneWorld('shinL', kneeL);
        rig.boneWorld('shinR', kneeR);
        setSegment(band, kneeL, kneeR, 0.012);
        return;
      }
      setSegment(band, mid, tmp.set(0.55, 0.08, mid.z + 0.15), 0.012);
    });
  }

  const seatedPatterns = new Set<Pattern>(['pulldown', 'row_cable', 'press_machine', 'leg_extension', 'leg_curl_seated', 'calf_raise_seated', 'wrist_curl', 'reverse_wrist_curl', 'preacher_curl', 'pallof']);
  if (has('bench') || has('machine') || has('leg-press') || motion.surface === 'bench' || seatedPatterns.has(pattern)) {
    const bench = makeBench();
    props.group.add(bench);
    const parts = bench.userData.parts as { cushion: THREE.Mesh; rail: THREE.Mesh; legA: THREE.Mesh; legB: THREE.Mesh };
    props.add(() => {
      const rig = props.rig;
      if (!rig) return;
      refresh(rig);
      const top = Math.min(pelvis.y, chest.y) - 0.07;
      const seated = pelvis.y > 0.35 && Math.abs(pelvis.y - chest.y) > 0.45 && pelvis.z > -0.3 && pelvis.z < 0.35 && Math.abs(pelvis.y - 0.57) < 0.12;
      if (seated) {
        bench.position.set(pelvis.x, top - 0.035, pelvis.z + 0.02);
        parts.cushion.scale.set(0.34, 0.07, 0.4);
        parts.rail.scale.set(0.28, 0.03, 0.32);
        parts.rail.position.set(0, -0.06, 0);
        parts.legA.scale.set(0.045, Math.max(0.05, top - 0.05), 0.045);
        parts.legA.position.set(0, -0.07 - (top - 0.05) / 2, 0.14);
        parts.legB.scale.copy(parts.legA.scale);
        parts.legB.position.set(0, parts.legA.position.y, -0.14);
      } else {
        const length = Math.max(0.9, Math.abs(pelvis.z - chest.z) + 0.95);
        const centerZ = (pelvis.z + chest.z) / 2;
        bench.position.set(pelvis.x, top - 0.035, centerZ);
        parts.cushion.scale.set(0.3, 0.07, length);
        parts.rail.scale.set(0.24, 0.03, length * 0.8);
        parts.rail.position.set(0, -0.06, 0);
        parts.legA.scale.set(0.05, Math.max(0.05, top - 0.07), 0.05);
        parts.legA.position.set(0, -0.07 - (top - 0.07) / 2, 0);
        parts.legB.scale.set(0.05, Math.max(0.05, top - 0.07), 0.05);
        parts.legB.position.set(0, parts.legA.position.y, 0);
      }
    });
  }

  if (floorPattern) {
    const sled = makeSled();
    const strap = mesh(unitCylinder, cableMat());
    props.track(strap.geometry);
    props.group.add(sled, strap);
    props.add(() => {
      const rig = props.rig;
      if (!rig) return;
      refresh(rig);
      // In the push the sled is in front of the figure (+z); in the pull it trails behind (-z).
      const dir = pattern === 'sled_pull' ? -1 : 1;
      const sledZ = mid.z + dir * 0.65;
      sled.position.set(0, 0, sledZ);
      // Strap runs from the hands to the sled handles on the side that faces the figure.
      tmp.set(0, 0.58, sledZ - dir * 0.26);
      setSegment(strap, mid, tmp, 0.009);
    });
  }

  return props;
}
