// Catalogue integrity check. Run with: bun scripts/validate.ts
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { EXERCISES, EXERCISE_BY_ID, validateCatalogue, exercisesForMuscle, filterExercises, expandMuscle, GROUP_ALIASES } from '../src/data/metadata';
import { MUSCLES } from '../src/data/muscles';
import { ANATOMY_MUSCLE_GROUPS, anatomyGroupsForMuscle, anatomyMuscleIdsForGroup } from '../src/data/visualAssets';
import visualAssetManifest from '../src/data/visualAssetManifest.json';

const problems = validateCatalogue();

// Check every muscle has at least one primary exercise or is disclosed as having none.
const noPrimary = MUSCLES.filter((m) => exercisesForMuscle(m.id).filter((x) => x.role === 'primary').length === 0).map((m) => m.id);
const noAny = MUSCLES.filter((m) => exercisesForMuscle(m.id).length === 0).map((m) => m.id);

// Count primary-listed vs actually resolved
const byRegion: Record<string, number> = {};
MUSCLES.forEach((m) => { byRegion[m.region] = (byRegion[m.region] ?? 0) + 1; });

console.log('Muscles in registry:', MUSCLES.length, JSON.stringify(byRegion));
console.log('Muscles with superficial layer:', MUSCLES.filter((m) => m.layer === 'superficial').length, 'deep:', MUSCLES.filter((m) => m.layer === 'deep').length);
console.log('Muscles with any exercise link:', MUSCLES.length - noAny.length, 'without any link:', noAny);
console.log('Muscles with no primary exercise:', noPrimary.length, noPrimary.join(', ') || '(none)');
console.log('Exercises:', EXERCISES.length);
const unmappedAnatomyRecords = MUSCLES.filter((muscle) => anatomyGroupsForMuscle(muscle.id).length === 0).map((muscle) => muscle.id);
const groupsWithoutRegistry = ANATOMY_MUSCLE_GROUPS.filter((group) => anatomyMuscleIdsForGroup(group.key).length === 0).map((group) => group.key);
const knownMuscleIds = new Set(MUSCLES.map((muscle) => muscle.id));
const unknownGroupMappings = ANATOMY_MUSCLE_GROUPS.flatMap((group) => anatomyMuscleIdsForGroup(group.key).filter((id) => !knownMuscleIds.has(id)).map((id) => `${group.key} -> ${id}`));
console.log(`Anatomy catalog muscle groups: ${ANATOMY_MUSCLE_GROUPS.length}; STRIVE records mapped: ${MUSCLES.length - unmappedAnatomyRecords.length}/${MUSCLES.length}.`);
console.log('STRIVE records without a grouped mesh:', unmappedAnatomyRecords.join(', ') || '(none)');
console.log('Source groups without a STRIVE record:', groupsWithoutRegistry.join(', ') || '(none)');
console.log('Unique exercise ids:', Object.keys(EXERCISE_BY_ID).length);
console.log('Compound / isolation / cardio / mobility:', EXERCISES.filter((e) => e.category === 'compound').length, EXERCISES.filter((e) => e.category === 'isolation').length, EXERCISES.filter((e) => e.category === 'cardio').length, EXERCISES.filter((e) => e.category === 'mobility').length);
console.log('Group aliases:', Object.keys(GROUP_ALIASES).join(', '));
console.log('Validation problems:', problems.length === 0 ? 'none' : problems.join('\n  '));

// Muscle and region filters: each region chip must return its exercises, and each muscle filter must return
// exactly the exercises that name that muscle directly or through a group alias.
const filterProblems: string[] = [];
const regionCounts: Record<string, number> = {};
for (const region of [...new Set(MUSCLES.map((m) => m.region))]) {
  const matched = filterExercises({ muscle: region });
  regionCounts[region] = matched.length;
  if (matched.length === 0) filterProblems.push(`Region filter "${region}" returns 0 exercises.`);
}
for (const m of MUSCLES) {
  const direct = EXERCISES.filter((e) => [...e.primary, ...e.secondary, ...(e.stabilizers ?? [])].some((x) => expandMuscle(x).includes(m.id)));
  const viaFilter = filterExercises({ muscle: m.id });
  if (viaFilter.length !== direct.length) filterProblems.push(`Muscle filter "${m.id}" returns ${viaFilter.length}; expected ${direct.length}.`);
}
for (const alias of Object.keys(GROUP_ALIASES)) {
  if (filterExercises({ muscle: alias }).length === 0) filterProblems.push(`Group filter "${alias}" returns 0 exercises.`);
}
const chest = filterExercises({ muscle: 'chest' }).map((e) => e.id);
for (const required of ['bb_bench_press', 'db_bench_press', 'incline_db_press', 'decline_bb_bench', 'cable_crossover', 'low_to_high_fly', 'high_to_low_fly', 'pec_deck', 'chest_dip', 'pushup']) {
  if (!chest.includes(required)) filterProblems.push(`Chest filter does not include ${required}.`);
}
const back = filterExercises({ muscle: 'back' }).map((e) => e.id);
for (const required of ['lat_pulldown', 'pullup', 'bb_row', 'db_row', 'seated_cable_row', 'tbar_row', 'straight_arm_pulldown', 'chest_supported_row', 'reverse_fly', 'back_extension']) {
  if (!back.includes(required)) filterProblems.push(`Back filter does not include ${required}.`);
}
console.log('Exercises by region filter:', JSON.stringify(regionCounts));
console.log('Muscle filter problems:', filterProblems.length === 0 ? 'none' : filterProblems.join('\n  '));
// report pattern usage
const patterns: Record<string, number> = {};
EXERCISES.forEach((e) => { patterns[e.pattern] = (patterns[e.pattern] ?? 0) + 1; });
console.log('Distinct animation patterns used:', Object.keys(patterns).length);

const assetIssues: string[] = [];
if (unknownGroupMappings.length > 0) assetIssues.push(`Anatomy group mappings reference unknown STRIVE muscle ids: ${unknownGroupMappings.join(', ')}.`);
const manifestById = new Map(visualAssetManifest.exercises.map((entry) => [entry.exerciseId, entry]));
if (manifestById.size !== EXERCISES.length) assetIssues.push(`Manifest has ${manifestById.size} unique exercise ids; catalog has ${EXERCISES.length}.`);
for (const exercise of EXERCISES) {
  const entry = manifestById.get(exercise.id);
  if (!entry) { assetIssues.push(`${exercise.id}: missing animation manifest record.`); continue; }
  for (const gender of ['male', 'female'] as const) {
    const asset = entry[gender];
    const onDisk = existsSync(join(process.cwd(), 'public', ...asset.path.replace(/^\//, '').split('/')));
    const expected = onDisk ? 'present-unreviewed' : 'missing';
    if (asset.assetStatus !== expected) assetIssues.push(`${exercise.id} (${gender}): assetStatus is ${asset.assetStatus}; file check says ${expected}.`);
    if (asset.licenseReview !== 'pending' && asset.licenseReview !== 'passed' && asset.licenseReview !== 'failed') assetIssues.push(`${exercise.id} (${gender}): invalid license review status.`);
  }
  for (const [check, status] of Object.entries(entry.verification)) {
    if (!['pending', 'passed', 'failed'].includes(status)) assetIssues.push(`${exercise.id}: invalid ${check} status (${status}).`);
  }
}
const anatomyPresent = (['male', 'female'] as const).filter((gender) => {
  const entry = visualAssetManifest.anatomy[gender];
  const onDisk = existsSync(join(process.cwd(), 'public', ...entry.path.replace(/^\//, '').split('/')));
  const expected = onDisk ? 'present-unreviewed' : 'missing';
  if (entry.assetStatus !== expected) assetIssues.push(`${gender} anatomy: manifest status does not match file presence.`);
  return onDisk;
}).length;
const maleAnimationsPresent = visualAssetManifest.exercises.filter((entry) => entry.male.assetStatus !== 'missing').length;
const femaleAnimationsPresent = visualAssetManifest.exercises.filter((entry) => entry.female.assetStatus !== 'missing').length;
console.log(`Anatomy GLBs: ${anatomyPresent}/2 present; exercise animation GLBs: male ${maleAnimationsPresent}/${EXERCISES.length}, female ${femaleAnimationsPresent}/${EXERCISES.length}.`);
console.log('Visual asset manifest problems:', assetIssues.length === 0 ? 'none' : assetIssues.join('\n  '));

// Procedural 3D exercise demonstrations: every exercise pattern needs a valid motion.
const motionIssues: string[] = [];
const { EXERCISE_MOTIONS, EXERCISE_MOTION_OVERRIDES, motionFor, sampleMotion } = await import('../src/data/exerciseMotions');
const { RIG_BONES } = await import('../src/lib/exerciseRig');
const boneNames = new Set(['root', 'rootPos', ...RIG_BONES.map((b) => b.name)]);
const patternsUsed = new Set(EXERCISES.map((e) => e.pattern));
for (const pattern of patternsUsed) {
  if (!(pattern in EXERCISE_MOTIONS)) { motionIssues.push(`pattern ${pattern} has no motion spec`); continue; }
}
for (const [pattern, spec] of Object.entries(EXERCISE_MOTIONS)) {
  if (!patternsUsed.has(pattern as never)) motionIssues.push(`motion spec ${pattern} is not used by any exercise`);
  if (spec.keys.length < 2) motionIssues.push(`${pattern}: fewer than 2 keys`);
  if (Math.abs(spec.keys[0].t) > 1e-6 || Math.abs(spec.keys[spec.keys.length - 1].t - 1) > 1e-6) motionIssues.push(`${pattern}: keys must run from 0 to 1`);
  if (spec.keys.some((k, i) => i > 0 && k.t <= spec.keys[i - 1].t)) motionIssues.push(`${pattern}: key times must increase`);
  if (!(spec.duration > 0.5)) motionIssues.push(`${pattern}: duration too short`);
  for (const key of spec.keys) {
    if (!Number.isFinite(key.effort) || key.effort < 0 || key.effort > 1) motionIssues.push(`${pattern}: effort out of range`);
    for (const [name, value] of Object.entries(key.pose)) {
      if (!boneNames.has(name)) motionIssues.push(`${pattern}: unknown pose key ${name}`);
      if (!Array.isArray(value) || value.some((n) => !Number.isFinite(n))) motionIssues.push(`${pattern}: non-finite angle in ${name}`);
      else if (Math.abs(value[0]) > 200 || Math.abs(value[1]) > 190 || Math.abs(value[2]) > 190) motionIssues.push(`${pattern}: angle out of plausible range in ${name} (${value.join(',')})`);
    }
  }
  for (let step = 0; step <= 20; step += 1) {
    const sample = sampleMotion(spec, step / 20);
    if (!Number.isFinite(sample.effort)) motionIssues.push(`${pattern}: non-finite sampled effort`);
    for (const [name, value] of Object.entries(sample.pose)) {
      if (value.some((n) => !Number.isFinite(n))) motionIssues.push(`${pattern}: non-finite sampled value in ${name}`);
    }
  }
}
for (const exercise of EXERCISES) {
  const spec = motionFor(exercise.pattern, exercise.id);
  if (spec.phaseProgress.length !== exercise.phases.length + 1) motionIssues.push(`${exercise.id}: phase timing count does not match phases`);
}
// Per-exercise overrides must belong to a real exercise and be valid motions.
const exerciseIds = new Set(EXERCISES.map((e) => e.id));
for (const [id, spec] of Object.entries(EXERCISE_MOTION_OVERRIDES)) {
  if (!exerciseIds.has(id)) motionIssues.push(`motion override ${id} is not an exercise id`);
  if (spec.keys.length < 2) motionIssues.push(`override ${id}: fewer than 2 keys`);
  if (Math.abs(spec.keys[0].t) > 1e-6 || Math.abs(spec.keys[spec.keys.length - 1].t - 1) > 1e-6) motionIssues.push(`override ${id}: keys must run from 0 to 1`);
  if (spec.keys.some((k, i) => i > 0 && k.t <= spec.keys[i - 1].t)) motionIssues.push(`override ${id}: key times must increase`);
  if (!(spec.duration > 0.5)) motionIssues.push(`override ${id}: duration too short`);
  for (const key of spec.keys) {
    for (const [name, value] of Object.entries(key.pose)) {
      if (!boneNames.has(name)) motionIssues.push(`override ${id}: unknown pose key ${name}`);
      if (!Array.isArray(value) || value.some((n) => !Number.isFinite(n))) motionIssues.push(`override ${id}: non-finite angle in ${name}`);
      else if (Math.abs(value[0]) > 200 || Math.abs(value[1]) > 190 || Math.abs(value[2]) > 190) motionIssues.push(`override ${id}: angle out of plausible range in ${name} (${value.join(',')})`);
    }
  }
}
console.log(`Per-exercise motion overrides: ${Object.keys(EXERCISE_MOTION_OVERRIDES).length}`);
console.log(`Exercise motion patterns: ${patternsUsed.size} used / ${Object.keys(EXERCISE_MOTIONS).length} defined; motion problems: ${motionIssues.length === 0 ? 'none' : motionIssues.join('\n  ')}`);
if (problems.length > 0 || assetIssues.length > 0 || motionIssues.length > 0 || filterProblems.length > 0) process.exit(1);
