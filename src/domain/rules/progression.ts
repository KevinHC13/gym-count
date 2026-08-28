import type { LoggedSet, SetTarget } from '../models';
import { isEffective } from './volume';

export interface Suggestion {
  weightKg: number;
  reps: number;
  reason: 'subir' | 'mantener' | 'bajar';
}

/**
 * Sugerencia de progresión sobre la sesión anterior. Se muestra como texto discreto,
 * nunca precargada en el campo: la app sugiere, el usuario decide.
 *
 * El objetivo mínimo es opcional. Con solo `repsMax` la regla es la que usa la interfaz:
 * si todas las series llegaron a ese tope, toca subir peso; si no, buscar una repetición
 * más al mismo peso.
 *
 * Sin objetivo de repeticiones o sin historial no hay sugerencia. La app no inventa
 * recomendaciones sobre datos que no tiene. Ver documento 04 §9.
 */
export function suggestNext(
  previous: LoggedSet[],
  target: SetTarget,
  incrementKg: number,
): Suggestion | null {
  const repsMax = target.repsMax;
  if (repsMax === null) return null;

  const ref = previous.filter(isEffective);
  if (ref.length === 0) return null;

  const first = ref[0]!;
  const weightKg = first.weightKg ?? 0;
  const repsMin = target.repsMin;

  const allHitTop = ref.every((s) => (s.reps ?? 0) >= repsMax);
  if (allHitTop) {
    // Al subir el peso el objetivo sigue siendo el mismo: llegar al tope otra vez. Sin
    // mínimo definido, el tope es la única meta que hay.
    return { weightKg: weightKg + incrementKg, reps: repsMin ?? repsMax, reason: 'subir' };
  }

  const anyBelowMin = repsMin !== null && ref.some((s) => (s.reps ?? 0) < repsMin);
  if (anyBelowMin) {
    return { weightKg, reps: repsMin ?? 0, reason: 'mantener' };
  }

  return { weightKg, reps: (first.reps ?? 0) + 1, reason: 'mantener' };
}
