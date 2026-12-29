import * as THREE from 'three';
import bodyJourneyParts from '../data/bodyJourneyMuscleParts.json';
import { MUSCLES, MUSCLE_BY_ID } from '../data/muscles';
import type { Muscle } from '../types';

export interface BodyJourneyPart {
  key: string;
  name: string;
  side: 'L' | 'R' | 'C';
  group: string;
  fma: string;
}

export interface DetailedPartInfo {
  part: BodyJourneyPart;
  muscleIds: string[];
  groupKey: string;
  color: string;
}

const PARTS = bodyJourneyParts as BodyJourneyPart[];
export const BODY_JOURNEY_PART_BY_KEY: ReadonlyMap<string, BodyJourneyPart> = new Map(PARTS.map((part) => [part.key, part]));
export const BODY_JOURNEY_MUSCLE_ASSETS = {
  mobile: '/assets/anatomy/body-journey/muscles-mobile.glb',
  desktop: '/assets/anatomy/body-journey/muscles-desktop.glb',
} as const;

const MUSCLE_ALIASES: Array<[RegExp, string[]]> = [
  [/pectoralis major/i, ['pectoralis_major']],
  [/pectoralis minor/i, ['pectoralis_minor']],
  [/serratus anterior/i, ['serratus_anterior']],
  [/deltoid/i, ['deltoid_anterior', 'deltoid_lateral', 'deltoid_posterior']],
  [/trapezius/i, ['trapezius']],
  [/latissimus dorsi/i, ['latissimus_dorsi']],
  [/rhomboid major/i, ['rhomboid_major']],
  [/rhomboid minor/i, ['rhomboid_minor']],
  [/teres major/i, ['teres_major']],
  [/teres minor/i, ['teres_minor']],
  [/infraspinatus/i, ['infraspinatus']],
  [/supraspinatus/i, ['supraspinatus']],
  [/subscapularis/i, ['subscapularis']],
  [/biceps brachii/i, ['biceps_brachii']],
  [/triceps brachii/i, ['triceps_brachii']],
  [/coracobrachialis/i, ['coracobrachialis']],
  [/brachioradialis/i, ['brachioradialis']],
  [/brachialis/i, ['brachialis']],
  [/rectus abdominis/i, ['rectus_abdominis']],
  [/external oblique/i, ['external_oblique']],
  [/internal oblique/i, ['internal_oblique']],
  [/transversus abdominis/i, ['transversus_abdominis']],
  [/gluteus maximus/i, ['gluteus_maximus']],
  [/gluteus medius/i, ['gluteus_medius']],
  [/gluteus minimus/i, ['gluteus_minimus']],
  [/tensor fasciae latae/i, ['tensor_fasciae_latae']],
  [/iliopsoas|psoas major|iliacus/i, ['iliopsoas']],
  [/vastus lateralis/i, ['vastus_lateralis']],
  [/vastus medialis/i, ['vastus_medialis']],
  [/vastus intermedius/i, ['vastus_intermedius']],
  [/rectus femoris/i, ['rectus_femoris']],
  [/biceps femoris/i, ['biceps_femoris']],
  [/semitendinosus/i, ['semitendinosus']],
  [/semimembranosus/i, ['semimembranosus']],
  [/gracilis|pectineus/i, ['hip_adductors']],
  [/adductor/i, ['hip_adductors']],
  // Foot and toe muscles are never forearm muscles. Keep these rules before the forearm rules.
  [/extensor digitorum longus|extensor hallucis longus/i, ['tibialis_anterior']],
  [/flexor hallucis longus|flexor digitorum longus|popliteus|plantaris/i, ['tibialis_posterior']],
  [/flexor digitorum brevis|flexor accessorius|abductor hallucis|abductor digiti minimi of .*foot|lumbrical.*foot|plantar interosse|dorsal interossei.*foot|extensor hallucis brevis|flexor hallucis brevis|flexor digiti minimi brevis of .*foot|opponens digiti minimi of .*foot/i, []],
  [/tibialis anterior/i, ['tibialis_anterior']],
  [/medial head of .*gastrocnemius|medial .*gastrocnemius/i, ['gastrocnemius_medial']],
  [/lateral head of .*gastrocnemius|lateral .*gastrocnemius/i, ['gastrocnemius_lateral']],
  [/gastrocnemius/i, ['gastrocnemius_medial', 'gastrocnemius_lateral']],
  [/soleus/i, ['soleus']],
  [/tibialis posterior/i, ['tibialis_posterior']],
  [/fibularis|peroneus/i, ['fibularis_longus', 'fibularis_brevis']],
  // Forearm flexors: wrist and finger flexors, pronators, long thumb flexor.
  [/palmaris longus|pronator quadratus|pronator teres|flexor pollicis longus|flexor carpi|humeral head of flexor|ulnar head of flexor|flexor digitorum superficialis|flexor digitorum profundus|flexor.*forearm|forearm.*flexor/i, ['forearm_flexors']],
  // Forearm extensors and supinators. "Extensor digitorum longus" (foot) is handled above.
  [/extensor carpi|extensor digitorum(?! longus)|extensor indicis|extensor digiti minimi|extensor pollicis|abductor pollicis longus|supinator|extensor.*forearm|forearm.*extensor/i, ['forearm_extensors']],
  [/sternocleidomastoid/i, ['sternocleidomastoid']],
  [/scalenus|scalene/i, ['scalenes']],
  [/iliocostalis|longissimus|semispinalis|(?<!semi)spinalis/i, ['erector_spinae']],
  [/splenius capitis/i, ['splenius_capitis']],
  [/levator scapulae/i, ['levator_scapulae']],
];

const PALETTE_BY_REGION: Record<string, string> = {
  'head-neck': '#8497a2',
  chest: '#c78372',
  back: '#7894a1',
  shoulders: '#bf7890',
  'upper-arms': '#8f7bab',
  forearms: '#70a095',
  core: '#c18469',
  'hips-glutes': '#b47786',
  quadriceps: '#77a27d',
  hamstrings: '#8e7ba9',
  'lower-legs': '#829765',
  feet: '#6c9b9d',
};

function groupKeyFor(part: BodyJourneyPart, muscleIds: string[]) {
  const side = part.side === 'L' ? 'l' : part.side === 'R' ? 'r' : null;
  const choices: string[] = [];
  for (const id of muscleIds) {
    const muscle = MUSCLE_BY_ID[id];
    if (!muscle) continue;
    if (muscle.region === 'chest') choices.push('chest_muscles');
    else if (muscle.region === 'back') choices.push(id === 'trapezius' ? 'trapezius' : 'back_muscles');
    else if (muscle.region === 'shoulders') choices.push(id.startsWith('deltoid') ? 'deltoid' : 'rotator_cuff');
    else if (muscle.region === 'upper-arms') choices.push('upper_arm_muscles');
    else if (muscle.region === 'forearms') choices.push('forearm_muscles');
    else if (muscle.region === 'core') choices.push('abdominal_muscles');
    else if (muscle.region === 'hips-glutes') choices.push(id.includes('iliopsoas') ? 'iliopsoas' : id.includes('adductor') ? 'adductors' : 'gluteal');
    else if (muscle.region === 'quadriceps') choices.push('quadriceps');
    else if (muscle.region === 'hamstrings') choices.push('hamstrings');
    else if (muscle.region === 'lower-legs') choices.push(id.includes('tibialis') || id.includes('fibularis') ? 'shin_muscles' : 'calf');
    else if (muscle.region === 'head-neck') choices.push('neck_muscles');
    else if (muscle.region === 'feet') choices.push('foot_muscles');
  }
  for (const choice of choices) {
    const key = choice === 'abdominal_muscles' || !side ? choice : `${choice}_${side}`;
    if (BODY_JOURNEY_GROUP_KEYS.has(key)) return key;
  }

  const name = part.name.toLowerCase();
  let fallback = 'back_muscles';
  if (/chest|pectoral|serratus/.test(name)) fallback = 'chest_muscles';
  else if (/masseter|frontalis|orbicularis|temporalis|zygomatic|corrugat|depressor|mentalis|risorius|occipitalis/.test(name)) fallback = 'neck_muscles';
  else if (/lumbar rotator|lumbar intertransversarius|interspinales lumborum|diaphragm/.test(name)) fallback = /diaphragm/.test(name) ? 'chest_muscles' : 'abdominal_muscles';
  else if (/neck|scalene|scalenus|splenius|capitis|longus colli|hyoid|digastric|mylohyoid|geniohyoid|stylohyoid|sternohyoid|sternothyroid|thyrohyoid|omohyoid|platysma|cervicis|intertransversarii|rotator|masseter|temporalis|frontalis|zygomatic|orbicularis|temporoparietalis|corrugator|depressor|mentalis|risorius|bucinator|pterygoid|genioglossus|hyoglossus/.test(name)) fallback = 'neck_muscles';
  // Feet and toes first: names like "flexor digitorum brevis" belong to the foot, not the forearm.
  else if (/foot|toe|plantar|hallucis|lumbrical.*foot|interossei.*foot|flexor accessorius|flexor digitorum brevis|opponens digiti minimi of .*foot/.test(name)) fallback = 'foot_muscles';
  else if (/gracilis|pectineus|obturator externus/.test(name)) fallback = side === 'l' || side === 'r' ? 'adductors' : 'gluteal';
  else if (/gemellus|quadratus femoris|obturator internus|coccygeus|levator ani|puborectalis|pubococcygeus|iliococcygeus/.test(name)) fallback = 'gluteal';
  else if (/quadriceps|vastus|rectus femoris|sartorius/.test(name)) fallback = 'quadriceps';
  else if (/iliotibial|glute|hip|adductor|piriformis/.test(name)) fallback = 'gluteal';
  else if (/hamstring|biceps femoris|semitendinosus|semimembranosus/.test(name)) fallback = 'hamstrings';
  else if (/calf|gastrocnemius|soleus|popliteus|plantaris|flexor hallucis longus|flexor digitorum longus/.test(name)) fallback = 'calf';
  else if (/tibialis|fibularis|peroneal|extensor hallucis longus|extensor digitorum longus/.test(name)) fallback = 'shin_muscles';
  else if (/biceps|triceps|brachialis|upper arm|coracobrachialis/.test(name)) fallback = 'upper_arm_muscles';
  else if (/forearm|wrist|carp|hand|finger|thumb|thenar|hypothenar|pollicis|digiti|digitorum|lumbrical|interossei|opponens|flexor|extensor|pronator|supinator|palmaris/.test(name)) fallback = 'forearm_muscles';
  else if (/abdom|oblique|psoas|iliacus|linea alba|quadratus lumborum/.test(name)) fallback = 'abdominal_muscles';
  else if (/intercostal|diaphragm|subclavius|transversus thoracis|levatores costarum/.test(name)) fallback = 'chest_muscles';
  else if (/serratus posterior/.test(name)) fallback = 'back_muscles';
  if (BODY_JOURNEY_GROUP_KEYS.has(fallback)) return fallback;
  for (const suffix of side ? [side] : ['l', 'r']) {
    const key = `${fallback}_${suffix}`;
    if (BODY_JOURNEY_GROUP_KEYS.has(key)) return key;
  }
  return 'abdominal_muscles';
}

const BODY_JOURNEY_GROUP_KEYS = new Set([
  'abdominal_muscles', 'chest_muscles_l', 'chest_muscles_r', 'back_muscles_l', 'back_muscles_r',
  'calf_l', 'calf_r', 'deltoid_l', 'deltoid_r', 'foot_muscles_l', 'foot_muscles_r',
  'forearm_muscles_l', 'forearm_muscles_r', 'gluteal_l', 'gluteal_r', 'hamstrings_l', 'hamstrings_r',
  'iliopsoas_l', 'iliopsoas_r', 'adductors_l', 'adductors_r', 'neck_muscles_l', 'neck_muscles_r',
  'quadriceps_l', 'quadriceps_r', 'rotator_cuff_l', 'rotator_cuff_r', 'shin_muscles_l', 'shin_muscles_r',
  'trapezius_l', 'trapezius_r', 'upper_arm_muscles_l', 'upper_arm_muscles_r', 'forearm_muscles_l',
]);

function idsForPart(part: BodyJourneyPart) {
  const name = part.name;
  let aliases = MUSCLE_ALIASES.find(([pattern]) => pattern.test(name))?.[1] ?? [];
  if (/clavicular part of .*deltoid/i.test(name)) aliases = ['deltoid_anterior'];
  else if (/acromial part of .*deltoid/i.test(name)) aliases = ['deltoid_lateral'];
  else if (/spinal part of .*deltoid/i.test(name)) aliases = ['deltoid_posterior'];
  else if (/internal oblique/i.test(name)) aliases = ['internal_oblique'];
  else if (/external oblique/i.test(name)) aliases = ['external_oblique'];
  const valid = aliases.filter((id) => MUSCLE_BY_ID[id]);
  if (valid.length) return valid;

  const normalized = name.toLowerCase().replace(/\b(left|right)\b/g, '').replace(/[^a-z]+/g, ' ').trim();
  const matches: Muscle[] = MUSCLES.filter((muscle) => {
    const term = muscle.name.toLowerCase().replace(/[^a-z]+/g, ' ').trim();
    return term.length > 4 && normalized.includes(term);
  });
  matches.sort((left, right) => right.name.length - left.name.length);
  return matches.slice(0, 1).map((muscle) => muscle.id);
}

const BODY_JOURNEY_PART_BY_NAME: ReadonlyMap<string, BodyJourneyPart> = new Map(
  PARTS.map((part) => [part.name.toLowerCase(), part]),
);

export function detailedPartInfoByName(meshName: string): DetailedPartInfo | null {
  const direct = detailedPartInfo(meshName);
  if (direct) return direct;
  const cleaned = meshName.replace(/\s*\(\d+\)\s*$/, '').trim();
  const byName = BODY_JOURNEY_PART_BY_NAME.get(cleaned.toLowerCase());
  if (byName) {
    const info = detailedPartInfo(byName.key);
    if (info) return info;
  }
  const side: BodyJourneyPart['side'] = /^left\b/i.test(cleaned) ? 'L' : /^right\b/i.test(cleaned) ? 'R' : 'C';
  const synthetic: BodyJourneyPart = { key: cleaned, name: cleaned, side, group: '', fma: '' };
  const muscleIds = idsForPart(synthetic);
  const groupKey = groupKeyFor(synthetic, muscleIds);
  const region = muscleIds.length ? MUSCLE_BY_ID[muscleIds[0]]?.region : undefined;
  return { part: synthetic, muscleIds, groupKey, color: PALETTE_BY_REGION[region ?? 'back'] ?? '#87939a' };
}

export function detailedPartInfo(meshName: string): DetailedPartInfo | null {
  const part = BODY_JOURNEY_PART_BY_KEY.get(meshName);
  if (!part) return null;
  const muscleIds = idsForPart(part);
  const groupKey = groupKeyFor(part, muscleIds);
  const region = muscleIds.length ? MUSCLE_BY_ID[muscleIds[0]]?.region : undefined;
  const fallbackRegion = /upper limb/.test(part.group) ? 'upper-arms' : /lower limb/.test(part.group) ? 'lower-legs' : 'back';
  return { part, muscleIds, groupKey, color: PALETTE_BY_REGION[region ?? fallbackRegion] ?? '#87939a' };
}

export function detailMeshesIn(root: THREE.Object3D, isKnownPart: (name: string) => boolean) {
  const meshes: THREE.Mesh[] = [];
  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (mesh.isMesh && isKnownPart(mesh.name)) meshes.push(mesh);
  });
  return meshes;
}

export function detailColorForMuscle(muscleId: string) {
  const muscle = MUSCLE_BY_ID[muscleId];
  return muscle ? PALETTE_BY_REGION[muscle.region] ?? '#87939a' : '#87939a';
}

export const BODY_JOURNEY_ATTRIBUTION =
  'Body Journey 3D anatomy models, Store Play Studio, derived from BodyParts3D (DBCLS, CC BY-SA 2.1 JP) and Z-Anatomy (CC BY-SA 4.0). STRIVE uses the separately meshed muscle layers, adapted for its anatomy viewer.';
