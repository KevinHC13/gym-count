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
 * Sin rango objetivo o sin historial no hay sugerencia. La app no inventa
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
    return { weightKg: weightKg + incrementKg, reps: repsMin ?? 0, reason: 'subir' };
  }

  const anyBelowMin = repsMin !== null && ref.some((s) => (s.reps ?? 0) < repsMin);
  if (anyBelowMin) {
    return { weightKg, reps: repsMin ?? 0, reason: 'mantener' };
  }

  return { weightKg, reps: (first.reps ?? 0) + 1, reason: 'mantener' };
}
