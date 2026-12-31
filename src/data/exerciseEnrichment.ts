// Enriches every exercise with search aliases, logging type, unilateral flag,
// progression/regression paths and alternative exercise ids.
import type { Exercise } from '../types';

const ALIASES: Record<string, string[]> = {
  bb_bench_press: ['bench press', 'flat bench', 'chest press barbell'],
  incline_bb_bench: ['incline bench', 'incline press barbell'],
  decline_bb_bench: ['decline press'],
  db_bench_press: ['dumbbell press', 'db bench', 'dumbbell chest press'],
  incline_db_press: ['incline dumbbell press', 'incline db press'],
  pushup: ['press up', 'push ups'],
  pullup: ['pull ups', 'pullups'],
  chinup: ['chin ups', 'chinups'],
  lat_pulldown: ['pulldown', 'lat pull down'],
  bb_row: ['bent over row', 'barbell rows'],
  db_row: ['one arm row', 'dumbbell rows'],
  rdl: ['romanian deadlift', 'RDL'],
  bb_back_squat: ['back squat', 'squat', 'barbell squat'],
  goblet_squat: ['goblet squat'],
  overhead_cable_ext: ['overhead cable triceps extension', 'cable overhead extension'],
  overhead_db_ext: ['overhead dumbbell triceps extension'],
  farmer_carry: ['farmers carry', "farmer's walk"],
  suitcase_carry: ['suitcase carry'],
  pallof_press: ['pallof'],
  ab_wheel_rollout: ['ab wheel'],
  cable_crunch: ['cable crunch'],
  rope_pushdown: ['triceps pushdown', 'rope pushdown'],
  cable_pushdown: ['pushdown', 'triceps pushdown bar'],
  wrist_roller: ['wrist roller'],
  hanging_knee_raise: ['knee raise'],
  hanging_leg_raise: ['leg raise'],
  dead_bug: ['deadbug'],
  bird_dog: ['birddog'],
  walking_brisk: ['walking', 'walk', 'brisk walk'],
  running_easy: ['running', 'jog', 'jogging', 'easy run'],
  cycling_moderate: ['cycling', 'bike', 'stationary bike', 'cycle'],
  rowing_moderate: ['rowing', 'rower'],
  elliptical_trainer: ['elliptical', 'cross trainer'],
  swimming: ['swim'],
  jump_rope: ['skipping', 'skip rope'],
  shadowboxing: ['boxing drills', 'shadow boxing'],
  heavy_bag_work: ['bag work', 'boxing bag', 'punching bag'],
  hip_flexor_stretch: ['hip stretch'],
  hamstring_stretch: ['hamstring flexibility'],
  thoracic_rotation: ['t spine mobility', 'thoracic mobility'],
  ankle_mobility: ['ankle mobility'],
  wrist_mobility: ['wrist mobility'],
  shoulder_pass_through: ['shoulder mobility'],
  cat_cow: ['cat cow'],
  childs_pose: ["child pose"],
  pike_pushup: ['pike push up'],
  diamond_pushup: ['diamond push up', 'triceps pushup'],
  box_jump: ['box jumps'],
  medicine_ball_slam: ['ball slam'],
};

const UNILATERAL = new Set([
  'bulgarian_split_squat', 'split_squat', 'step_up', 'reverse_lunge', 'forward_lunge', 'walking_lunge',
  'single_leg_rdl', 'single_leg_glute_bridge', 'single_leg_calf_raise', 'db_row', 'single_arm_cable_row',
  'single_arm_pushdown', 'cross_body_hammer', 'concentration_curl', 'landmine_press', 'turkish_getup',
  'suitcase_carry', 'cable_kickback', 'cable_lateral_raise', 'cable_hip_abduction', 'cable_hip_adduction',
  'cable_external_rotation', 'cable_rear_delt_fly', 'cable_woodchop', 'clamshell', 'pallof_press',
  'hip_flexor_stretch', 'hamstring_stretch', 'thoracic_rotation', 'ankle_mobility', 'calf_stretch',
  'side_plank', 'single_arm_pec_deck',
]);

function loggingTypeFor(ex: Exercise): Exercise['loggingType'] {
  if (ex.category === 'mobility') return 'duration';
  if (ex.category === 'cardio') {
    if (ex.id === 'jump_rope' || ex.id === 'shadowboxing' || ex.id === 'heavy_bag_work' || ex.id === 'battle_ropes' || ex.id === 'medicine_ball_slam') return 'duration';
    return 'distance_duration';
  }
  if (['pushup', 'incline_pushup', 'decline_pushup', 'diamond_pushup', 'pike_pushup', 'chest_dip', 'triceps_dip', 'pullup', 'chinup', 'assisted_pullup', 'inverted_row', 'hanging_knee_raise', 'hanging_leg_raise', 'plank', 'side_plank', 'dead_bug', 'bird_dog', 'hollow_body_hold', 'mountain_climber', 'burpee', 'glute_bridge', 'single_leg_glute_bridge', 'nordic_curl', 'ab_wheel_rollout', 'band_external_rotation', 'wall_slide'].includes(ex.id)) return 'reps';
  return 'weight_reps';
}

export function objectiveTagsFor(ex: Exercise): string[] {
  const tags = new Set<string>();
  if (ex.category === 'mobility') { tags.add('mobility'); tags.add('general-fitness'); tags.add('active-recovery'); }
  if (ex.category === 'cardio') { tags.add('cardio'); tags.add('weight-loss'); tags.add('endurance'); tags.add('general-fitness'); }
  if (ex.category === 'compound' || ex.category === 'isolation') { tags.add('muscle-gain'); tags.add('strength'); tags.add('general-fitness'); tags.add('recomposition'); }
  if (ex.category === 'compound') tags.add('strength');
  if (ex.category === 'isolation') tags.add('muscle-gain');
  if (['quadriceps', 'gluteus_maximus', 'biceps_femoris', 'erector_spinae'].some((m) => ex.primary.includes(m))) tags.add('athletic-performance');
  if (['rectus_abdominis', 'external_oblique', 'transversus_abdominis'].some((m) => ex.primary.includes(m))) tags.add('core');
  if (ex.equipment.includes('bodyweight')) { tags.add('calisthenics'); tags.add('home'); }
  return [...tags];
}

/** Add all derived metadata fields to an exercise list in place (returns the same list). */
export function enrichExercises(list: Exercise[]): Exercise[] {
  for (const ex of list) {
    const nameLower = ex.name.toLowerCase();
    const aliases = new Set<string>([nameLower, ...(ex.alt ?? []).map((a) => a.toLowerCase()), ...(ALIASES[ex.id] ?? [])]);
    ex.aliases = [...aliases].filter(Boolean);
    ex.loggingType = loggingTypeFor(ex);
    ex.unilateral = UNILATERAL.has(ex.id) || /single|one-arm|cross-body|side /.test(nameLower);
    ex.objectives = objectiveTagsFor(ex);
    ex.commonMistakes = ex.mistakes;
    ex.safetyNotes = ex.safety;
    ex.progressionNote = ex.advancedAlt;
    ex.regressionNote = ex.beginnerAlt;
  }
  // Progression, regression and alternative ids from difficulty and shared movement pattern.
  for (const ex of list) {
    const strength = ex.category === 'compound' || ex.category === 'isolation';
    const sharedPrimary = (o: Exercise) => o.primary.filter((m) => ex.primary.includes(m)).length;
    const related = (o: Exercise) => o.pattern === ex.pattern || sharedPrimary(o) > 0;
    const sameCategory = (o: Exercise) => o.category === ex.category || (strength && (o.category === 'compound' || o.category === 'isolation'));
    let same = list.filter((o) => o.id !== ex.id && sameCategory(o) && related(o))
      .sort((a, b) => (Number(b.pattern === ex.pattern) - Number(a.pattern === ex.pattern)) || sharedPrimary(b) - sharedPrimary(a));
    if (same.length === 0) same = list.filter((o) => o.id !== ex.id && sameCategory(o));
    if (same.length === 0) same = list.filter((o) => o.id !== ex.id && (o.category === 'compound' || o.category === 'isolation'));
    const lower = same.filter((o) => o.difficulty < ex.difficulty).sort((a, b) => b.difficulty - a.difficulty);
    const higher = same.filter((o) => o.difficulty > ex.difficulty).sort((a, b) => a.difficulty - b.difficulty);
    ex.regressionIds = lower.slice(0, 3).map((o) => o.id);
    ex.progressionIds = higher.slice(0, 3).map((o) => o.id);
    const alts = new Set<string>();
    const lookup = (name?: string) => name ? list.find((o) => o.id !== ex.id && o.name.toLowerCase() === name.toLowerCase())?.id : undefined;
    for (const n of [ex.substitution, ex.beginnerAlt, ex.advancedAlt]) { const id = lookup(n); if (id) alts.add(id); }
    for (const n of ex.alt ?? []) { const id = lookup(n); if (id) alts.add(id); }
    for (const o of same.slice(0, 6)) alts.add(o.id);
    ex.alternativeIds = [...alts].filter((id) => id !== ex.id).slice(0, 6);
  }
  return list;
}
