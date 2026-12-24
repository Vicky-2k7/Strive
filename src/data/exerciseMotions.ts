import type { Pattern } from '../types';
import type { RigPose, V3 } from '../lib/exerciseRig';

export type PropAnchor = 'hands' | 'back' | 'hips' | 'none';
export type CameraHint = 'front' | 'quarter' | 'side' | 'floor' | 'back';

export interface MotionKey {
  t: number;
  pose: RigPose;
  effort: number;
}

export interface MotionSpec {
  /** Seconds for the looped clip. */
  duration: number;
  keys: MotionKey[];
  /** Normalised timing of the four written exercise phases, one more value than phases. */
  phaseProgress: number[];
  camera: CameraHint;
  anchor: PropAnchor;
  /** The figure is on the floor or a bench, so the viewer needs a higher or lower default view. */
  surface?: 'floor' | 'bench' | null;
}

/**
 * All motion data is authored in degrees.
 * Axes follow the reference anatomy study: +x is the model's left, +y is up, +z is the front.
 * A is the contracted or top position. B is the stretched or bottom position.
 */

function bodyRot(rot: V3, pos: V3 = [0, 0, 0]): RigPose {
  return { root: rot, rootPos: pos };
}

function arms(x: number, z: number, elbow: number, opts: { y?: number; hand?: number; elbowY?: number } = {}): RigPose {
  const y = opts.y ?? 0;
  return {
    upperArmL: [x, y, z],
    upperArmR: [x, -y, -z],
    forearmL: [elbow, opts.elbowY ?? 0, 0],
    forearmR: [elbow, -(opts.elbowY ?? 0), 0],
    handL: [opts.hand ?? 0, 0, 0],
    handR: [opts.hand ?? 0, 0, 0],
  };
}

function legs(hip: number, knee: number, abduct = 0, foot = 0): RigPose {
  return {
    thighL: [hip, 0, abduct],
    thighR: [hip, 0, -abduct],
    shinL: [knee, 0, 0],
    shinR: [knee, 0, 0],
    footL: [foot, 0, 0],
    footR: [foot, 0, 0],
  };
}

function torso(spine: number, chest = 0, neck = 0, twist = 0, sideBend = 0): RigPose {
  return {
    spine: [spine, twist, sideBend],
    chest: [chest, twist * 0.5, sideBend * 0.6],
    neck: [neck, 0, 0],
    head: [0, -twist * 0.4, 0],
  };
}

function join(...parts: RigPose[]): RigPose {
  return Object.assign({}, ...parts);
}

function cycle(a: RigPose, b: RigPose, opts: { duration?: number; camera: CameraHint; anchor?: PropAnchor; surface?: MotionSpec['surface']; effortB?: number; start?: 'top' | 'bottom' }): MotionSpec {
  // A is the contracted or top pose. B is the stretched or bottom pose.
  // start 'bottom': opens in B (phase 1 = start, 2 = lift, 3 = top hold, 4 = lower).
  // start 'top': opens in A (phase 1 = top, 2 = lower, 3 = lift, 4 = finish at top).
  const effortB = opts.effortB ?? 0.2;
  const top = opts.start === 'top';
  return {
    duration: opts.duration ?? 4.2,
    camera: opts.camera,
    anchor: opts.anchor ?? 'hands',
    surface: opts.surface ?? null,
    phaseProgress: [0, 0.25, 0.5, 0.75, 1],
    keys: top
      ? [
          { t: 0, pose: a, effort: 0.15 },
          { t: 0.25, pose: a, effort: 0.15 },
          { t: 0.5, pose: b, effort: Math.max(effortB, 0.3) },
          { t: 0.75, pose: a, effort: 1 },
          { t: 1, pose: a, effort: 0.3 },
        ]
      : [
          { t: 0, pose: b, effort: 0.12 },
          { t: 0.25, pose: b, effort: Math.min(0.35, 0.12 + effortB * 0.4) },
          { t: 0.5, pose: a, effort: 1 },
          { t: 0.75, pose: a, effort: 1 },
          { t: 1, pose: b, effort: 0.15 },
        ],
  };
}

function custom(keys: Array<[number, RigPose, number]>, opts: { duration?: number; camera: CameraHint; anchor?: PropAnchor; surface?: MotionSpec['surface'] }): MotionSpec {
  return {
    duration: opts.duration ?? 4.2,
    camera: opts.camera,
    anchor: opts.anchor ?? 'hands',
    surface: opts.surface ?? null,
    phaseProgress: [0, 0.25, 0.5, 0.75, 1],
    keys: keys.map(([t, pose, effort]) => ({ t, pose, effort })),
  };
}

const STAND = join(bodyRot([0, 0, 0]), legs(0, 0, 2), arms(0, -14, -8));
const SEATED_LOWER = join(bodyRot([0, 0, 0], [0, -0.38, 0]), legs(-85, 90, 6, 0));

// Reusable bench and floor body positions.
const SUPINE = bodyRot([-90, 0, 0], [0, -0.42, 0.05]);
const SUPINE_FLOOR = bodyRot([-90, 0, 0], [0, -0.79, 0]);
const PRONE_FLOOR = bodyRot([61, 0, 0], [0, -0.63, 0]);
const PRONE_LOW = bodyRot([72, 0, 0], [0, -0.66, 0]);
const PLANK_LEGS = legs(13, 0, 4, -55);
const PUSHUP_LOW_LEGS = legs(3, 0, 4, -58);
const HINGE_ROW = bodyRot([45, 0, 0], [0, -0.2, -0.06]);
const HINGE_ROW_LEGS = legs(-88, 46, 8, -18);
const KNEEL = bodyRot([0, 0, 0], [0, -0.42, 0]);

export const EXERCISE_MOTIONS: Record<Pattern, MotionSpec> = {
  // ---------------- chest ----------------
  press_flat: cycle(
    join(SUPINE, arms(-88, -8, -6), legs(20, 30, 8, 0), torso(0, 2)),
    join(SUPINE, arms(-34, -8, -96), legs(20, 30, 8, 0), torso(0, 2)),
    { camera: 'quarter', surface: 'bench', duration: 5, start: 'top' },
  ),
  press_incline: cycle(
    join(bodyRot([-64, 0, 0], [0, -0.3, 0.02]), arms(-78, -8, -8), legs(-5, 65, 8, 0), torso(0, 2)),
    join(bodyRot([-64, 0, 0], [0, -0.3, 0.02]), arms(-28, -8, -98), legs(-5, 65, 8, 0), torso(0, 2)),
    { camera: 'quarter', surface: 'bench', duration: 5, start: 'top' },
  ),
  press_decline: cycle(
    join(bodyRot([-108, 0, 0], [0, -0.3, 0.05]), arms(-84, -8, -6), legs(-20, 80, 8, 0), torso(0, 2)),
    join(bodyRot([-108, 0, 0], [0, -0.3, 0.05]), arms(-40, -8, -92), legs(-20, 80, 8, 0), torso(0, 2)),
    { camera: 'quarter', surface: 'bench', duration: 5, start: 'top' },
  ),
  fly: cycle(
    join(SUPINE, arms(-82, 6, -18), legs(20, 30, 8, 0), torso(0, 2)),
    join(SUPINE, arms(-80, 52, -22), legs(20, 30, 8, 0), torso(0, 2)),
    { camera: 'quarter', surface: 'bench', duration: 4.6 },
  ),
  cable_fly: cycle(
    join(bodyRot([0, 0, 0], [0, 0, 0]), torso(6, 0), arms(-78, -22, -24), legs(-6, 8, 5)),
    join(bodyRot([0, 0, 0], [0, 0, 0]), torso(4, 0), arms(-78, 54, -20), legs(-6, 8, 5)),
    { camera: 'quarter', duration: 4.6 },
  ),
  pushup: cycle(
    join(PRONE_FLOOR, arms(-61, 6, -6), PLANK_LEGS, torso(0, 0, -4)),
    join(PRONE_LOW, arms(-30, 8, -80), PUSHUP_LOW_LEGS, torso(0, -4, -4)),
    { camera: 'quarter', surface: 'floor', duration: 4.4, start: 'top' },
  ),
  dip: cycle(
    join(bodyRot([0, 0, 0], [0, 0.24, 0]), arms(4, -10, -6), legs(-24, 70, 4, 10), torso(4)),
    join(bodyRot([0, 0, 0], [0, 0.08, 0]), arms(18, -10, -96), legs(-24, 70, 4, 10), torso(8, 4)),
    { camera: 'quarter', duration: 4.2, start: 'top' },
  ),
  pullover: cycle(
    join(SUPINE, arms(-88, -6, -24), legs(20, 30, 8, 0), torso(0, 2)),
    join(SUPINE, arms(-166, -6, -12), legs(20, 30, 8, 0), torso(0, 0)),
    { camera: 'quarter', surface: 'bench', duration: 4.6 },
  ),

  // ---------------- back ----------------
  pullup: cycle(
    join(bodyRot([0, 0, 0], [0, 0.58, 0]), arms(-54, 24, -128, { hand: -10 }), legs(-14, 32, 3, 12), torso(-4, -2, -6)),
    join(bodyRot([0, 0, 0], [0, 0.4, 0]), arms(-172, 4, -8, { hand: 0 }), legs(-10, 24, 3, 12), torso(0, 0, -8)),
    { camera: 'quarter', duration: 4.6 },
  ),
  pulldown: cycle(
    join(SEATED_LOWER, torso(8, 2), arms(-52, 24, -112, { y: 22 }), legs(-85, 90, 6, 0)),
    join(SEATED_LOWER, torso(2, 0), arms(-162, 12, -10, { y: 0 }), legs(-85, 90, 6, 0)),
    { camera: 'quarter', duration: 4.6 },
  ),
  straight_arm_pulldown: cycle(
    join(STAND, torso(8, 2), arms(-24, -8, -6)),
    join(STAND, torso(4, 0), arms(-156, 4, -6)),
    { camera: 'quarter', duration: 4.4 },
  ),
  row_barbell: cycle(
    join(HINGE_ROW, torso(8, 6), arms(-59, -8, -112), HINGE_ROW_LEGS),
    join(HINGE_ROW, torso(8, 6), arms(-59, -8, -8), HINGE_ROW_LEGS),
    { camera: 'side', duration: 4.4 },
  ),
  row_db: cycle(
    join(HINGE_ROW, torso(6, 4, 0, 6), { upperArmL: [-44, 0, 8], forearmL: [-56, 0, 0], upperArmR: [-60, 0, 8], forearmR: [-112, 0, 0] }, HINGE_ROW_LEGS),
    join(HINGE_ROW, torso(6, 4, 0, 6), { upperArmL: [-44, 0, 8], forearmL: [-56, 0, 0], upperArmR: [-60, 0, 8], forearmR: [-8, 0, 0] }, HINGE_ROW_LEGS),
    { camera: 'quarter', duration: 4.4 },
  ),
  row_cable: cycle(
    join(SEATED_LOWER, torso(10, -4), arms(16, -8, -98), legs(-82, 92, 7, 0)),
    join(SEATED_LOWER, torso(26, 4), arms(-52, -8, -10), legs(-85, 90, 7, 0)),
    { camera: 'quarter', duration: 4.4 },
  ),
  face_pull: cycle(
    join(STAND, torso(2, 0), arms(-96, 44, -108, { y: 40 })),
    join(STAND, torso(2, 0), arms(-104, 40, -14, { y: 10 })),
    { camera: 'quarter', duration: 4.2 },
  ),
  reverse_fly: cycle(
    join(bodyRot([0, 0, 0], [0, -0.03, 0]), torso(46, 8, -14), arms(0, 82, -12), legs(-24, 28, 6)),
    join(bodyRot([0, 0, 0], [0, -0.03, 0]), torso(46, 8, -14), arms(0, -4, -10), legs(-24, 28, 6)),
    { camera: 'quarter', duration: 4.2 },
  ),
  back_extension: cycle(
    join(bodyRot([74, 0, 0], [0, -0.26, 0]), torso(-16, -10, -8), arms(-24, 26, -100), legs(0, 0, 4, 30)),
    join(bodyRot([74, 0, 0], [0, -0.26, 0]), torso(30, 16, 8), arms(-24, 26, -100), legs(0, 0, 4, 30)),
    { camera: 'side', surface: 'bench', duration: 4.8, start: 'top' },
  ),
  deadlift: cycle(
    join(STAND, torso(0, 0), arms(-4, -8, -6), legs(0, 0, 6)),
    join(bodyRot([55, 0, 0], [0, -0.22, -0.1]), torso(10, 8), arms(-73, -8, -6), legs(-98, 52, 8, -22)),
    { camera: 'side', duration: 6, surface: 'floor', start: 'top' },
  ),
  shrug: cycle(
    join(STAND, torso(0, -10), arms(8, -22, -8)),
    join(STAND, torso(0, 4), arms(4, 2, -8)),
    { camera: 'quarter', duration: 3.6 },
  ),
  // ---------------- shoulders ----------------
  press_oh: cycle(
    join(STAND, torso(0, -4), arms(-172, 6, -8), legs(0, 0, 4)),
    join(STAND, torso(2, 2), arms(-56, 20, -118), legs(0, 0, 4)),
    { camera: 'quarter', duration: 5 },
  ),
  press_machine: cycle(
    join(SEATED_LOWER, torso(0, 0), arms(-168, 8, -10), legs(-85, 90, 6, 0)),
    join(SEATED_LOWER, torso(2, 0), arms(-62, 22, -114), legs(-85, 90, 6, 0)),
    { camera: 'quarter', duration: 4.6 },
  ),
  lateral_raise: cycle(
    join(STAND, torso(0, 0), arms(0, 82, -10), legs(0, 0, 4)),
    join(STAND, torso(0, 0), arms(0, -12, -8), legs(0, 0, 4)),
    { camera: 'front', duration: 4.2 },
  ),
  front_raise: cycle(
    join(STAND, torso(0, 0), arms(-86, -8, -8)),
    join(STAND, torso(0, 0), arms(-4, -12, -8)),
    { camera: 'quarter', duration: 4.2 },
  ),
  external_rotation: cycle(
    join(STAND, torso(0, 0), arms(0, -6, -90, { y: 76 })),
    join(STAND, torso(0, 0), arms(0, -6, -90, { y: 0 })),
    { camera: 'front', duration: 3.8 },
  ),
  wall_slide: cycle(
    join(STAND, torso(0, -4), arms(-150, 10, -14), legs(0, 0, 2)),
    join(STAND, torso(2, 0), arms(-70, 26, -96), legs(0, 0, 2)),
    { camera: 'quarter', duration: 4.6 },
  ),

  // ---------------- arms ----------------
  curl: cycle(
    join(STAND, torso(0, 0), arms(-4, -12, -126)),
    join(STAND, torso(0, 0), arms(-2, -12, -8)),
    { camera: 'quarter', duration: 4 },
  ),
  hammer_curl: cycle(
    join(STAND, torso(0, 0), arms(-4, -12, -122, { y: 78 })),
    join(STAND, torso(0, 0), arms(-2, -12, -8, { y: 78 })),
    { camera: 'quarter', duration: 4 },
  ),
  preacher_curl: cycle(
    join(SEATED_LOWER, torso(12, 6), arms(-56, -8, -120), legs(-85, 90, 6, 0)),
    join(SEATED_LOWER, torso(12, 6), arms(-52, -8, -8), legs(-85, 90, 6, 0)),
    { camera: 'quarter', surface: 'bench', duration: 4.2 },
  ),
  reverse_wrist_curl: cycle(
    join(SEATED_LOWER, torso(8, 4), arms(-18, -10, -80, { hand: 0 }), legs(-85, 90, 6, 0)),
    join(SEATED_LOWER, torso(8, 4), arms(-18, -10, -80, { hand: 30 }), legs(-85, 90, 6, 0)),
    { camera: 'quarter', duration: 3.6 },
  ),
  wrist_curl: cycle(
    join(SEATED_LOWER, torso(10, 4), arms(-26, -10, -76, { hand: -48 }), legs(-85, 90, 6, 0)),
    join(SEATED_LOWER, torso(10, 4), arms(-26, -10, -76, { hand: 22 }), legs(-85, 90, 6, 0)),
    { camera: 'quarter', duration: 3.6 },
  ),
  pushdown: cycle(
    join(STAND, torso(6, 2), arms(0, -10, -8), legs(0, 0, 4)),
    join(STAND, torso(4, 0), arms(0, -10, -104), legs(0, 0, 4)),
    { camera: 'quarter', duration: 4 },
  ),
  overhead_triceps: cycle(
    join(STAND, torso(0, -4), arms(-170, 8, -12), legs(0, 0, 4)),
    join(STAND, torso(0, -2), arms(-160, 10, -122), legs(0, 0, 4)),
    { camera: 'quarter', duration: 4.2, start: 'top' },
  ),
  skullcrusher: cycle(
    join(SUPINE, arms(-95, -6, -10), legs(20, 30, 8, 0), torso(0, 2)),
    join(SUPINE, arms(-76, -6, -108), legs(20, 30, 8, 0), torso(0, 2)),
    { camera: 'quarter', surface: 'bench', duration: 4.2, start: 'top' },
  ),
  kickback_triceps: cycle(
    join(bodyRot([0, 0, 0], [0, -0.04, 0]), torso(52, 8, -16), arms(22, -8, -8), legs(-26, 30, 6)),
    join(bodyRot([0, 0, 0], [0, -0.04, 0]), torso(52, 8, -16), arms(20, -8, -92), legs(-26, 30, 6)),
    { camera: 'quarter', duration: 3.8 },
  ),

  // ---------------- core ----------------
  hang: custom(
    [
      [0, join(bodyRot([0, 0, 0], [0, 0.4, 0]), arms(-172, 4, -8), legs(-8, 16, 3, 12), torso(0, 0, -6)), 0.25],
      [0.5, join(bodyRot([0, 0, 0], [0, 0.385, 0]), arms(-172, 4, -12), legs(-14, 26, 3, 12), torso(1, 0, -6)), 0.4],
      [1, join(bodyRot([0, 0, 0], [0, 0.4, 0]), arms(-172, 4, -8), legs(-8, 16, 3, 12), torso(0, 0, -6)), 0.25],
    ],
    { camera: 'quarter', duration: 5 },
  ),
  crunch: cycle(
    join(SUPINE_FLOOR, torso(28, 18, 12), arms(-140, 26, -108), legs(-94, 86, 6, 0)),
    join(SUPINE_FLOOR, torso(2, 0, 0), arms(-140, 26, -108), legs(-94, 86, 6, 0)),
    { camera: 'quarter', surface: 'floor', duration: 4 },
  ),
  reverse_crunch: cycle(
    join(SUPINE_FLOOR, torso(12, 6, 4), arms(0, 16, -8), legs(-112, 74, 6, 0)),
    join(SUPINE_FLOOR, torso(0, 0, 0), arms(0, 16, -8), legs(-72, 96, 6, 0)),
    { camera: 'quarter', surface: 'floor', duration: 4.2 },
  ),
  leg_raise_hanging: cycle(
    join(bodyRot([0, 0, 0], [0, 0.4, 0]), arms(-172, 4, -10), legs(-94, 12, 4, 12), torso(6, 4, -4)),
    join(bodyRot([0, 0, 0], [0, 0.4, 0]), arms(-172, 4, -8), legs(-4, 8, 4, 12), torso(0, 0, -6)),
    { camera: 'quarter', duration: 4.4 },
  ),
  leg_raise_lying: cycle(
    join(SUPINE_FLOOR, torso(2, 0, 0), arms(0, 14, -8), legs(-94, 8, 5, 0)),
    join(SUPINE_FLOOR, torso(0, 0, 0), arms(0, 14, -8), legs(-8, 6, 5, 0)),
    { camera: 'quarter', surface: 'floor', duration: 4.2 },
  ),
  plank: custom(
    [
      [0, join(PRONE_FLOOR, arms(-61, 8, -4), PLANK_LEGS, torso(2, 0, -4)), 0.55],
      [0.5, join(bodyRot([62, 0, 0], [0, -0.635, 0]), arms(-61, 8, -4), PLANK_LEGS, torso(2, 0, -4)), 0.7],
      [1, join(PRONE_FLOOR, arms(-61, 8, -4), PLANK_LEGS, torso(2, 0, -4)), 0.55],
    ],
    { camera: 'side', surface: 'floor', duration: 5 },
  ),
  side_plank: custom(
    [
      [0, join(bodyRot([0, 0, -90], [0, -0.73, 0]), torso(0, 0, 0, 0, -4), arms(-24, -30, -92), legs(0, 0, 0, 0)), 0.55],
      [0.5, join(bodyRot([0, 0, -90], [0, -0.715, 0]), torso(0, 0, 0, 0, -2), arms(-24, -30, -92), legs(0, 0, 0, 0)), 0.7],
      [1, join(bodyRot([0, 0, -90], [0, -0.73, 0]), torso(0, 0, 0, 0, -4), arms(-24, -30, -92), legs(0, 0, 0, 0)), 0.55],
    ],
    { camera: 'front', surface: 'floor', duration: 5 },
  ),
  dead_bug: custom(
    [
      [0, join(SUPINE_FLOOR, torso(0), arms(-92, 6, -4), legs(-92, 88, 4, 0)), 0.25],
      [0.25, join(SUPINE_FLOOR, torso(4, 2), { ...arms(-168, 6, -4), upperArmR: [-168, 0, 6], forearmR: [-4, 0, 0], thighL: [-42, 0, 4], shinL: [18, 0, 0], thighR: [-92, 0, -4], shinR: [88, 0, 0] }), 0.55],
      [0.5, join(SUPINE_FLOOR, torso(0), arms(-92, 6, -4), legs(-92, 88, 4, 0)), 0.25],
      [0.75, join(SUPINE_FLOOR, torso(4, 2), { ...arms(-92, 6, -4), upperArmL: [-168, 0, -6], forearmL: [-4, 0, 0], thighL: [-92, 0, 4], shinL: [88, 0, 0], thighR: [-42, 0, -4], shinR: [18, 0, 0] }), 0.55],
      [1, join(SUPINE_FLOOR, torso(0), arms(-92, 6, -4), legs(-92, 88, 4, 0)), 0.25],
    ],
    { camera: 'quarter', surface: 'floor', duration: 6 },
  ),
  ab_wheel: cycle(
    join(KNEEL, torso(10, 2), arms(-64, -8, -8), legs(0, 96, 4, 36)),
    join(bodyRot([0, 0, 0], [0, -0.42, 0.16]), torso(52, 10), arms(-128, -6, -6), legs(-16, 96, 4, 36)),
    { camera: 'side', surface: 'floor', duration: 5, start: 'top' },
  ),
  pallof: cycle(
    join(STAND, torso(2, 0), arms(-86, -4, -8), legs(0, 0, 5)),
    join(STAND, torso(2, 0), arms(-80, -4, -96), legs(0, 0, 5)),
    { camera: 'front', duration: 4.2 },
  ),
  woodchop: cycle(
    join(bodyRot([0, 0, 0], [0, 0, 0]), torso(-6, -4, 0, 26), { upperArmL: [-148, 0, 44], upperArmR: [-148, 0, 44], forearmL: [-14, 0, 0], forearmR: [-14, 0, 0] }, legs(-14, 18, 6)),
    join(bodyRot([0, 0, 0], [0, -0.12, 0]), torso(26, 10, 0, -24), { upperArmL: [-34, 0, -18], upperArmR: [-34, 0, -18], forearmL: [-10, 0, 0], forearmR: [-10, 0, 0] }, legs(-42, 48, 8)),
    { camera: 'quarter', duration: 4.6, start: 'top' },
  ),
  mountain_climber: custom(
    [
      [0, join(PRONE_FLOOR, arms(-61, 8, -6), { thighL: [-112, 0, 4], shinL: [140, 0, 0], footL: [-78, 0, 0], thighR: [13, 0, -4], shinR: [0, 0, 0], footR: [-55, 0, 0] }, torso(0, 2, -4)), 0.5],
      [0.25, join(PRONE_FLOOR, arms(-61, 8, -6), { thighL: [13, 0, 4], shinL: [0, 0, 0], footL: [-55, 0, 0], thighR: [-112, 0, -4], shinR: [140, 0, 0], footR: [-78, 0, 0] }, torso(0, 2, -4)), 0.5],
      [0.5, join(PRONE_FLOOR, arms(-61, 8, -6), { thighL: [-112, 0, 4], shinL: [140, 0, 0], footL: [-78, 0, 0], thighR: [13, 0, -4], shinR: [0, 0, 0], footR: [-55, 0, 0] }, torso(0, 2, -4)), 0.75],
      [0.75, join(PRONE_FLOOR, arms(-61, 8, -6), { thighL: [13, 0, 4], shinL: [0, 0, 0], footL: [-55, 0, 0], thighR: [-112, 0, -4], shinR: [140, 0, 0], footR: [-78, 0, 0] }, torso(0, 2, -4)), 0.75],
      [1, join(PRONE_FLOOR, arms(-61, 8, -6), { thighL: [-112, 0, 4], shinL: [140, 0, 0], footL: [-78, 0, 0], thighR: [13, 0, -4], shinR: [0, 0, 0], footR: [-55, 0, 0] }, torso(0, 2, -4)), 0.5],
    ],
    { camera: 'quarter', surface: 'floor', duration: 2.8 },
  ),

  // ---------------- legs ----------------
  squat_barbell: cycle(
    join(STAND, torso(0, 0), arms(-58, 44, -126), legs(0, 0, 6)),
    join(bodyRot([0, 0, 0], [0, -0.51, 0.06]), torso(24, 8, -10), arms(-28, 44, -126), legs(-98, 108, 9, -24)),
    { camera: 'quarter', duration: 5, anchor: 'back', start: 'top' },
  ),
  squat_goblet: cycle(
    join(STAND, torso(0, 0), arms(-70, -6, -120), legs(0, 0, 6)),
    join(bodyRot([0, 0, 0], [0, -0.51, 0.05]), torso(20, 6, -8), arms(-70, -6, -118), legs(-100, 110, 10, -24)),
    { camera: 'quarter', duration: 5, start: 'top' },
  ),
  leg_press: cycle(
    join(bodyRot([-68, 0, 0], [0, -0.3, 0.02]), torso(4), arms(-18, 20, -44), legs(-16, 10, 8, -8)),
    join(bodyRot([-68, 0, 0], [0, -0.3, 0.02]), torso(4), arms(-18, 20, -44), legs(-98, 112, 8, -8)),
    { camera: 'side', surface: 'bench', duration: 4.6, start: 'top' },
  ),
  leg_extension: cycle(
    join(SEATED_LOWER, torso(-4, -2), arms(8, -8, -24), legs(-86, 8, 4, 12)),
    join(SEATED_LOWER, torso(-4, -2), arms(8, -8, -24), legs(-86, 92, 4, 12)),
    { camera: 'side', duration: 4.2 },
  ),
  bulgarian: cycle(
    join(STAND, torso(4, 0), arms(0, -12, -90), legs(0, 0, 4)),
    join(bodyRot([0, 0, 0], [0, -0.3, 0.08]), torso(12, 4), arms(0, -12, -90), { thighL: [-92, 0, 4], shinL: [102, 0, 0], thighR: [28, 0, -4], shinR: [88, 0, 0], footR: [30, 0, 0] }),
    { camera: 'quarter', duration: 5, surface: 'floor', start: 'top' },
  ),
  lunge: cycle(
    join(STAND, torso(2, 0), arms(0, -12, -10), legs(0, 0, 4)),
    join(bodyRot([0, 0, 0], [0, -0.3, 0.02]), torso(8, 2), arms(0, -12, -10), { thighL: [-86, 0, 4], shinL: [96, 0, 0], thighR: [16, 0, -4], shinR: [72, 0, 0], footR: [34, 0, 0] }),
    { camera: 'quarter', duration: 5, surface: 'floor', start: 'top' },
  ),
  step_up: cycle(
    join(bodyRot([0, 0, 0], [0, -0.02, 0]), torso(4, 0), arms(0, -12, -10), { thighL: [-72, 0, 4], shinL: [84, 0, 0], thighR: [-4, 0, -4], shinR: [6, 0, 0] }),
    join(bodyRot([0, 0, 0], [0, -0.14, 0.02]), torso(14, 4), arms(0, -12, -10), { thighL: [-96, 0, 4], shinL: [110, 0, 0], thighR: [12, 0, -4], shinR: [18, 0, 0] }),
    { camera: 'quarter', duration: 5, surface: 'floor' },
  ),
  rdl: cycle(
    join(STAND, torso(4, 0), arms(-4, -8, -6), legs(0, 0, 5)),
    join(bodyRot([52, 0, 0], [0, -0.2, -0.1]), torso(8, 6), arms(-66, -8, -6), legs(-92, 50, 6, -20)),
    { camera: 'side', duration: 5, surface: 'floor', start: 'top' },
  ),
  leg_curl_seated: cycle(
    join(SEATED_LOWER, torso(-2, 0), arms(10, -8, -36), legs(-86, 118, 4, 10)),
    join(SEATED_LOWER, torso(-2, 0), arms(10, -8, -36), legs(-86, 10, 4, 10)),
    { camera: 'side', duration: 4.2 },
  ),
  leg_curl_lying: cycle(
    join(bodyRot([88, 0, 0], [0, -0.28, 0]), torso(0, -4), arms(-26, 14, -86), legs(-4, 124, 4, 20)),
    join(bodyRot([88, 0, 0], [0, -0.28, 0]), torso(0, -4), arms(-26, 14, -86), legs(0, 8, 4, 20)),
    { camera: 'side', surface: 'bench', duration: 4.2 },
  ),
  standing_leg_curl: cycle(
    join(STAND, torso(6, 2), arms(-28, -6, -72), { thighL: [-4, 0, 3], shinL: [118, 0, 0], footL: [20, 0, 0], thighR: [0, 0, -3], shinR: [4, 0, 0], footR: [0, 0, 0] }),
    join(STAND, torso(6, 2), arms(-28, -6, -72), legs(0, 4, 3, 0)),
    { camera: 'side', duration: 4.2 },
  ),
  nordic: cycle(
    join(KNEEL, torso(6, 2), arms(-10, -8, -22), legs(0, 92, 4, 36)),
    join(bodyRot([0, 0, 0], [0, -0.42, 0.14]), torso(44, 10), arms(-30, 10, -34), legs(-34, 92, 4, 36)),
    { camera: 'side', surface: 'floor', duration: 5, start: 'top' },
  ),
  glute_ham_raise: cycle(
    join(bodyRot([70, 0, 0], [0, -0.26, 0]), torso(-12, -8, -8), arms(-24, 28, -100), legs(-4, 8, 4, 28)),
    join(bodyRot([70, 0, 0], [0, -0.26, 0]), torso(36, 14, 8), arms(-24, 28, -100), legs(-30, 62, 4, 28)),
    { camera: 'side', surface: 'bench', duration: 5, start: 'top' },
  ),
  hip_thrust: cycle(
    join(bodyRot([-90, 0, 0], [0, -0.28, 0.06]), torso(-10, -6, 0), arms(0, 10, -12, { hand: 20 }), legs(-44, 82, 8, 0)),
    join(bodyRot([-90, 0, 0], [0, -0.44, 0.06]), torso(0, 0, 0), arms(0, 10, -12, { hand: 20 }), legs(-78, 98, 8, 0)),
    { camera: 'quarter', duration: 5, anchor: 'hips', surface: 'bench' },
  ),
  glute_bridge: cycle(
    join(bodyRot([-90, 0, 0], [0, -0.72, 0]), torso(-6, -4, 0), arms(0, 16, -10), legs(-30, 105, 8, 0)),
    join(SUPINE_FLOOR, torso(0, 0, 0), arms(0, 16, -10), legs(-35, 100, 8, 0)),
    { camera: 'quarter', surface: 'floor', duration: 4.6 },
  ),
  kickback: cycle(
    join(bodyRot([0, 0, 0], [0, -0.03, 0]), torso(14, 4), arms(-64, 4, -10), { thighL: [0, 0, 4], shinL: [8, 0, 0], thighR: [34, 0, -4], shinR: [6, 0, 0], footR: [24, 0, 0] }),
    join(bodyRot([0, 0, 0], [0, -0.03, 0]), torso(14, 4), arms(-64, 4, -10), { thighL: [0, 0, 4], shinL: [8, 0, 0], thighR: [-6, 0, -4], shinR: [22, 0, 0], footR: [0, 0, 0] }),
    { camera: 'side', duration: 4.2, surface: 'floor' },
  ),
  abduction: cycle(
    join(STAND, torso(0, 0), arms(-18, 30, -96), legs(0, 0, 34, 0)),
    join(STAND, torso(0, 0), arms(-18, 30, -96), legs(0, 0, 4, 0)),
    { camera: 'front', duration: 4 },
  ),
  adduction: cycle(
    join(STAND, torso(0, 0), arms(-18, 26, -92), { thighL: [-4, 0, -22], thighR: [0, 0, -4], shinL: [6, 0, 0], shinR: [4, 0, 0], footL: [0, 0, 0], footR: [0, 0, 0] }),
    join(STAND, torso(0, 0), arms(-18, 26, -92), legs(0, 4, 6, 0)),
    { camera: 'front', duration: 4 },
  ),

  // ---------------- lower legs ----------------
  calf_raise_standing: cycle(
    join(bodyRot([0, 0, 0], [0, 0.06, 0]), torso(0, 0), arms(0, -12, -8), legs(0, 0, 3, 40)),
    join(bodyRot([0, 0, 0], [0, 0, 0]), torso(0, 0), arms(0, -12, -8), legs(0, 0, 3, 0)),
    { camera: 'side', duration: 3.4, surface: 'floor' },
  ),
  calf_raise_seated: cycle(
    join(SEATED_LOWER, torso(4, 2), arms(-28, -8, -62), legs(-85, 90, 5, 32)),
    join(SEATED_LOWER, torso(4, 2), arms(-28, -8, -62), legs(-85, 90, 5, -18)),
    { camera: 'side', duration: 3.4 },
  ),
  tibialis_raise: cycle(
    join(STAND, torso(-6, -2), arms(-20, -8, -60), legs(0, 0, 4, -34)),
    join(STAND, torso(-6, -2), arms(-20, -8, -60), legs(0, 0, 4, 0)),
    { camera: 'side', duration: 3.6, surface: 'floor' },
  ),

  // ---------------- full body / cardio ----------------
  carry: custom(
    [
      [0, join(bodyRot([0, 0, 0], [0, -0.01, 0]), torso(2, 0), arms(0, -14, -8), { thighL: [-20, 0, 3], shinL: [14, 0, 0], thighR: [14, 0, -3], shinR: [6, 0, 0], footL: [0, 0, 0], footR: [10, 0, 0] }), 0.4],
      [0.25, join(bodyRot([0, 0, 0], [0, 0.01, 0]), torso(2, 0), arms(0, -14, -8), { thighL: [0, 0, 3], shinL: [4, 0, 0], thighR: [-10, 0, -3], shinR: [24, 0, 0], footL: [4, 0, 0], footR: [0, 0, 0] }), 0.45],
      [0.5, join(bodyRot([0, 0, 0], [0, -0.01, 0]), torso(2, 0), arms(0, -14, -8), { thighL: [14, 0, 3], shinL: [6, 0, 0], thighR: [-20, 0, -3], shinR: [14, 0, 0], footL: [10, 0, 0], footR: [0, 0, 0] }), 0.4],
      [0.75, join(bodyRot([0, 0, 0], [0, 0.01, 0]), torso(2, 0), arms(0, -14, -8), { thighL: [-10, 0, 3], shinL: [24, 0, 0], thighR: [0, 0, -3], shinR: [4, 0, 0], footL: [0, 0, 0], footR: [4, 0, 0] }), 0.45],
      [1, join(bodyRot([0, 0, 0], [0, -0.01, 0]), torso(2, 0), arms(0, -14, -8), { thighL: [-20, 0, 3], shinL: [14, 0, 0], thighR: [14, 0, -3], shinR: [6, 0, 0], footL: [0, 0, 0], footR: [10, 0, 0] }), 0.4],
    ],
    { camera: 'quarter', duration: 3.2 },
  ),
  kettlebell_swing: cycle(
    join(bodyRot([0, 0, 0], [0, 0, 0]), torso(8, 0, 0), arms(-78, -8, -8), legs(-8, 12, 6)),
    join(bodyRot([0, 0, 0], [0, -0.07, -0.03]), torso(48, 8, -14), arms(-46, -8, -8), legs(-56, 44, 7)),
    { camera: 'side', duration: 3.6, surface: 'floor', start: 'top' },
  ),
  burpee: custom(
    [
      [0, join(STAND, torso(0, 0), arms(0, -12, -8)), 0.2],
      [0.18, join(bodyRot([0, 0, 0], [0, -0.38, 0.02]), torso(44, 8), arms(-78, -8, -8), legs(-96, 108, 8, -20)), 0.35],
      [0.38, join(PRONE_FLOOR, arms(-61, 8, -6), PLANK_LEGS, torso(0, 0, -4)), 0.5],
      [0.5, join(PRONE_LOW, arms(-30, 8, -80), PUSHUP_LOW_LEGS, torso(0, -4, -4)), 0.65],
      [0.62, join(PRONE_FLOOR, arms(-61, 8, -6), PLANK_LEGS, torso(0, 0, -4)), 0.5],
      [0.8, join(bodyRot([0, 0, 0], [0, -0.38, 0.02]), torso(38, 8), arms(-82, -8, -8), legs(-98, 110, 8, -20)), 0.4],
      [0.9, join(bodyRot([0, 0, 0], [0, 0.14, 0]), torso(-4, -2), arms(-164, 8, -10), legs(0, 0, 4, 34)), 0.75],
      [1, join(STAND, torso(0, 0), arms(0, -12, -8)), 0.2],
    ],
    { camera: 'quarter', surface: 'floor', duration: 5 },
  ),
  sled_push: custom(
    [
      [0, join(bodyRot([0, 0, 0], [0, -0.1, 0]), torso(34, 8, -16), arms(-100, -6, -14), { thighL: [-36, 0, 4], shinL: [44, 0, 0], thighR: [26, 0, -4], shinR: [22, 0, 0], footL: [0, 0, 0], footR: [26, 0, 0] }), 0.65],
      [0.25, join(bodyRot([0, 0, 0], [0, -0.1, 0]), torso(34, 8, -16), arms(-100, -6, -14), { thighL: [20, 0, 4], shinL: [36, 0, 0], thighR: [-28, 0, -4], shinR: [40, 0, 0], footL: [24, 0, 0], footR: [0, 0, 0] }), 0.7],
      [0.5, join(bodyRot([0, 0, 0], [0, -0.1, 0]), torso(34, 8, -16), arms(-100, -6, -14), { thighL: [-36, 0, 4], shinL: [44, 0, 0], thighR: [26, 0, -4], shinR: [22, 0, 0], footL: [0, 0, 0], footR: [26, 0, 0] }), 0.65],
      [0.75, join(bodyRot([0, 0, 0], [0, -0.1, 0]), torso(34, 8, -16), arms(-100, -6, -14), { thighL: [20, 0, 4], shinL: [36, 0, 0], thighR: [-28, 0, -4], shinR: [40, 0, 0], footL: [24, 0, 0], footR: [0, 0, 0] }), 0.7],
      [1, join(bodyRot([0, 0, 0], [0, -0.1, 0]), torso(34, 8, -16), arms(-100, -6, -14), { thighL: [-36, 0, 4], shinL: [44, 0, 0], thighR: [26, 0, -4], shinR: [22, 0, 0], footL: [0, 0, 0], footR: [26, 0, 0] }), 0.65],
    ],
    { camera: 'side', duration: 3.6 },
  ),
  sled_pull: cycle(
    join(bodyRot([0, 0, 0], [0, -0.04, 0]), torso(-8, -4, 0), arms(-32, 4, -96), legs(-18, 14, 5, 0)),
    join(bodyRot([0, 0, 0], [0, -0.04, 0]), torso(10, 2, 0), arms(-88, -4, -8), legs(8, 14, 5, 0)),
    { camera: 'side', duration: 4.4, surface: 'floor' },
  ),
};

/**
 * Per-exercise motion overrides.
 * These exist where exercises on the same pattern use a different body position, grip
 * or lever, so one shared spec would show the wrong movement for one of them.
 * Each one was checked against its written technique and the reference notes in
 * docs/exercise-research.md. The joint angles are still authored estimates.
 */
const twistHands = (y: number): RigPose => ({ handL: [0, y, 0], handR: [0, -y, 0] });

// Bird dog: hands and knees (quadruped), opposite arm and leg reach.
const QUAD = join(bodyRot([75, 0, 0], [0, -0.43, 0]), torso(4, 0, -8), arms(-75, 4, -6), legs(-75, 92, 6, 30));
const BIRD_L = join(QUAD, { upperArmL: [-170, 0, 4], forearmL: [-6, 0, 0], thighR: [10, 0, -4], shinR: [6, 0, 0], footR: [30, 0, 0] });
const BIRD_R = join(QUAD, { upperArmR: [-170, 0, -4], forearmR: [-6, 0, 0], thighL: [10, 0, 4], shinL: [6, 0, 0], footL: [30, 0, 0] });

export const EXERCISE_MOTION_OVERRIDES: Record<string, MotionSpec> = {
  // ---------------- chest ----------------
  close_grip_bench: cycle(
    join(SUPINE, arms(-88, -16, -8), legs(20, 30, 8, 0), torso(0, 2)),
    join(SUPINE, arms(-30, -16, -98), legs(20, 30, 8, 0), torso(0, 2)),
    { camera: 'quarter', surface: 'bench', duration: 5, start: 'top' },
  ),
  incline_db_fly: cycle(
    join(bodyRot([-64, 0, 0], [0, -0.3, 0.02]), arms(-78, -8, -18), legs(-5, 65, 8, 0), torso(0, 2)),
    join(bodyRot([-64, 0, 0], [0, -0.3, 0.02]), arms(-74, 46, -22), legs(-5, 65, 8, 0), torso(0, 2)),
    { camera: 'quarter', surface: 'bench', duration: 4.6 },
  ),
  pec_deck: cycle(
    join(SEATED_LOWER, torso(4, 2), arms(-74, 8, -24), legs(-85, 90, 6, 0)),
    join(SEATED_LOWER, torso(4, 2), arms(-72, 66, -26), legs(-85, 90, 6, 0)),
    { camera: 'quarter', duration: 4.6 },
  ),
  low_to_high_fly: cycle(
    join(STAND, torso(8, 2), arms(-118, -20, -22), legs(-6, 8, 5)),
    join(STAND, torso(6, 0), arms(4, 26, -18), legs(-6, 8, 5)),
    { camera: 'quarter', duration: 4.6 },
  ),
  high_to_low_fly: cycle(
    join(STAND, torso(8, 2), arms(-26, -16, -22), legs(-6, 8, 5)),
    join(STAND, torso(4, 0), arms(-136, 44, -16), legs(-6, 8, 5)),
    { camera: 'quarter', duration: 4.6 },
  ),
  incline_pushup: cycle(
    join(bodyRot([52, 0, 0], [0, -0.41, 0.05]), arms(-62, 8, -6), legs(0, 0, 4, -44), torso(0, -2, -4)),
    join(bodyRot([60, 0, 0], [0, -0.47, 0.05]), arms(-12, 10, -98), legs(0, 0, 4, -52), torso(0, -2, -4)),
    { camera: 'quarter', surface: 'floor', duration: 4.4, start: 'top' },
  ),
  decline_pushup: cycle(
    join(bodyRot([75, 0, 0], [0, -0.62, 0]), arms(-66, 6, -4), legs(25, 0, 4, -40), torso(0, -2, -6)),
    join(bodyRot([80, 0, 0], [0, -0.66, 0]), arms(-36, 8, -86), legs(20, 0, 4, -44), torso(0, -4, -6)),
    { camera: 'quarter', surface: 'floor', duration: 4.4, start: 'top' },
  ),
  diamond_pushup: cycle(
    join(PRONE_FLOOR, arms(-61, -12, -8), PLANK_LEGS, torso(0, 0, -4)),
    join(PRONE_LOW, arms(-36, -14, -88), PUSHUP_LOW_LEGS, torso(0, -4, -4)),
    { camera: 'quarter', surface: 'floor', duration: 4.4, start: 'top' },
  ),
  triceps_dip: cycle(
    join(bodyRot([0, 0, 0], [0, 0.26, 0]), torso(-2, 0), arms(2, -8, -6), legs(-10, 24, 4, 8)),
    join(bodyRot([0, 0, 0], [0, 0.1, 0]), torso(0, 2), arms(8, -8, -96), legs(-10, 24, 4, 8)),
    { camera: 'quarter', duration: 4.2, start: 'top' },
  ),

  // ---------------- back ----------------
  chinup: cycle(
    join(bodyRot([0, 0, 0], [0, 0.58, 0]), arms(-54, 24, -128, { elbowY: 80 }), legs(-14, 32, 3, 12), torso(-4, -2, -6)),
    join(bodyRot([0, 0, 0], [0, 0.4, 0]), arms(-172, 4, -8, { elbowY: 80 }), legs(-10, 24, 3, 12), torso(0, 0, -8)),
    { camera: 'quarter', duration: 4.6 },
  ),
  close_grip_pulldown: cycle(
    join(SEATED_LOWER, torso(8, 2), arms(-54, 6, -114), legs(-85, 90, 6, 0)),
    join(SEATED_LOWER, torso(2, 0), arms(-168, 2, -10), legs(-85, 90, 6, 0)),
    { camera: 'quarter', duration: 4.6 },
  ),
  pendlay_row: cycle(
    join(bodyRot([80, 0, 0], [0, -0.15, -0.05]), torso(8, 4), arms(-92, -8, -96), legs(-46, 10, 6, -30)),
    join(bodyRot([80, 0, 0], [0, -0.15, -0.05]), torso(8, 4), arms(-92, -8, -8), legs(-46, 10, 6, -30)),
    { camera: 'side', duration: 4.4 },
  ),
  chest_supported_row: cycle(
    join(bodyRot([55, 0, 0], [0, -0.47, 0.02]), torso(0, -2), arms(-16, -10, -112), legs(-20, 46, 6, -10)),
    join(bodyRot([55, 0, 0], [0, -0.47, 0.02]), torso(0, -2), arms(-62, -10, -10), legs(-20, 46, 6, -10)),
    { camera: 'quarter', surface: 'bench', duration: 4.4 },
  ),
  machine_row: cycle(
    join(bodyRot([0, 0, 0], [0, -0.3, 0]), torso(4, -2), arms(-28, -8, -104), legs(-80, 84, 7, 0)),
    join(bodyRot([0, 0, 0], [0, -0.3, 0]), torso(8, -2), arms(-70, -8, -10), legs(-80, 84, 7, 0)),
    { camera: 'quarter', duration: 4.4 },
  ),
  single_arm_cable_row: cycle(
    join(SEATED_LOWER, torso(6, -6), { upperArmL: [-24, 0, 10], forearmL: [-104, 0, 0], upperArmR: [0, 0, 4], forearmR: [-10, 0, 0], handL: [0, 0, 0], handR: [0, 0, 0] }),
    join(SEATED_LOWER, torso(4, 4), { upperArmL: [-76, 0, 6], forearmL: [-8, 0, 0], upperArmR: [0, 0, 4], forearmR: [-10, 0, 0], handL: [0, 0, 0], handR: [0, 0, 0] }),
    { camera: 'quarter', duration: 4.4, anchor: 'hands' },
  ),
  reverse_pec_deck: cycle(
    join(SEATED_LOWER, torso(8, 2), arms(-76, 72, -16), legs(-85, 90, 6, 0)),
    join(SEATED_LOWER, torso(10, 2), arms(-80, 8, -14), legs(-85, 90, 6, 0)),
    { camera: 'quarter', duration: 4.2 },
  ),
  cable_rear_delt_fly: cycle(
    join(STAND, torso(2, 0), arms(-78, 76, -16), legs(0, 0, 4)),
    join(STAND, torso(2, 0), arms(-80, 6, -14), legs(0, 0, 4)),
    { camera: 'quarter', duration: 4.2 },
  ),

  // ---------------- shoulders ----------------
  seated_db_press: cycle(
    join(SEATED_LOWER, torso(0, -2), arms(-172, 8, -8), legs(-85, 90, 6, 0)),
    join(SEATED_LOWER, torso(2, 0), arms(-52, 22, -120), legs(-85, 90, 6, 0)),
    { camera: 'quarter', duration: 5 },
  ),
  arnold_press: cycle(
    join(SEATED_LOWER, torso(0, -2), arms(-172, 10, -8, { y: 70 }), legs(-85, 90, 6, 0)),
    join(SEATED_LOWER, torso(2, 0), arms(-60, 16, -122, { y: 0 }), legs(-85, 90, 6, 0)),
    { camera: 'front', duration: 5 },
  ),
  landmine_press: cycle(
    join(STAND, torso(2, -4), { upperArmL: [-140, 0, 6], forearmL: [-10, 0, 0], upperArmR: [0, 0, 6], forearmR: [-12, 0, 0] }, legs(0, 0, 5)),
    join(STAND, torso(4, 2), { upperArmL: [-60, 0, 14], forearmL: [-100, 0, 0], upperArmR: [0, 0, 6], forearmR: [-12, 0, 0] }, legs(0, 0, 5)),
    { camera: 'quarter', duration: 4.6 },
  ),

  // ---------------- arms ----------------
  incline_db_curl: cycle(
    join(bodyRot([-60, 0, 0], [0, -0.46, 0.02]), torso(0, 2), arms(56, -6, -122), legs(-18, 72, 8)),
    join(bodyRot([-60, 0, 0], [0, -0.46, 0.02]), torso(0, 2), arms(56, -6, -8), legs(-18, 72, 8)),
    { camera: 'quarter', surface: 'bench', duration: 4.4 },
  ),
  concentration_curl: cycle(
    join(bodyRot([0, 0, 0], [0, -0.32, 0.02]), torso(42, 12, 10), legs(-92, 96, 24, 0), { upperArmL: [-52, 0, 6], forearmL: [-124, 0, 0], upperArmR: [-52, 0, -6], forearmR: [-10, 0, 0] }),
    join(bodyRot([0, 0, 0], [0, -0.32, 0.02]), torso(42, 12, 10), legs(-92, 96, 24, 0), { upperArmL: [-52, 0, 6], forearmL: [-10, 0, 0], upperArmR: [-52, 0, -6], forearmR: [-10, 0, 0] }),
    { camera: 'quarter', duration: 4.2 },
  ),
  bayesian_curl: cycle(
    join(STAND, torso(4, -4), { upperArmL: [16, 0, 6], forearmL: [-122, 0, 0], upperArmR: [0, 0, 6], forearmR: [-10, 0, 0] }, legs(0, 0, 5)),
    join(STAND, torso(4, 0), { upperArmL: [16, 0, 6], forearmL: [-8, 0, 0], upperArmR: [0, 0, 6], forearmR: [-10, 0, 0] }, legs(0, 0, 5)),
    { camera: 'quarter', duration: 4.2 },
  ),
  zottman_curl: custom(
    [
      [0, join(STAND, torso(0, 0), arms(-2, -12, -8, { y: 0 })), 0.15],
      [0.25, join(STAND, torso(0, 0), arms(-4, -12, -124, { y: 0 })), 1],
      [0.36, join(STAND, torso(0, 0), arms(-4, -12, -124, { y: 150 })), 0.6],
      [0.62, join(STAND, torso(0, 0), arms(-2, -12, -8, { y: 150 })), 0.3],
      [0.78, join(STAND, torso(0, 0), arms(-2, -12, -8, { y: 78 })), 0.2],
      [1, join(STAND, torso(0, 0), arms(-2, -12, -8, { y: 0 })), 0.15],
    ],
    { camera: 'quarter', duration: 5 },
  ),
  spider_curl: cycle(
    join(bodyRot([55, 0, 0], [0, -0.47, 0.02]), torso(0, 0), arms(-55, -6, -124), legs(-20, 46, 6, -10)),
    join(bodyRot([55, 0, 0], [0, -0.47, 0.02]), torso(0, 0), arms(-55, -6, -8), legs(-20, 46, 6, -10)),
    { camera: 'quarter', surface: 'bench', duration: 4.4 },
  ),
  high_cable_curl: cycle(
    join(STAND, torso(0, 0), { upperArmL: [0, 0, -8], forearmL: [-8, 0, 0], handL: [0, 0, 0], upperArmR: [-124, 0, 16], forearmR: [-122, 0, 0], handR: [0, 0, 0] }, legs(0, 0, 4)),
    join(STAND, torso(0, 0), { upperArmL: [0, 0, -8], forearmL: [-8, 0, 0], handL: [0, 0, 0], upperArmR: [-116, 0, 16], forearmR: [-8, 0, 0], handR: [0, 0, 0] }, legs(0, 0, 4)),
    { camera: 'quarter', duration: 4.2 },
  ),
  reverse_curl: cycle(
    join(STAND, torso(0, 0), arms(-4, -12, -124, { y: 140 })),
    join(STAND, torso(0, 0), arms(-2, -12, -8, { y: 140 })),
    { camera: 'quarter', duration: 4 },
  ),
  machine_triceps_ext: cycle(
    join(SEATED_LOWER, torso(0, -2), arms(-170, 8, -8), legs(-85, 90, 6, 0)),
    join(SEATED_LOWER, torso(0, -2), arms(-150, 8, -122), legs(-85, 90, 6, 0)),
    { camera: 'quarter', duration: 4.2, start: 'top' },
  ),
  wrist_roller: cycle(
    join(STAND, torso(4, 2), arms(-78, -6, -12, { hand: 30 }), legs(0, 0, 4)),
    join(STAND, torso(4, 2), arms(-78, -6, -12, { hand: -40 }), legs(0, 0, 4)),
    { camera: 'quarter', duration: 3.4 },
  ),
  pronation: cycle(
    join(SEATED_LOWER, torso(8, 4), arms(-20, -10, -84), twistHands(80), legs(-85, 90, 6, 0)),
    join(SEATED_LOWER, torso(8, 4), arms(-20, -10, -84), twistHands(0), legs(-85, 90, 6, 0)),
    { camera: 'quarter', duration: 3.6 },
  ),
  supination: cycle(
    join(SEATED_LOWER, torso(8, 4), arms(-20, -10, -84), twistHands(0), legs(-85, 90, 6, 0)),
    join(SEATED_LOWER, torso(8, 4), arms(-20, -10, -84), twistHands(80), legs(-85, 90, 6, 0)),
    { camera: 'quarter', duration: 3.6 },
  ),

  // ---------------- core ----------------
  bird_dog: custom(
    [
      [0, QUAD, 0.3],
      [0.25, QUAD, 0.3],
      [0.5, BIRD_L, 0.6],
      [0.75, BIRD_R, 0.6],
      [1, QUAD, 0.3],
    ],
    { camera: 'quarter', surface: 'floor', duration: 6 },
  ),
  hanging_leg_raise: cycle(
    join(bodyRot([0, 0, 0], [0, 0.4, 0]), arms(-172, 4, -10), legs(-98, 4, 4, 12), torso(8, 4, -4)),
    join(bodyRot([0, 0, 0], [0, 0.4, 0]), arms(-172, 4, -8), legs(-4, 6, 4, 12), torso(0, 0, -6)),
    { camera: 'quarter', duration: 4.4 },
  ),
  cable_crunch: cycle(
    join(KNEEL, legs(0, 96, 4, 36), torso(42, 18), arms(-150, 10, -104)),
    join(KNEEL, legs(0, 96, 4, 36), torso(6, 2), arms(-150, 10, -104)),
    { camera: 'side', surface: 'floor', duration: 4.2 },
  ),
  machine_crunch: cycle(
    join(SEATED_LOWER, torso(40, 16), arms(-30, 20, -100), legs(-85, 90, 6, 0)),
    join(SEATED_LOWER, torso(2, 0), arms(-30, 20, -100), legs(-85, 90, 6, 0)),
    { camera: 'side', duration: 4.2 },
  ),

  // ---------------- legs ----------------
  front_squat: cycle(
    join(STAND, torso(0, 0), arms(-46, 6, -132), legs(0, 0, 6)),
    join(bodyRot([0, 0, 0], [0, -0.51, 0.06]), torso(16, 6, -6), arms(-46, 6, -132), legs(-98, 108, 9, -24)),
    { camera: 'quarter', duration: 5, anchor: 'hands', start: 'top' },
  ),
  bodyweight_squat: cycle(
    join(STAND, torso(0, 0), arms(-86, 6, -10), legs(0, 0, 6)),
    join(bodyRot([0, 0, 0], [0, -0.51, 0.05]), torso(18, 6, -8), arms(-86, 6, -10), legs(-98, 108, 9, -24)),
    { camera: 'quarter', duration: 5, start: 'top' },
  ),
  hack_squat: cycle(
    join(bodyRot([0, 0, 0], [0, -0.18, 0]), torso(0, 0), arms(-30, 10, -100), legs(-52, 66, 8, -6)),
    join(bodyRot([0, 0, 0], [0, -0.56, 0]), torso(0, 0), arms(-30, 10, -100), legs(-96, 110, 8, -10)),
    { camera: 'side', duration: 4.6, start: 'top' },
  ),
  single_leg_rdl: cycle(
    join(STAND, torso(4, 0), arms(-4, -8, -6), { thighL: [0, 0, 3], shinL: [4, 0, 0], thighR: [0, 0, -3], shinR: [4, 0, 0] }),
    join(bodyRot([48, 0, 0], [0, -0.1, -0.05]), torso(10, 6), arms(-64, -8, -6), { thighL: [-56, 0, 4], shinL: [14, 0, 0], footL: [-16, 0, 0], thighR: [27, 0, -4], shinR: [6, 0, 0], footR: [30, 0, 0] }),
    { camera: 'side', duration: 5, surface: 'floor', start: 'top' },
  ),
  good_morning: cycle(
    join(STAND, torso(2, 0), arms(-58, 44, -126), legs(0, 0, 5)),
    join(bodyRot([50, 0, 0], [0, -0.18, -0.08]), torso(8, 6), arms(-58, 44, -126), legs(-90, 48, 6, -18)),
    { camera: 'side', duration: 5, surface: 'floor', anchor: 'back', start: 'top' },
  ),
  glute_ham_raise: cycle(
    join(KNEEL, legs(0, 96, 4, 36), torso(0, 0), arms(-24, 8, -118)),
    join(bodyRot([80, 0, 0], [0, -0.78, 0]), legs(0, 4, 6, 30), torso(0, 0), arms(-24, 8, -118)),
    { camera: 'side', surface: 'floor', duration: 5, start: 'top' },
  ),
  single_leg_glute_bridge: cycle(
    join(bodyRot([-90, 0, 0], [0, -0.72, 0]), torso(-6, -4, 0), arms(0, 16, -10), { thighL: [-30, 0, 8], shinL: [105, 0, 0], footL: [0, 0, 0], thighR: [-45, 0, -8], shinR: [8, 0, 0], footR: [20, 0, 0] }),
    join(SUPINE_FLOOR, torso(0, 0, 0), arms(0, 16, -10), { thighL: [-35, 0, 8], shinL: [100, 0, 0], footL: [0, 0, 0], thighR: [-35, 0, -8], shinR: [8, 0, 0], footR: [20, 0, 0] }),
    { camera: 'quarter', surface: 'floor', duration: 4.6 },
  ),
  hip_abduction_machine: cycle(
    join(SEATED_LOWER, torso(-2, 0), arms(-30, 10, -72), legs(-84, 88, 34, 0)),
    join(SEATED_LOWER, torso(-2, 0), arms(-30, 10, -72), legs(-84, 88, 6, 0)),
    { camera: 'front', duration: 4 },
  ),
  leg_press_calf_raise: cycle(
    join(bodyRot([-68, 0, 0], [0, -0.3, 0.02]), torso(4), arms(-18, 20, -44), legs(-20, 30, 8, 20)),
    join(bodyRot([-68, 0, 0], [0, -0.3, 0.02]), torso(4), arms(-18, 20, -44), legs(-20, 30, 8, -12)),
    { camera: 'side', surface: 'bench', duration: 3.4 },
  ),

  // ---------------- variation pass: different position, grip or lever ----------------
  db_bench_press: cycle(
    join(SUPINE, arms(-86, -10, -14), legs(20, 30, 8, 0), torso(0, 2)),
    join(SUPINE, arms(-32, -10, -98), legs(20, 30, 8, 0), torso(0, 2)),
    { camera: 'quarter', surface: 'bench', duration: 5, start: 'top' },
  ),
  incline_db_press: cycle(
    join(bodyRot([-64, 0, 0], [0, -0.3, 0.02]), arms(-76, -10, -14), legs(-5, 65, 8, 0), torso(0, 2)),
    join(bodyRot([-64, 0, 0], [0, -0.3, 0.02]), arms(-26, -10, -98), legs(-5, 65, 8, 0), torso(0, 2)),
    { camera: 'quarter', surface: 'bench', duration: 5, start: 'top' },
  ),
  tbar_row: cycle(
    join(bodyRot([58, 0, 0], [0, -0.15, -0.06]), torso(6, 4), arms(-52, -16, -110), legs(-72, 36, 10, -14)),
    join(bodyRot([58, 0, 0], [0, -0.15, -0.06]), torso(6, 4), arms(-52, -16, -8), legs(-72, 36, 10, -14)),
    { camera: 'side', surface: 'floor', duration: 4.4 },
  ),
  rear_delt_fly: cycle(
    join(bodyRot([0, 0, 0], [0, -0.07, -0.04]), torso(58, 10, -16), arms(0, 88, -14), legs(-36, 42, 6)),
    join(bodyRot([0, 0, 0], [0, -0.07, -0.04]), torso(58, 10, -16), arms(0, -2, -12), legs(-36, 42, 6)),
    { camera: 'quarter', surface: 'floor', duration: 4.2 },
  ),
  smith_squat: cycle(
    join(STAND, torso(2, 0), arms(-58, 44, -126), legs(0, 0, 8)),
    join(bodyRot([0, 0, 0], [0, -0.46, 0.1]), torso(12, 4, -6), arms(-58, 44, -126), legs(-92, 100, 10, -20)),
    { camera: 'quarter', duration: 5, anchor: 'back', start: 'top' },
  ),
  reverse_lunge: cycle(
    join(STAND, torso(2, 0), arms(0, -12, -10), legs(0, 0, 4)),
    join(bodyRot([0, 0, 0], [0, -0.42, 0]), torso(4, 2), arms(0, -12, -10), { thighL: [-86, 0, 4], shinL: [96, 0, 0], thighR: [12, 0, -4], shinR: [80, 0, 0], footR: [34, 0, 0] }),
    { camera: 'side', duration: 5, surface: 'floor', start: 'top' },
  ),
  walking_lunge: cycle(
    join(STAND, torso(6, 0), arms(0, -12, -10), legs(0, 0, 4)),
    join(bodyRot([0, 0, 0], [0, -0.42, 0.02]), torso(12, 2), arms(0, -12, -10), { thighL: [-86, 0, 4], shinL: [96, 0, 0], thighR: [16, 0, -4], shinR: [72, 0, 0], footR: [34, 0, 0] }),
    { camera: 'quarter', duration: 5, surface: 'floor', start: 'top' },
  ),
  split_squat: cycle(
    join(STAND, torso(2, 0), arms(0, -12, -92), legs(0, 0, 4)),
    join(bodyRot([0, 0, 0], [0, -0.42, 0.06]), torso(10, 3), arms(0, -12, -92), { thighL: [-88, 0, 4], shinL: [96, 0, 0], thighR: [18, 0, -4], shinR: [68, 0, 0], footR: [32, 0, 0] }),
    { camera: 'quarter', duration: 5, surface: 'floor', start: 'top' },
  ),
  rope_pushdown: cycle(
    join(STAND, torso(8, 3), arms(0, -18, -6), legs(0, 0, 4)),
    join(STAND, torso(6, 1), arms(0, -8, -108), legs(0, 0, 4)),
    { camera: 'quarter', duration: 4 },
  ),
  single_arm_pushdown: cycle(
    join(STAND, torso(8, 4), arms(-6, -14, -92), { upperArmR: [0, 0, 14], forearmR: [-8, 0, 0], handR: [0, 0, 0] }),
    join(STAND, torso(8, 4), arms(-6, -14, -92), { upperArmR: [0, 0, 14], forearmR: [-108, 0, 0], handR: [0, 0, 0] }),
    { camera: 'quarter', duration: 4 },
  ),
  alt_db_curl: custom(
    [
      [0, join(STAND, torso(0, 0), { upperArmL: [-4, 0, -12], forearmL: [-126, 0, 0], upperArmR: [-2, 0, 12], forearmR: [-8, 0, 0], handL: [0, 0, 0], handR: [0, 0, 0] }), 0.8],
      [0.25, join(STAND, torso(0, 0), { upperArmL: [-2, 0, -12], forearmL: [-8, 0, 0], upperArmR: [-4, 0, 12], forearmR: [-126, 0, 0], handL: [0, 0, 0], handR: [0, 0, 0] }), 0.8],
      [0.5, join(STAND, torso(0, 0), { upperArmL: [-4, 0, -12], forearmL: [-126, 0, 0], upperArmR: [-2, 0, 12], forearmR: [-8, 0, 0], handL: [0, 0, 0], handR: [0, 0, 0] }), 0.8],
      [0.75, join(STAND, torso(0, 0), { upperArmL: [-2, 0, -12], forearmL: [-8, 0, 0], upperArmR: [-4, 0, 12], forearmR: [-126, 0, 0], handL: [0, 0, 0], handR: [0, 0, 0] }), 0.8],
      [1, join(STAND, torso(0, 0), { upperArmL: [-4, 0, -12], forearmL: [-126, 0, 0], upperArmR: [-2, 0, 12], forearmR: [-8, 0, 0], handL: [0, 0, 0], handR: [0, 0, 0] }), 0.8],
    ],
    { camera: 'quarter', duration: 4.4 },
  ),
  banded_lateral_walk: cycle(
    join(bodyRot([0, 0, 0], [0, -0.27, 0]), torso(6, 0), arms(-34, 18, -78), legs(-62, 76, 24, 0)),
    join(bodyRot([0, 0, 0], [0, -0.27, 0]), torso(6, 0), arms(-34, 18, -78), legs(-62, 76, 10, 0)),
    { camera: 'front', surface: 'floor', duration: 4.2 },
  ),
  cable_hip_adduction: cycle(
    join(STAND, torso(2, 4, 0, 0, 4), arms(-14, 30, -88), { thighL: [-4, 0, -4], shinL: [6, 0, 0], footL: [0, 0, 0], thighR: [0, 0, -2], shinR: [4, 0, 0], footR: [0, 0, 0] }),
    join(STAND, torso(2, 4, 0, 0, 4), arms(-14, 30, -88), { thighL: [-4, 0, 26], shinL: [6, 0, 0], footL: [0, 0, 0], thighR: [0, 0, -2], shinR: [4, 0, 0], footR: [0, 0, 0] }),
    { camera: 'front', duration: 4 },
  ),
  single_leg_calf_raise: cycle(
    join(bodyRot([0, 0, 0], [0, 0.06, 0]), torso(0, 0), arms(0, -12, -8), { thighL: [0, 0, 3], shinL: [0, 0, 0], footL: [40, 0, 0], thighR: [-34, 0, -5], shinR: [66, 0, 0], footR: [16, 0, 0] }),
    join(bodyRot([0, 0, 0], [0, 0, 0]), torso(0, 0), arms(0, -12, -8), { thighL: [0, 0, 3], shinL: [0, 0, 0], footL: [0, 0, 0], thighR: [-34, 0, -5], shinR: [66, 0, 0], footR: [16, 0, 0] }),
    { camera: 'side', duration: 3.4, surface: 'floor' },
  ),
  suitcase_carry: custom(
    [
      [0, join(bodyRot([0, 0, 0], [0, -0.01, 0]), torso(2, 0, 0, 0, 5), { upperArmL: [0, 0, -8], forearmL: [-6, 0, 0], upperArmR: [0, 0, 16], forearmR: [-22, 0, 0], handL: [0, 0, 0], handR: [0, 0, 0] }, { thighL: [-20, 0, 3], shinL: [14, 0, 0], thighR: [14, 0, -3], shinR: [6, 0, 0], footL: [0, 0, 0], footR: [10, 0, 0] }), 0.4],
      [0.25, join(bodyRot([0, 0, 0], [0, 0.01, 0]), torso(2, 0, 0, 0, 5), { upperArmL: [0, 0, -8], forearmL: [-6, 0, 0], upperArmR: [0, 0, 16], forearmR: [-22, 0, 0], handL: [0, 0, 0], handR: [0, 0, 0] }, { thighL: [0, 0, 3], shinL: [4, 0, 0], thighR: [-10, 0, -3], shinR: [24, 0, 0], footL: [4, 0, 0], footR: [0, 0, 0] }), 0.45],
      [0.5, join(bodyRot([0, 0, 0], [0, -0.01, 0]), torso(2, 0, 0, 0, 5), { upperArmL: [0, 0, -8], forearmL: [-6, 0, 0], upperArmR: [0, 0, 16], forearmR: [-22, 0, 0], handL: [0, 0, 0], handR: [0, 0, 0] }, { thighL: [14, 0, 3], shinL: [6, 0, 0], thighR: [-20, 0, -3], shinR: [14, 0, 0], footL: [10, 0, 0], footR: [0, 0, 0] }), 0.4],
      [0.75, join(bodyRot([0, 0, 0], [0, 0.01, 0]), torso(2, 0, 0, 0, 5), { upperArmL: [0, 0, -8], forearmL: [-6, 0, 0], upperArmR: [0, 0, 16], forearmR: [-22, 0, 0], handL: [0, 0, 0], handR: [0, 0, 0] }, { thighL: [-10, 0, 3], shinL: [24, 0, 0], thighR: [0, 0, -3], shinR: [4, 0, 0], footL: [0, 0, 0], footR: [4, 0, 0] }), 0.45],
      [1, join(bodyRot([0, 0, 0], [0, -0.01, 0]), torso(2, 0, 0, 0, 5), { upperArmL: [0, 0, -8], forearmL: [-6, 0, 0], upperArmR: [0, 0, 16], forearmR: [-22, 0, 0], handL: [0, 0, 0], handR: [0, 0, 0] }, { thighL: [-20, 0, 3], shinL: [14, 0, 0], thighR: [14, 0, -3], shinR: [6, 0, 0], footL: [0, 0, 0], footR: [10, 0, 0] }), 0.4],
    ],
    { camera: 'quarter', duration: 3.2 },
  ),
  cross_body_hammer: custom(
    [
      [0, join(STAND, torso(0, 0), { upperArmL: [0, 0, -10], forearmL: [-8, 0, 0], handL: [0, 0, 0], upperArmR: [-4, -78, 10], forearmR: [-6, 0, 0], handR: [0, 0, 0] }), 0.15],
      [0.5, join(STAND, torso(2, 2, 0, 4), { upperArmL: [0, 0, -10], forearmL: [-8, 0, 0], handL: [0, 0, 0], upperArmR: [-10, -78, 34], forearmR: [-124, 0, 0], handR: [0, 0, 0] }), 1],
      [0.75, join(STAND, torso(2, 2, 0, 4), { upperArmL: [0, 0, -10], forearmL: [-8, 0, 0], handL: [0, 0, 0], upperArmR: [-10, -78, 34], forearmR: [-124, 0, 0], handR: [0, 0, 0] }), 0.8],
      [1, join(STAND, torso(0, 0), { upperArmL: [0, 0, -10], forearmL: [-8, 0, 0], handL: [0, 0, 0], upperArmR: [-4, -78, 10], forearmR: [-6, 0, 0], handR: [0, 0, 0] }), 0.15],
    ],
    { camera: 'front', duration: 4.4 },
  ),
  cable_lateral_raise: cycle(
    join(STAND, torso(0, 0, 0, 0, -4), { upperArmL: [0, 0, -10], forearmL: [-8, 0, 0], handL: [0, 0, 0], upperArmR: [0, 0, -82], forearmR: [-10, 0, 0], handR: [0, 0, 0] }),
    join(STAND, torso(0, 0), { upperArmL: [0, 0, -10], forearmL: [-8, 0, 0], handL: [0, 0, 0], upperArmR: [0, 0, 10], forearmR: [-8, 0, 0], handR: [0, 0, 0] }),
    { camera: 'front', duration: 4.2 },
  ),
  machine_lateral_raise: cycle(
    join(SEATED_LOWER, torso(0, 0), arms(0, 80, -12), legs(-85, 90, 6, 0)),
    join(SEATED_LOWER, torso(0, 0), arms(0, 10, -10), legs(-85, 90, 6, 0)),
    { camera: 'front', duration: 4.2 },
  ),
  clamshell: cycle(
    join(bodyRot([0, 0, -90], [0, -0.76, 0]), torso(0, 0, 0, 0, -2), arms(-56, -36, -68), { thighL: [-52, 0, 0], shinL: [96, 0, 0], footL: [0, 0, 0], thighR: [-52, 0, -34], shinR: [96, 0, 0], footR: [0, 0, 0] }),
    join(bodyRot([0, 0, -90], [0, -0.76, 0]), torso(0, 0, 0, 0, -2), arms(-56, -36, -68), { thighL: [-52, 0, 0], shinL: [96, 0, 0], footL: [0, 0, 0], thighR: [-52, 0, -4], shinR: [96, 0, 0], footR: [0, 0, 0] }),
    { camera: 'front', surface: 'floor', duration: 4 },
  ),
};

export function motionFor(pattern: Pattern, exerciseId?: string): MotionSpec {
  const spec = (exerciseId ? EXERCISE_MOTION_OVERRIDES[exerciseId] : undefined) ?? EXERCISE_MOTIONS[pattern] ?? EXERCISE_MOTIONS.curl;
  return spec;
}

export function sampleMotion(spec: MotionSpec, t: number): { pose: RigPose; effort: number } {
  const time = ((t % 1) + 1) % 1;
  const keys = spec.keys;
  let i = 0;
  while (i < keys.length - 1 && time >= keys[i + 1].t) i += 1;
  const a = keys[i];
  const b = keys[Math.min(i + 1, keys.length - 1)];
  const span = b.t - a.t;
  const raw = span > 0 ? (time - a.t) / span : 0;
  const f = raw * raw * (3 - 2 * raw);
  const pose: RigPose = {};
  const names = new Set([...Object.keys(a.pose), ...Object.keys(b.pose)]);
  for (const name of names) {
    if (name === 'rootPos') {
      const av = a.pose.rootPos ?? [0, 0, 0];
      const bv = b.pose.rootPos ?? [0, 0, 0];
      pose.rootPos = [lerp(av[0], bv[0], f), lerp(av[1], bv[1], f), lerp(av[2], bv[2], f)];
    } else {
      const av = a.pose[name] ?? [0, 0, 0];
      const bv = b.pose[name] ?? [0, 0, 0];
      pose[name] = [lerp(av[0], bv[0], f), lerp(av[1], bv[1], f), lerp(av[2], bv[2], f)];
    }
  }
  return { pose, effort: lerp(a.effort, b.effort, f) };
}

function lerp(a: number, b: number, f: number): number {
  return a + (b - a) * f;
}

export const MOTION_PATTERN_COUNT = Object.keys(EXERCISE_MOTIONS).length;
