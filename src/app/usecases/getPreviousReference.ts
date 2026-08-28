import type { ExerciseId, LoggedSet, WorkoutId } from '@/domain/models';
import { e1rm } from '@/domain/rules/e1rm';
import type { LocalStore } from '@/ports';

export interface PreviousReference {
  performedAt: string;
  /** La sesión anterior completa, en orden de posición. */
  sets: LoggedSet[];
  /** El mejor registro histórico, que no tiene por qué ser de esa sesión. */
  best: { weightKg: number; reps: number; e1rm: number } | null;
}

/**
 * La consulta más importante de la app: qué hiciste la vez pasada en este ejercicio.
 * Se busca la última sesión **completa**, no la última serie suelta, porque el usuario
 * necesita ver sus tres series y no un número. Ver documento 04 §8.
 */
export function makeGetPreviousReference(store: LocalStore) {
  return async function getPreviousReference(
    exerciseId: ExerciseId,
    currentWorkoutId?: WorkoutId,
  ): Promise<PreviousReference | null> {
    const sets = await store.history.lastSessionOf(exerciseId, currentWorkoutId);
    if (sets.length === 0) return null;

    const bestSet = await store.history.bestSetOf(exerciseId);
    return {
      performedAt: sets[0]!.performedAt,
      sets,
      best: bestSet
        ? {
            weightKg: bestSet.weightKg ?? 0,
            reps: bestSet.reps ?? 0,
            e1rm: e1rm(bestSet.weightKg ?? 0, bestSet.reps ?? 0),
          }
        : null,
    };
  };
}
