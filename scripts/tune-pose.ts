// Prints joint heights for a candidate pose. Usage:
// bun scripts/tune-pose.ts '{"root":[48,0,0],"rootPos":[0,-0.36,-0.12],...}'
import * as THREE from 'three';
import { ExerciseRig, RIG_BONES } from '../src/lib/exerciseRig';

const rig = new ExerciseRig('male', new THREE.Object3D(), new THREE.Object3D());
const poses = process.argv.slice(2).map((arg) => JSON.parse(arg) as Record<string, number[]>);
const v = new THREE.Vector3();
const f = (n: number) => n.toFixed(2);
for (const pose of poses) {
  rig.setPose(pose);
  const row: string[] = [];
  for (const b of RIG_BONES) {
    const name = b.name === 'upperArmL' || b.name === 'forearmL' ? b.name : ['root', 'chest', 'head', 'handL', 'handR', 'shinL', 'footL', 'footR', 'upperArmL'].includes(b.name) ? b.name : '';
    if (!name) continue;
    rig.boneWorld(name, v);
    row.push(`${name}=(${f(v.x)},${f(v.y)},${f(v.z)})`);
  }
  console.log(row.join(' '));
}
