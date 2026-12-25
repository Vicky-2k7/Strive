// Server-side lookup data built from the generated seed module.
import { EXERCISES, MUSCLES } from './seed.mjs';

export const seedClientData = {
  exerciseById: Object.fromEntries(EXERCISES.map((e) => [e.id, e])),
  muscleById: Object.fromEntries(MUSCLES.map((m) => [m.id, m])),
};
