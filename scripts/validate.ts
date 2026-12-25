// Reference data integrity check. Run with: bun scripts/validate.ts
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { EXERCISES, EXERCISE_BY_ID, validateCatalogue, exercisesForMuscle, filterExercises, expandMuscle, GROUP_ALIASES } from '../src/data/metadata';
import { MUSCLES } from '../src/data/muscles';
import { FOODS } from '../src/data/foods';
import { ANATOMY_MUSCLE_GROUPS, anatomyGroupsForMuscle, anatomyMuscleIdsForGroup } from '../src/data/visualAssets';

const problems = validateCatalogue();
const noPrimary = MUSCLES.filter((m) => exercisesForMuscle(m.id).filter((x) => x.role === 'primary').length === 0).map((m) => m.id);
console.log('Muscles:', MUSCLES.length, '| Exercises:', EXERCISES.length, '| Foods:', FOODS.length);
console.log('Unique exercise ids:', Object.keys(EXERCISE_BY_ID).length);
console.log('Catalogue problems:', problems.length === 0 ? 'none' : problems.join('\n  '));

const filterProblems: string[] = [];
for (const region of [...new Set(MUSCLES.map((m) => m.region))]) {
  if (filterExercises({ muscle: region }).length === 0) filterProblems.push(`Region filter "${region}" returns 0 exercises.`);
}
for (const m of MUSCLES) {
  const direct = EXERCISES.filter((e) => [...e.primary, ...e.secondary, ...(e.stabilizers ?? [])].some((x) => expandMuscle(x).includes(m.id)));
  if (filterExercises({ muscle: m.id }).length !== direct.length) filterProblems.push(`Muscle filter "${m.id}" does not match direct links.`);
}
for (const alias of Object.keys(GROUP_ALIASES)) if (filterExercises({ muscle: alias }).length === 0) filterProblems.push(`Group filter "${alias}" returns 0 exercises.`);
console.log('Filter problems:', filterProblems.length === 0 ? 'none' : filterProblems.join('\n  '));

const foodProblems: string[] = [];
for (const f of FOODS) {
  if (!(f.priceInr > 0) || !(f.calories >= 0) || !f.name) foodProblems.push(`Food ${f.id} has invalid values.`);
  const macroCalories = f.proteinG * 4 + f.carbsG * 4 + f.fatG * 9;
  if (Math.abs(macroCalories - f.calories) > Math.max(30, f.calories * 0.2)) foodProblems.push(`Food ${f.id}: macro calories ${macroCalories.toFixed(0)} differ from listed ${f.calories}.`);
}
console.log('Food data problems:', foodProblems.length === 0 ? 'none' : foodProblems.join('\n  '));

const unknownGroupMappings = ANATOMY_MUSCLE_GROUPS.flatMap((g) => anatomyMuscleIdsForGroup(g.key).filter((id) => !MUSCLES.some((m) => m.id === id)).map((id) => `${g.key} -> ${id}`));
const anatomyPresent = (['male', 'female'] as const).filter((g) => existsSync(join(process.cwd(), 'public', 'assets', 'anatomy', 'reference', `${g}-muscles-mobile.glb`))).length;
console.log(`Anatomy reference GLBs (mobile): ${anatomyPresent}/2 present.`);
console.log('Unmapped anatomy records:', MUSCLES.filter((m) => anatomyGroupsForMuscle(m.id).length === 0).map((m) => m.id).join(', ') || '(none)');
if (problems.length > 0 || filterProblems.length > 0 || foodProblems.length > 0 || unknownGroupMappings.length > 0 || anatomyPresent < 2 || noPrimary.length > MUSCLES.length) process.exit(1);
