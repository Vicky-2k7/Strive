import type { Exercise, Equipment, Difficulty, Pattern } from '../types';
import { phasesForExercise } from './patternPhases';

export interface Spec {
  n: string;
  eq: Equipment[];
  d: Difficulty;
  c: Exercise['category'];
  p: Pattern;
  pri: string[];
  sec: string[];
  st?: string[];
  desc: string;
  setup: string;
  exec: string;
  br: string;
  mis: string[];
  safe: string;
  sr: string;
  rest: string;
  alt?: string[];
  beg?: string;
  adv?: string;
  sub?: string;
  loc?: Exercise['location'];
}

export function deriveLocation(eq: Equipment[]): Exercise['location'] {
  const out: Exercise['location'] = [];
  const gym: Equipment[] = ['barbell', 'dumbbell', 'ez-bar', 'plates', 'bench', 'cable', 'machine', 'smith', 'pullup-bar', 'kettlebell', 'leg-press'];
  const home: Equipment[] = ['bodyweight', 'band', 'dumbbell', 'kettlebell', 'pullup-bar'];
  if (eq.some((x) => gym.includes(x))) out.push('gym');
  if (eq.some((x) => home.includes(x))) out.push('home');
  if (eq.includes('bodyweight') || eq.includes('kettlebell')) out.push('outdoor');
  return out;
}

export function make(s: Spec, id: string): Exercise {
  return {
    id,
    name: s.n,
    alt: s.alt,
    equipment: s.eq,
    difficulty: s.d,
    category: s.c,
    pattern: s.p,
    primary: s.pri,
    secondary: s.sec,
    stabilizers: s.st,
    location: s.loc ?? deriveLocation(s.eq),
    description: s.desc,
    setup: s.setup,
    execution: s.exec,
    breathing: s.br,
    mistakes: s.mis,
    safety: s.safe,
    setsReps: s.sr,
    rest: s.rest,
    beginnerAlt: s.beg,
    advancedAlt: s.adv,
    substitution: s.sub,
    phases: phasesForExercise(id, s.p),
  };
}
