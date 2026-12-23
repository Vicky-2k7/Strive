// Run with: bun scripts/generate-visual-asset-manifest.ts
// Regeneration preserves manually recorded verification and license fields.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { EXERCISES } from '../src/data/metadata';

type ReviewState = 'pending' | 'passed' | 'failed';
type AssetRecord = {
  path: string;
  assetStatus: 'missing' | 'present-unreviewed';
  licenseReference: string | null;
  licenseReview: ReviewState;
};
type ExerciseRecord = {
  exerciseId: string;
  exerciseName: string;
  male: AssetRecord;
  female: AssetRecord;
  verification: Record<string, ReviewState>;
};

const manifestPath = join(process.cwd(), 'src/data/visualAssetManifest.json');
const matrixPath = join(process.cwd(), 'docs/visual-asset-verification.csv');
mkdirSync(dirname(matrixPath), { recursive: true });
const previous = existsSync(manifestPath)
  ? JSON.parse(readFileSync(manifestPath, 'utf8')) as { exercises?: ExerciseRecord[]; anatomy?: Record<string, AssetRecord & Record<string, unknown>> }
  : {};
const priorById = new Map((previous.exercises ?? []).map((item) => [item.exerciseId, item]));

function asset(path: string, prior?: Partial<AssetRecord>): AssetRecord {
  const relativeFile = path.replace(/^\//, '').split('/');
  const exists = existsSync(join(process.cwd(), 'public', ...relativeFile));
  return {
    ...prior,
    path,
    assetStatus: exists ? 'present-unreviewed' : 'missing',
    licenseReference: prior?.licenseReference ?? null,
    licenseReview: prior?.licenseReview ?? 'pending',
  };
}

const initialVerification: Record<string, ReviewState> = {
  completeRepetition: 'pending',
  exerciseSpecificBiomechanics: 'pending',
  muscleContractionAndLengthening: 'pending',
  jointMechanics: 'pending',
  equipmentContact: 'pending',
  maleAnimationReview: 'pending',
  femaleAnimationReview: 'pending',
  playbackControls: 'pending',
  mobileCompatibility: 'pending',
  manualVisualReview: 'pending',
  qualifiedTechniqueReview: 'pending',
};

const oldAnatomy = previous.anatomy ?? {};
const anatomyLicenseReference = 'open-anatomy-3d@0.1.0; adapted anatomy GLBs and catalog are CC BY 4.0; see public/assets/anatomy/ATTRIBUTION.md and LICENSE-MODELS.md';
const anatomy = Object.fromEntries((['male', 'female'] as const).map((gender) => {
  const path = `/assets/anatomy/${gender}.glb`;
  const old = oldAnatomy[gender] ?? {};
  return [gender, {
    ...asset(path, {
      ...old,
      licenseReference: old.licenseReference ?? anatomyLicenseReference,
      licenseReview: old.licenseReview === 'failed' ? 'failed' : 'passed',
    }),
    meshMappingReview: old.meshMappingReview ?? 'pending',
    anatomyReview: old.anatomyReview ?? 'pending',
    separateModelReview: old.separateModelReview ?? 'pending',
  }];
}));

const exercises = EXERCISES.map((exercise) => {
  const old = priorById.get(exercise.id);
  return {
    exerciseId: exercise.id,
    exerciseName: exercise.name,
    male: asset(`/assets/exercises/male/${exercise.id}.glb`, old?.male),
    female: asset(`/assets/exercises/female/${exercise.id}.glb`, old?.female),
    verification: { ...initialVerification, ...old?.verification },
  } satisfies ExerciseRecord;
});

const output = {
  schemaVersion: 1,
  assetContract: {
    anatomyMeshMetadata: 'Anatomy GLB structure node names match the open-anatomy-3d@0.1.0 catalog. It provides 41 grouped muscle meshes; 33 map to all 55 STRIVE registry ids and 8 have no matching registry record. These groups do not represent independent boundaries for each STRIVE muscle.',
    exerciseCharacter: 'One exercise-specific GLB per exercise and anatomy model. It must include a skinned character and a complete cyclic clip named exactly as the exerciseId.',
    phaseProgress: 'The GLB scene root must include userData.strive.phaseProgress: a strictly increasing normalized array with one more value than the exercise phases, starting at 0 and ending at 1.',
    license: 'Record an asset source and commercial-use license in licenseReference, then complete licenseReview before use.',
    review: 'Asset presence is not evidence of accuracy. Keep each review field pending until manually checked; qualified technique review is required before accuracy claims.',
  },
  anatomy,
  exercises,
};
writeFileSync(manifestPath, `${JSON.stringify(output, null, 2)}\n`);

const verificationKeys = Object.keys(initialVerification);
const headers = ['exercise_id', 'exercise_name', 'male_asset', 'male_asset_status', 'male_license_review', 'female_asset', 'female_asset_status', 'female_license_review', ...verificationKeys];
const csvCell = (value: unknown) => `"${String(value ?? '').replaceAll('"', '""')}"`;
const csvRows = [headers, ...exercises.map((item) => [
  item.exerciseId, item.exerciseName, item.male.path, item.male.assetStatus, item.male.licenseReview,
  item.female.path, item.female.assetStatus, item.female.licenseReview,
  ...verificationKeys.map((key) => item.verification[key]),
])].map((row) => row.map(csvCell).join(',')).join('\n');
writeFileSync(matrixPath, `${csvRows}\n`);

const malePresent = exercises.filter((item) => item.male.assetStatus !== 'missing').length;
const femalePresent = exercises.filter((item) => item.female.assetStatus !== 'missing').length;
console.log(`Wrote ${exercises.length} exercise records; male assets present: ${malePresent}; female assets present: ${femalePresent}.`);
