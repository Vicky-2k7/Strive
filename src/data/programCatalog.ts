// Combined programme catalogue helpers: objectives, methodology search and compatibility.
import { METHODOLOGIES as M1, OBJECTIVES, OBJECTIVE_BY_ID, type MethodologyDef, type ObjectiveDef } from './programCatalogData';
import { METHODOLOGIES_2 } from './programCatalogData2';

export { OBJECTIVES, OBJECTIVE_BY_ID };
export type { MethodologyDef, ObjectiveDef, SessionTemplate } from './programCatalogData';

const broBase = M1.find((m) => m.id === 'bro_split')!;
// Bodybuilding uses a classic muscle-group split with its own identity and the same proven session library as Bro Split.
const BODYBUILDING: MethodologyDef = {
  ...broBase, id: 'bodybuilding', label: 'Bodybuilding', focus: 'Muscle-group split with high training volume',
};

export const METHODOLOGIES: MethodologyDef[] = [...M1, BODYBUILDING, ...METHODOLOGIES_2];
export const METHODOLOGY_BY_ID: Record<string, MethodologyDef> = Object.fromEntries(METHODOLOGIES.map((m) => [m.id, m]));

/** Methodologies whose day range fits the user's available training days. */
export function methodologiesForDays(days: number): MethodologyDef[] {
  const d = Math.max(1, Math.min(7, Math.round(days || 3)));
  return METHODOLOGIES.filter((m) => d >= m.minDays && d <= m.maxDays);
}

/** Methodologies suited to a home setting (no gym-only machines needed). */
export function methodologiesForEquipment(days: number, equipment: string[]): MethodologyDef[] {
  const list = methodologiesForDays(days);
  const hasGym = equipment.some((e) => ['barbell', 'cable', 'machine', 'leg-press', 'smith'].includes(e));
  return list.filter((m) => m.id !== 'home_workouts' || !hasGym).filter((m) => {
    if (m.id === 'dumbbell_only') return equipment.includes('dumbbell');
    if (m.id === 'resistance_band') return equipment.includes('band');
    return true;
  });
}

/** Sessions shown for a given number of available days: choose evenly across the week's templates. */
export function sessionsForDays(templates: typeof M1[number]['weekA'], days: number): typeof templates {
  const d = Math.max(1, Math.min(templates.length, days));
  const required = templates.filter((t) => !t.optional);
  if (d === templates.length) return templates;
  if (d <= required.length) {
    // Pick primary templates first; for PPL, 3 days = Push A, Pull A, Legs A.
    return required.slice(0, d);
  }
  // Add optional sessions after all required ones to fill extra days.
  const extras = templates.filter((t) => t.optional).slice(0, d - required.length);
  return [...required, ...extras];
}
