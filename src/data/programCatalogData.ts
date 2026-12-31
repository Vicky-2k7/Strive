// Programme catalogue: fitness objectives and two-week training methodologies.
// Every session lists real exercise ids from src/data/metadata.ts.
import type { Equipment } from '../types';

export interface ObjectiveDef { id: string; label: string; why: string; legacyGoal: string; }
export interface SessionTemplate { name: string; focus: string; exercises: string[]; optional?: boolean; }
export interface MethodologyDef {
  id: string; label: string; minDays: number; maxDays: number; category: 'resistance' | 'cardio' | 'functional' | 'mobility' | 'hybrid';
  focus: string; needs?: Equipment[];
  weekA: SessionTemplate[]; weekB: SessionTemplate[];
}

const s = (name: string, focus: string, exercises: string, optional = false): SessionTemplate => ({ name, focus, exercises: exercises.trim().split(/\s+/), optional });
const CARDIO = 'cardio';

export const OBJECTIVES: ObjectiveDef[] = [
  { id: 'muscle-building', label: 'Muscle building and hypertrophy', why: 'Build muscle size with progressive resistance training and a small surplus.', legacyGoal: 'muscle-gain' },
  { id: 'weight-loss', label: 'Weight loss', why: 'Reduce body weight steadily with strength work, daily movement and a mild deficit.', legacyGoal: 'weight-loss' },
  { id: 'fat-loss-muscle', label: 'Fat loss and muscle preservation', why: 'Lose fat while keeping muscle with resistance training and enough protein.', legacyGoal: 'fat-loss' },
  { id: 'body-recomposition', label: 'Body recomposition', why: 'Build muscle and lose fat slowly at the same time.', legacyGoal: 'recomposition' },
  { id: 'strength-development', label: 'Strength development', why: 'Get stronger in key lifts with heavier sets and longer rests.', legacyGoal: 'strength' },
  { id: 'general-fitness', label: 'General fitness', why: 'Improve strength, stamina and mobility with balanced training.', legacyGoal: 'general-fitness' },
  { id: 'cardiovascular-fitness', label: 'Cardiovascular fitness', why: 'Improve heart and lung fitness with regular aerobic work.', legacyGoal: 'endurance' },
  { id: 'athletic-performance', label: 'Athletic performance', why: 'Train strength, power and conditioning for sport.', legacyGoal: 'athletic' },
  { id: 'muscular-endurance', label: 'Muscular endurance', why: 'Do more reps and hold tension longer with higher-rep training.', legacyGoal: 'endurance' },
  { id: 'functional-fitness', label: 'Functional fitness', why: 'Train movements you use in daily life: carry, hinge, push, pull and balance.', legacyGoal: 'general-fitness' },
  { id: 'mobility-flexibility', label: 'Mobility and flexibility', why: 'Improve joint range and control with regular mobility work.', legacyGoal: 'mobility' },
  { id: 'calisthenics', label: 'Calisthenics', why: 'Build strength with bodyweight movements and progressions.', legacyGoal: 'muscle-gain' },
  { id: 'powerlifting', label: 'Powerlifting', why: 'Train the squat, bench press and deadlift for maximal strength.', legacyGoal: 'strength' },
  { id: 'bodybuilding', label: 'Bodybuilding', why: 'Build balanced muscle size and symmetry with high-volume training.', legacyGoal: 'muscle-gain' },
  { id: 'powerbuilding', label: 'Powerbuilding', why: 'Combine heavy strength lifts with hypertrophy accessories.', legacyGoal: 'strength' },
  { id: 'explosive-power', label: 'Explosive power', why: 'Improve jump, sprint and throw power with controlled explosive work.', legacyGoal: 'athletic' },
  { id: 'combat-conditioning', label: 'Combat sports conditioning', why: 'Build strength, endurance, footwork and core control for martial arts fitness.', legacyGoal: 'athletic' },
  { id: 'running-performance', label: 'Running performance', why: 'Train aerobic base, running economy and speed safely.', legacyGoal: 'endurance' },
  { id: 'hybrid', label: 'Hybrid strength and endurance', why: 'Build strength and aerobic fitness together with managed recovery.', legacyGoal: 'general-fitness' },
  { id: 'healthy-maintenance', label: 'Healthy weight maintenance', why: 'Keep your current strength and body composition with steady training.', legacyGoal: 'maintenance' },
  { id: 'return-to-exercise', label: 'Return to exercise after inactivity', why: 'Restart gently with simple full-body movement and gradual progression.', legacyGoal: 'general-fitness' },
];
export const OBJECTIVE_BY_ID: Record<string, ObjectiveDef> = Object.fromEntries(OBJECTIVES.map((o) => [o.id, o]));

// Shared exercise groups used by several methodologies.
const PPL_A = [
  s('Push A', 'Chest, shoulders, triceps', 'bb_bench_press incline_db_press cable_crossover seated_db_press db_lateral_raise rope_pushdown overhead_cable_ext'),
  s('Pull A', 'Back width, rear shoulders, biceps', 'pullup lat_pulldown bb_row straight_arm_pulldown face_pull bb_curl hammer_curl'),
  s('Legs A', 'Quadriceps, hamstrings, glutes, calves, core', 'bb_back_squat leg_press bulgarian_split_squat leg_extension seated_leg_curl standing_calf_raise hanging_knee_raise'),
  s('Push B', 'Shoulders, upper chest, triceps', 'bb_ohp incline_bb_bench machine_chest_press cable_lateral_raise pec_deck close_grip_bench rope_pushdown'),
  s('Pull B', 'Back thickness, rear shoulders, biceps', 'chest_supported_row seated_cable_row db_row close_grip_pulldown reverse_fly incline_db_curl preacher_curl'),
  s('Legs B', 'Posterior chain, glutes, calves, core', 'rdl bb_hip_thrust hack_squat lying_leg_curl reverse_lunge seated_calf_raise cable_crunch'),
];
const PPL_B = [
  s('Push A', 'Chest, shoulders, triceps', 'db_bench_press incline_bb_bench low_to_high_fly machine_shoulder_press machine_lateral_raise straight_bar_pushdown overhead_db_ext'),
  s('Pull A', 'Back width, rear shoulders, biceps', 'chinup close_grip_pulldown tbar_row single_arm_cable_row reverse_pec_deck ez_curl cross_body_hammer'),
  s('Legs A', 'Quadriceps, hamstrings, glutes, calves, core', 'front_squat hack_squat walking_lunge leg_extension standing_leg_curl single_leg_calf_raise reverse_crunch'),
  s('Push B', 'Shoulders, chest, triceps', 'bb_ohp incline_db_press decline_bb_bench high_to_low_fly db_lateral_raise skull_crusher single_arm_pushdown'),
  s('Pull B', 'Back thickness, traps, biceps', 'bb_row machine_row lat_pulldown db_shrug face_pull bayesian_curl reverse_curl'),
  s('Legs B', 'Posterior chain, glutes, quads, core', 'rdl db_hip_thrust goblet_squat nordic_curl cable_kickback leg_press_calf_raise ab_wheel_rollout'),
];

export const METHODOLOGIES: MethodologyDef[] = [
  {
    id: 'ppl', label: 'Push Pull Legs (PPL)', minDays: 3, maxDays: 6, category: 'resistance', focus: 'Push, pull and legs rotation with high frequency', weekA: PPL_A, weekB: PPL_B,
  },
  {
    id: 'bro_split', label: 'Bro Split', minDays: 4, maxDays: 6, category: 'resistance', focus: 'One main muscle group per session',
    weekA: [
      s('Chest A', 'Chest, triceps', 'bb_bench_press incline_db_press decline_bb_bench pec_deck cable_crossover pushup'),
      s('Back A', 'Back, biceps, rear shoulders', 'pullup lat_pulldown bb_row seated_cable_row straight_arm_pulldown face_pull'),
      s('Shoulders A', 'Shoulders, traps', 'bb_ohp seated_db_press db_lateral_raise cable_lateral_raise reverse_pec_deck db_shrug'),
      s('Legs A', 'Quads, hamstrings, glutes, calves, abs', 'bb_back_squat leg_press rdl leg_extension seated_leg_curl standing_calf_raise hip_abduction_machine'),
      s('Arms A', 'Biceps, triceps, forearms', 'bb_curl incline_db_curl hammer_curl close_grip_bench rope_pushdown overhead_cable_ext wrist_curl reverse_wrist_curl'),
      s('Core and conditioning A', 'Core, carries, cardio', 'plank side_plank cable_crunch hanging_knee_raise farmer_carry cycling_moderate'),
    ],
    weekB: [
      s('Chest B', 'Chest, triceps', 'db_bench_press incline_bb_bench machine_chest_press incline_db_fly low_to_high_fly high_to_low_fly chest_dip'),
      s('Back B', 'Back, biceps, rear shoulders', 'chinup tbar_row chest_supported_row db_row machine_row db_pullover back_extension'),
      s('Shoulders B', 'Shoulders, traps', 'machine_shoulder_press arnold_press machine_lateral_raise front_raise rear_delt_fly barbell_shrug'),
      s('Legs B', 'Quads, hamstrings, glutes, calves, abs', 'front_squat hack_squat bulgarian_split_squat lying_leg_curl bb_hip_thrust seated_calf_raise hip_adduction_machine'),
      s('Arms B', 'Biceps, triceps, forearms', 'ez_curl preacher_curl concentration_curl reverse_curl skull_crusher straight_bar_pushdown db_kickback wrist_roller'),
      s('Core and conditioning B', 'Core, carries, cardio', 'dead_bug bird_dog reverse_crunch pallof_press ab_wheel_rollout rowing_moderate'),
    ],
  },
  {
    id: 'upper_lower', label: 'Upper Lower Split', minDays: 2, maxDays: 6, category: 'resistance', focus: 'Alternating upper and lower body sessions',
    weekA: [
      s('Upper A', 'Chest, back, shoulders, arms', 'bb_bench_press bb_row bb_ohp lat_pulldown db_lateral_raise bb_curl cable_pushdown'),
      s('Lower A', 'Quads, hamstrings, glutes, calves, core', 'bb_back_squat rdl leg_press lying_leg_curl standing_calf_raise plank'),
      s('Upper B', 'Chest, back, shoulders, arms', 'incline_db_press chest_supported_row machine_shoulder_press pullup face_pull hammer_curl overhead_cable_ext'),
      s('Lower B', 'Quads, glutes, hamstrings, core', 'front_squat bb_hip_thrust bulgarian_split_squat leg_extension seated_calf_raise cable_crunch'),
      s('Optional low-intensity cardio', 'Aerobic recovery', 'walking_brisk', true),
      s('Optional mobility', 'Mobility and recovery', 'cat_cow thoracic_rotation hip_flexor_stretch', true),
    ],
    weekB: [
      s('Upper C', 'Chest, back, shoulders, arms', 'bb_bench_press tbar_row db_shoulder_press lat_pulldown cable_lateral_raise preacher_curl rope_pushdown'),
      s('Lower C', 'Quads, hamstrings, glutes, calves, core', 'bb_back_squat rdl reverse_lunge seated_leg_curl single_leg_calf_raise dead_bug'),
      s('Upper D', 'Chest, back, shoulders, arms', 'incline_bb_bench seated_cable_row chinup arnold_press reverse_pec_deck cable_curl skull_crusher'),
      s('Lower D', 'Quads, glutes, hamstrings, core', 'hack_squat bb_hip_thrust step_up lying_leg_curl seated_calf_raise reverse_crunch'),
      s('Optional low-intensity cardio', 'Aerobic recovery', 'cycling_moderate', true),
      s('Optional mobility', 'Mobility and recovery', 'cat_cow shoulder_pass_through hamstring_stretch', true),
    ],
  },
  {
    id: 'full_body', label: 'Full Body', minDays: 2, maxDays: 4, category: 'resistance', focus: 'Whole-body sessions on nonconsecutive days',
    weekA: [
      s('Full Body A', 'Whole body', 'bb_back_squat bb_bench_press bb_row lying_leg_curl db_lateral_raise plank'),
      s('Full Body B', 'Whole body', 'rdl bb_ohp lat_pulldown reverse_lunge hammer_curl dead_bug'),
      s('Full Body C', 'Whole body', 'leg_press incline_db_press seated_cable_row bb_hip_thrust rope_pushdown cable_crunch'),
      s('Optional mobility', 'Recovery and mobility', 'cat_cow hip_flexor_stretch thoracic_rotation', true),
    ],
    weekB: [
      s('Full Body A', 'Whole body', 'bb_back_squat bb_bench_press chest_supported_row leg_extension face_pull side_plank'),
      s('Full Body B', 'Whole body', 'rdl db_shoulder_press chinup bulgarian_split_squat ez_curl pallof_press'),
      s('Full Body C', 'Whole body', 'hack_squat machine_chest_press tbar_row bb_hip_thrust overhead_cable_ext reverse_crunch'),
      s('Optional mobility', 'Recovery and mobility', 'cat_cow hamstring_stretch shoulder_pass_through', true),
    ],
  },
  {
    id: 'arnold_split', label: 'Arnold Split', minDays: 3, maxDays: 6, category: 'resistance', focus: 'Chest and back, shoulders and arms, legs twice per week',
    weekA: [
      s('Chest and Back A', 'Chest, back, supersets', 'bb_bench_press bb_row incline_db_press lat_pulldown cable_crossover pullup'),
      s('Shoulders and Arms A', 'Shoulders, biceps, triceps', 'bb_ohp db_lateral_raise db_curl rope_pushdown arnold_press skull_crusher'),
      s('Legs A', 'Quads, hamstrings, glutes, calves', 'bb_back_squat leg_press rdl leg_extension lying_leg_curl standing_calf_raise'),
      s('Chest and Back B', 'Chest, back, supersets', 'db_bench_press seated_cable_row chest_dip chest_supported_row db_fly straight_arm_pulldown'),
      s('Shoulders and Arms B', 'Shoulders, biceps, triceps', 'seated_db_press cable_lateral_raise preacher_curl overhead_cable_ext reverse_pec_deck hammer_curl'),
      s('Legs B', 'Posterior chain, glutes, calves, core', 'front_squat rdl bb_hip_thrust lying_leg_curl seated_calf_raise hanging_knee_raise'),
    ],
    weekB: [
      s('Chest and Back C', 'Chest, back, supersets', 'incline_bb_bench tbar_row db_bench_press machine_row low_to_high_fly chinup'),
      s('Shoulders and Arms C', 'Shoulders, biceps, triceps', 'bb_ohp machine_lateral_raise incline_db_curl overhead_db_ext machine_shoulder_press ez_triceps_ext'),
      s('Legs C', 'Quads, hamstrings, glutes, calves', 'front_squat hack_squat rdl leg_extension seated_leg_curl seated_calf_raise'),
      s('Chest and Back D', 'Chest, back, supersets', 'incline_db_press lat_pulldown decline_bb_bench single_arm_cable_row pec_deck db_pullover'),
      s('Shoulders and Arms D', 'Shoulders, biceps, triceps', 'db_shoulder_press db_lateral_raise bayesian_curl skull_crusher face_pull cross_body_hammer'),
      s('Legs D', 'Posterior chain, glutes, calves, core', 'goblet_squat single_leg_rdl db_hip_thrust walking_lunge single_leg_calf_raise cable_crunch'),
    ],
  },
  {
    id: 'phul', label: 'PHUL', minDays: 4, maxDays: 4, category: 'resistance', focus: 'Power hypertrophy upper lower',
    weekA: [
      s('Upper Power A', 'Heavy upper body', 'bb_bench_press bb_row bb_ohp pullup close_grip_bench bb_curl'),
      s('Lower Power A', 'Heavy lower body', 'bb_back_squat deadlift leg_press standing_calf_raise plank'),
      s('Upper Hypertrophy A', 'Upper body volume', 'incline_db_press chest_supported_row lat_pulldown db_lateral_raise incline_db_curl rope_pushdown'),
      s('Lower Hypertrophy A', 'Lower body volume', 'front_squat rdl bulgarian_split_squat leg_extension seated_calf_raise cable_crunch'),
    ],
    weekB: [
      s('Upper Power B', 'Heavy upper body', 'bb_bench_press tbar_row bb_ohp chinup ez_triceps_ext hammer_curl'),
      s('Lower Power B', 'Heavy lower body', 'bb_back_squat rdl leg_press seated_calf_raise hanging_knee_raise'),
      s('Upper Hypertrophy B', 'Upper body volume', 'incline_bb_bench seated_cable_row machine_shoulder_press machine_lateral_raise preacher_curl overhead_cable_ext'),
      s('Lower Hypertrophy B', 'Lower body volume', 'hack_squat db_hip_thrust walking_lunge lying_leg_curl seated_calf_raise side_plank'),
    ],
  },
  {
    id: 'phat', label: 'PHAT', minDays: 5, maxDays: 5, category: 'resistance', focus: 'Power and hypertrophy adaptive training',
    weekA: [
      s('Upper Power A', 'Heavy upper body', 'bb_bench_press bb_row bb_ohp pullup close_grip_bench bb_curl'),
      s('Lower Power A', 'Heavy lower body', 'bb_back_squat deadlift leg_press standing_calf_raise cable_crunch'),
      s('Back and Shoulders A', 'Back and shoulder volume', 'lat_pulldown seated_cable_row db_row reverse_pec_deck db_lateral_raise db_shrug'),
      s('Lower Hypertrophy A', 'Lower body volume', 'front_squat rdl bulgarian_split_squat leg_extension seated_calf_raise hanging_knee_raise'),
      s('Chest and Arms A', 'Chest and arm volume', 'incline_db_press db_bench_press cable_crossover rope_pushdown overhead_cable_ext hammer_curl'),
    ],
    weekB: [
      s('Upper Power B', 'Heavy upper body', 'bb_bench_press tbar_row bb_ohp chinup close_grip_bench ez_curl'),
      s('Lower Power B', 'Heavy lower body', 'bb_back_squat rdl leg_press seated_calf_raise ab_wheel_rollout'),
      s('Back and Shoulders B', 'Back and shoulder volume', 'chinup single_arm_cable_row machine_row cable_rear_delt_fly machine_lateral_raise db_shrug'),
      s('Lower Hypertrophy B', 'Lower body volume', 'hack_squat db_hip_thrust walking_lunge lying_leg_curl seated_calf_raise reverse_crunch'),
      s('Chest and Arms B', 'Chest and arm volume', 'incline_bb_bench machine_chest_press low_to_high_fly skull_crusher straight_bar_pushdown incline_db_curl'),
    ],
  },
  {
    id: 'powerlifting', label: 'Powerlifting', minDays: 3, maxDays: 5, category: 'resistance', focus: 'Squat, bench press and deadlift strength',
    weekA: [
      s('Competition squat and accessories', 'Squat strength', 'bb_back_squat front_squat leg_press back_extension plank'),
      s('Competition bench and upper accessories', 'Bench strength', 'bb_bench_press close_grip_bench bb_row overhead_cable_ext face_pull'),
      s('Competition deadlift and posterior chain', 'Deadlift strength', 'deadlift rdl back_extension hanging_knee_raise farmer_carry'),
      s('Secondary bench and squat technique', 'Technique volume', 'bb_bench_press bb_back_squat db_shoulder_press lat_pulldown'),
      s('Optional mobility', 'Mobility and recovery', 'cat_cow thoracic_rotation hip_flexor_stretch', true),
    ],
    weekB: [
      s('Competition squat and paused squat', 'Squat strength', 'bb_back_squat front_squat goblet_squat back_extension cable_crunch'),
      s('Competition bench and close-grip bench', 'Bench strength', 'bb_bench_press close_grip_bench bb_row reverse_fly triceps_dip'),
      s('Competition deadlift and Romanian deadlift', 'Deadlift strength', 'deadlift rdl goblet_squat back_extension farmer_carry'),
      s('Bench volume and squat technique', 'Technique volume', 'bb_bench_press bb_back_squat incline_db_press seated_cable_row'),
      s('Optional mobility', 'Mobility and recovery', 'cat_cow shoulder_pass_through hamstring_stretch', true),
    ],
  },
  {
    id: 'powerbuilding', label: 'Powerbuilding', minDays: 3, maxDays: 6, category: 'resistance', focus: 'Heavy strength lifts plus hypertrophy accessories',
    weekA: [
      s('Heavy chest and triceps', 'Chest strength and triceps', 'bb_bench_press incline_bb_bench close_grip_bench rope_pushdown overhead_cable_ext'),
      s('Heavy back and biceps', 'Back strength and biceps', 'bb_row pullup tbar_row bb_curl incline_db_curl'),
      s('Heavy squat and leg accessories', 'Squat strength and legs', 'bb_back_squat leg_press rdl leg_extension seated_leg_curl standing_calf_raise'),
      s('Recovery', 'Mobility and easy cardio', 'cat_cow walking_brisk hip_flexor_stretch', true),
      s('Upper-body hypertrophy', 'Upper body volume', 'incline_db_press chest_supported_row machine_shoulder_press db_lateral_raise preacher_curl overhead_db_ext'),
      s('Lower-body hypertrophy', 'Lower body volume', 'front_squat bb_hip_thrust bulgarian_split_squat lying_leg_curl seated_calf_raise cable_crunch'),
    ],
    weekB: [
      s('Heavy chest and triceps', 'Chest strength and triceps', 'bb_bench_press incline_db_press skull_crusher straight_bar_pushdown overhead_db_ext'),
      s('Heavy back and biceps', 'Back strength and biceps', 'deadlift chinup chest_supported_row ez_curl hammer_curl'),
      s('Heavy squat and leg accessories', 'Squat strength and legs', 'bb_back_squat hack_squat rdl leg_extension lying_leg_curl seated_calf_raise'),
      s('Recovery', 'Mobility and easy cardio', 'cat_cow elliptical_trainer hamstring_stretch', true),
      s('Upper-body hypertrophy', 'Upper body volume', 'db_bench_press seated_cable_row machine_shoulder_press cable_lateral_raise cable_curl skull_crusher'),
      s('Lower-body hypertrophy', 'Lower body volume', 'goblet_squat db_hip_thrust walking_lunge seated_leg_curl standing_calf_raise reverse_crunch'),
    ],
  },
  {
    id: 'strength_training', label: 'Strength Training', minDays: 2, maxDays: 5, category: 'resistance', focus: 'Core strength lifts with accessories',
    weekA: [
      s('Strength A', 'Squat, bench, row, core', 'bb_back_squat bb_bench_press bb_row cable_crunch plank'),
      s('Strength B', 'Deadlift, press, pull, carry', 'deadlift bb_ohp pullup farmer_carry'),
      s('Strength C', 'Squat, bench, hinge, row', 'bb_back_squat bb_bench_press rdl seated_cable_row'),
      s('Optional accessories', 'Light accessory work', 'face_pull db_lateral_raise hammer_curl', true),
      s('Optional mobility', 'Recovery', 'cat_cow hip_flexor_stretch thoracic_rotation', true),
    ],
    weekB: [
      s('Strength A', 'Squat, bench, row, core', 'bb_back_squat bb_bench_press pendlay_row cable_crunch side_plank'),
      s('Strength B', 'Deadlift, press, pull, carry', 'deadlift bb_ohp chinup suitcase_carry'),
      s('Strength C', 'Squat, paused bench, hinge, row', 'bb_back_squat bb_bench_press rdl chest_supported_row'),
      s('Optional accessories', 'Light accessory work', 'reverse_pec_deck db_shrug ez_curl', true),
      s('Optional mobility', 'Recovery', 'cat_cow shoulder_pass_through hamstring_stretch', true),
    ],
  },
];
