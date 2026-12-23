import manifest from './visualAssetManifest.json';
import { ANATOMY_STRUCTURES, type AnatomyStructure } from 'open-anatomy-3d';

export type AnatomyGender = 'male' | 'female';
export type AssetStatus = 'missing' | 'present-unreviewed';
export interface VisualAssetEntry {
  path: string;
  assetStatus: AssetStatus;
  licenseReference: string | null;
  licenseReview: 'pending' | 'passed' | 'failed';
}

export const ANATOMY_MODEL_ASSETS = manifest.anatomy as Record<AnatomyGender, VisualAssetEntry>;
export interface ReferenceAnatomySet {
  muscles: string;
  skeleton: string;
  /** Optional soft-tissue layer (female study breast surface meshes). */
  soft?: string;
}
export const REFERENCE_ANATOMY_ASSETS: Record<AnatomyGender, { desktop: ReferenceAnatomySet; mobile: ReferenceAnatomySet }> = {
  male: {
    desktop: { muscles: '/assets/anatomy/reference/male-muscles.glb', skeleton: '/assets/anatomy/reference/male-skeleton.glb' },
    mobile: { muscles: '/assets/anatomy/reference/male-muscles-mobile.glb', skeleton: '/assets/anatomy/reference/male-skeleton-mobile.glb' },
  },
  female: {
    desktop: { muscles: '/assets/anatomy/reference/female-muscles.glb', skeleton: '/assets/anatomy/reference/female-skeleton.glb', soft: '/assets/anatomy/reference/female-soft-mobile.glb' },
    mobile: { muscles: '/assets/anatomy/reference/female-muscles-mobile.glb', skeleton: '/assets/anatomy/reference/female-skeleton-mobile.glb', soft: '/assets/anatomy/reference/female-soft-mobile.glb' },
  },
};
export const REFERENCE_ANATOMY_ATTRIBUTION =
  'STRIVE reference anatomy study GLBs (362 separately meshed muscles and 272 bones per model; female breast surface meshes in a separate soft-tissue layer), derived from BodyParts3D (DBCLS, CC BY-SA 2.1 Japan) and Z-Anatomy (CC BY-SA 4.0), exported for STRIVE.';

export const ANATOMY_STRUCTURE_BY_KEY: ReadonlyMap<string, AnatomyStructure> = new Map(ANATOMY_STRUCTURES.map((structure) => [structure.key, structure]));
export const ANATOMY_MUSCLE_GROUPS = ANATOMY_STRUCTURES.filter((structure) => structure.system === 'muscles');

const GROUP_MEMBERS: Record<string, string[]> = {
  abdominal_muscles: ['rectus_abdominis', 'external_oblique', 'internal_oblique', 'transversus_abdominis'],
  back_muscles: ['latissimus_dorsi', 'rhomboid_major', 'rhomboid_minor', 'teres_major', 'erector_spinae', 'quadratus_lumborum'],
  calf: ['gastrocnemius_medial', 'gastrocnemius_lateral', 'soleus', 'fibularis_longus', 'fibularis_brevis'],
  chest_muscles: ['pectoralis_major', 'pectoralis_minor', 'serratus_anterior'],
  deltoid: ['deltoid_anterior', 'deltoid_lateral', 'deltoid_posterior'],
  foot_muscles: [],
  forearm_muscles: ['brachioradialis', 'forearm_flexors', 'forearm_extensors', 'pronator_teres'],
  gluteal: ['gluteus_maximus', 'gluteus_medius', 'gluteus_minimus', 'tensor_fasciae_latae', 'piriformis'],
  hamstrings: ['biceps_femoris', 'semitendinosus', 'semimembranosus'],
  hand_muscles: [],
  iliopsoas: ['iliopsoas'],
  adductors: ['hip_adductors'],
  intercostals: [],
  neck_muscles: ['sternocleidomastoid', 'splenius_capitis', 'levator_scapulae', 'scalenes'],
  pelvic_floor: [],
  quadriceps: ['rectus_femoris', 'vastus_lateralis', 'vastus_medialis', 'vastus_intermedius'],
  rotator_cuff: ['infraspinatus', 'supraspinatus', 'teres_minor', 'subscapularis'],
  shin_muscles: ['tibialis_anterior', 'fibularis_longus', 'fibularis_brevis', 'tibialis_posterior'],
  shoulder_muscles: ['deltoid_anterior', 'deltoid_lateral', 'deltoid_posterior', 'supraspinatus', 'infraspinatus', 'teres_minor', 'subscapularis'],
  trapezius: ['trapezius'],
  upper_arm_muscles: ['biceps_brachii', 'brachialis', 'coracobrachialis', 'triceps_brachii', 'anconeus'],
};

function membersForStructure(key: string) {
  const base = key.replace(/_[lr]$/, '');
  return GROUP_MEMBERS[base] ?? [];
}

export function anatomyGroupsForMuscle(muscleId: string): AnatomyStructure[] {
  return ANATOMY_MUSCLE_GROUPS.filter((structure) => membersForStructure(structure.key).includes(muscleId));
}

export function anatomyMuscleIdsForGroup(groupKey: string): string[] {
  return membersForStructure(groupKey);
}

export function getExerciseAnimationAsset(exerciseId: string, gender: AnatomyGender): VisualAssetEntry {
  const entry = manifest.exercises.find((item) => item.exerciseId === exerciseId);
  if (entry) return entry[gender] as VisualAssetEntry;
  return {
    path: `/assets/exercises/${gender}/${exerciseId}.glb`,
    assetStatus: 'missing',
    licenseReference: null,
    licenseReview: 'pending',
  };
}

export const VISUAL_ASSET_CONTRACT = manifest.assetContract;
