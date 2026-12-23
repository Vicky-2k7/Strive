// Builds the exercise research registry and tracker from the catalogue.
// Run with: bun scripts/generate-exercise-registry.ts
import { writeFileSync } from 'node:fs';
import { EXERCISES } from '../src/data/metadata';
import { MUSCLE_BY_ID } from '../src/data/muscles';
import { EXERCISE_MOTIONS } from '../src/data/exerciseMotions';

const RESEARCH_VERIFIED: Record<string, { urls: string[]; note: string }> = {
  bb_bench_press: {
    urls: [
      'https://www.frontiersin.org/journals/physiology/articles/10.3389/fphys.2024.1393235/full',
      'https://journals.lww.com/nsca-jscr/fulltext/2022/10000/understanding_bench_press_biomechanics_the.3.aspx',
      'https://link.springer.com/article/10.1007/s40279-016-0615-9',
      'https://journals.lww.com/nsca-scj/abstract/2007/10000/the_affect_of_grip_width_on_bench_press.1.aspx',
    ],
    note: 'Grip width and scapular retraction change shoulder joint loads; narrow/medium grips (below about 1.5 biacromial width) reduce acromioclavicular and glenohumeral load; elbows tucked to about 45 degrees; bar lowered to mid-chest without bouncing.',
  },
  close_grip_bench: {
    urls: [
      'https://journals.lww.com/nsca-jscr/fulltext/2022/10000/understanding_bench_press_biomechanics_the.3.aspx',
      'https://www.frontiersin.org/journals/physiology/articles/10.3389/fphys.2024.1393235/full',
    ],
    note: 'A narrower grip increases triceps and anterior deltoid activity and elbow load; grip not so narrow that the wrists bend sharply.',
  },
  bb_back_squat: {
    urls: [
      'https://pmc.ncbi.nlm.nih.gov/articles/PMC4262933',
      'https://ijspt.scholasticahq.com/article/94600-a-biomechanical-review-of-the-squat-exercise-implications-for-clinical-practice',
      'https://journals.lww.com/acsm-msse/Fulltext/2001/01000/Knee_biomechanics_of_the_dynamic_squat_exercise.20.aspx',
    ],
    note: 'Descent is hip, knee and ankle flexion with a neutral spine; ascent is triple extension; depth depends on the person (parallel or below for healthy knees; shallower range for some rehab situations).',
  },
  deadlift: {
    urls: [
      'https://journals.lww.com/acsm-healthfitness/Fulltext/2020/05000/UNDERSTANDING_THE_DEADLIFT_AND_ITS_VARIATIONS.8.aspx',
      'https://journals.lww.com/acsm-msse/fulltext/2000/07000/a_three_dimensional_biomechanical_analysis_of_sumo.13.aspx',
      'https://www.frontiersin.org/journals/bioengineering-and-biotechnology/articles/10.3389/fbioe.2025.1597209/full',
    ],
    note: 'Bar over the mid-foot, flat back, brace, push the floor away, keep the bar close to the body; conventional and sumo styles differ in stance and trunk angle.',
  },
  rdl: {
    urls: [
      'https://journals.lww.com/nsca-scj/fulltext/2010/04000/exploring_the_deadlift.4.aspx',
      'https://pmc.ncbi.nlm.nih.gov/articles/PMC13808559',
    ],
    note: 'Hip hinge from standing with about 15 degrees of knee flexion; bar close to the thighs; stop when the back can no longer stay neutral.',
  },
};

const FEMALE_REVIEWED = new Set(['db_curl', 'lat_pulldown', 'glute_bridge']);
const MALE_REVIEWED = new Set([
  'bb_bench_press', 'db_curl', 'bb_back_squat', 'lat_pulldown', 'pullup', 'hanging_knee_raise',
  'bb_ohp', 'db_lateral_raise', 'kettlebell_swing', 'glute_bridge', 'seated_cable_row',
  'deadlift', 'walking_lunge', 'plank', 'side_plank',
]);

const muscleName = (id: string) => MUSCLE_BY_ID[id]?.name ?? id;
const equipmentLabel = (eq: string[]) => eq.map((e) => e.replace('-', ' ')).join(', ');

const rows = EXERCISES.map((ex) => {
  const ref = RESEARCH_VERIFIED[ex.id];
  const male = MALE_REVIEWED.has(ex.id);
  const female = FEMALE_REVIEWED.has(ex.id);
  const motion = EXERCISE_MOTIONS[ex.pattern];
  const visual = male && female
    ? 'Screenshot reviewed (male and female)'
    : male ? 'Screenshot reviewed (male only)'
      : female ? 'Screenshot reviewed (female only)'
        : 'Load-tested only (149-exercise sweep); not visually reviewed';
  return {
    id: ex.id,
    name: ex.name,
    altNames: ex.alt ?? [],
    category: ex.category,
    difficulty: ex.difficulty,
    equipment: ex.equipment,
    equipmentConfiguration: ex.setup,
    pattern: ex.pattern,
    motionSource: { authoredDraft: true, durationSec: motion.duration, phases: motion.phaseProgress.length - 1, surface: motion.surface ?? 'standing', camera: motion.camera },
    primaryMuscles: ex.primary.flatMap((m) => (m === 'quadriceps' || m === 'hamstrings' || m === 'calves' || m === 'glutes' ? [m] : [muscleName(m)])),
    secondaryMuscles: ex.secondary.flatMap((m) => (m === 'quadriceps' || m === 'hamstrings' || m === 'calves' || m === 'glutes' ? [m] : [muscleName(m)])),
    stabilizingMuscles: (ex.stabilizers ?? []).map(muscleName),
    startingPosition: ex.phases[0],
    movementSteps: ex.phases,
    endingPosition: ex.phases[ex.phases.length - 1],
    breathing: ex.breathing,
    commonMistakes: ex.mistakes,
    safetyNotes: ex.safety,
    beginnerAlternative: ex.beginnerAlt ?? null,
    harderVariation: ex.advancedAlt ?? null,
    equipmentSwap: ex.substitution ?? null,
    setsReps: ex.setsReps,
    rest: ex.rest,
    referenceUrls: ref?.urls ?? [],
    referenceAvailability: ref ? 'Verified from published literature excerpts (see docs/exercise-research.md)' : 'Not individually researched',
    referenceNotes: ref?.note ?? null,
    status: {
      research: ref ? 'References verified' : 'Not researched',
      animation: 'Animation implemented (procedural rig, unreviewed)',
      visualTesting: visual,
      equipmentAccuracy: 'Simplified generic procedural model',
      softTissue: 'Spring-based approximation, not validated; collision not implemented',
      professionalSafetyReview: 'Professional safety review pending',
      release: 'Not ready for release',
    },
    unresolvedIssues: [
      ref ? null : 'No individual literature check yet; catalogue text only.',
      'Joint angles are authored estimates and not biomechanically reviewed.',
      'Animation has 4 phase captions, not the 10-step educational sequence.',
      'Equipment is a generic procedural model, not a real equipment frame.',
      'No correct-versus-incorrect technique demonstration.',
      'No qualified exercise professional or physiotherapist review.',
    ].filter(Boolean) as string[],
  };
});

writeFileSync('docs/exercise-registry.json', JSON.stringify({ generatedFrom: 'src/data/metadata.ts + exerciseMotions.ts', count: rows.length, exercises: rows }, null, 2));

const md: string[] = [];
md.push('# STRIVE exercise registry');
md.push('');
md.push(`Generated by \`scripts/generate-exercise-registry.ts\` from the catalogue. **${rows.length} exercises** are present in this workspace. The historical 271-exercise list is not available.`);
md.push('');
md.push('Every row is an authored draft. No exercise has had qualified anatomy, biomechanics or exercise-technique review. See `docs/exercise-tracker.csv` for the full status matrix and `docs/exercise-research.md` for the sources.');
md.push('');
md.push('| # | ID | Name | Pattern | Equipment | Primary muscles | Research | Visual test | Release |');
md.push('|---|---|---|---|---|---|---|---|---|');
rows.forEach((r, i) => {
  md.push(`| ${i + 1} | \`${r.id}\` | ${r.name} | \`${r.pattern}\` | ${equipmentLabel(r.equipment)} | ${r.primaryMuscles.join(', ')} | ${r.status.research} | ${r.status.visualTesting} | ${r.status.release} |`);
});
md.push('');
const counts: Record<string, number> = {};
for (const r of rows) counts[r.category] = (counts[r.category] ?? 0) + 1;
md.push('## Category counts');
md.push('');
Object.entries(counts).forEach(([k, v]) => md.push(`- ${k}: ${v}`));
md.push('');
md.push('Treadmill, stationary cycling, warm-up, cooldown and stretching exercises are not in the catalogue. Only one exercise (`wall_slide`) is marked mobility.');
md.push('');
writeFileSync('docs/exercise-registry.md', md.join('\n'));

const csvEscape = (v: string) => `"${v.replace(/"/g, '""')}"`;
const header = ['id', 'name', 'pattern', 'equipment', 'research_status', 'animation_status', 'visual_test_status', 'equipment_accuracy', 'soft_tissue_status', 'professional_safety_review', 'release_status', 'open_issues'];
const lines = [header.join(',')];
for (const r of rows) {
  lines.push([
    r.id, r.name, r.pattern, r.equipment.join(' '),
    r.status.research, r.status.animation, r.status.visualTesting, r.status.equipmentAccuracy,
    r.status.softTissue, r.status.professionalSafetyReview, r.status.release, r.unresolvedIssues.join(' | '),
  ].map(csvEscape).join(','));
}
writeFileSync('docs/exercise-tracker.csv', lines.join('\n') + '\n');

const researched = rows.filter((r) => r.referenceUrls.length > 0).length;
const reviewed = rows.filter((r) => r.status.visualTesting.startsWith('Screenshot')).length;
console.log(`Registry written: ${rows.length} exercises, ${researched} with verified references, ${reviewed} with reviewed screenshots.`);
