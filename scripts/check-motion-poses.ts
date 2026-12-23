// Pose sanity check for per-exercise motion overrides.
// Prints the world height (y) of key joints at each keyframe so floor contact, floating
// and below-floor mistakes can be checked without looking at screenshots.
// Run with: bun scripts/check-motion-poses.ts [exerciseId ...]
import * as THREE from 'three';
import { ExerciseRig, RIG_BONES } from '../src/lib/exerciseRig';
import { EXERCISES } from '../src/data/metadata';
import { EXERCISE_MOTION_OVERRIDES, motionFor } from '../src/data/exerciseMotions';

const rig = new ExerciseRig('male', new THREE.Object3D(), new THREE.Object3D());
const ids = process.argv.slice(2);
const targets = ids.length > 0 ? EXERCISES.filter((e) => ids.includes(e.id)) : EXERCISES.filter((e) => e.id in EXERCISE_MOTION_OVERRIDES);
const v = new THREE.Vector3();
const y = (name: string) => { rig.boneWorld(name, v); return +v.y.toFixed(2); };
const f = (n: number) => n.toFixed(2);

let serious = 0;
for (const exercise of targets) {
  const override = exercise.id in EXERCISE_MOTION_OVERRIDES;
  const spec = motionFor(exercise.pattern, exercise.id);
  console.log(`\n${exercise.id}${override ? ' (override)' : ' (pattern ' + exercise.pattern + ')'} camera=${spec.camera} surface=${spec.surface ?? 'none'}`);
  for (const key of spec.keys) {
    rig.setPose(key.pose);
    const ys: Record<string, number> = {};
    for (const b of RIG_BONES) ys[b.name] = y(b.name);
    const minY = Math.min(...Object.values(ys));
    const worst = Object.entries(ys).sort((a, b) => a[1] - b[1])[0];
    const flag = minY < -0.06 ? ` BELOW-FLOOR(${worst[0]} ${f(minY)})` : '';
    if (flag) serious += 1;
    console.log(`  t=${f(key.t)} pelvis=${f(ys.root)} head=${f(ys.head)} handL=${f(ys.handL)} handR=${f(ys.handR)} footL=${f(ys.footL)} footR=${f(ys.footR)} kneeL=${f(ys.shinL)}${flag}`);
  }
}
console.log(`\nSerious below-floor keys: ${serious}`);
