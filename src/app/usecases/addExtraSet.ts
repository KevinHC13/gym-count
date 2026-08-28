import type { LoggedSet, SetId, WorkoutExerciseId } from '@/domain/models';
import type { Clock, Ids, LocalStore } from '@/ports';
import { byPosition, lastPosition } from './support';

/**
 * Agrega una serie más al ejercicio, al final. Copia tipo y objetivo de la última serie
 * planeada, que es lo que el usuario espera al pulsar "otra serie": el objetivo del día
 * ya está fijado y no se reescribe desde la rutina.
 */
export function makeAddExtraSet(store: LocalStore, ids: Ids, clock: Clock) {
  return async function addExtraSet(workoutExerciseId: WorkoutExerciseId): Promise<SetId | null> {
    return store.transact(async (r) => {
      const active = await r.workouts.getActive();
      const exercise = active?.exercises.find((e) => e.id === workoutExerciseId);
      if (!active || !exercise) return null;

      const siblings = active.sets
        .filter((s) => s.workoutExerciseId === workoutExerciseId)
        .sort(byPosition);
      const last = siblings.at(-1);

      const extra: LoggedSet = {
        id: ids.newId<SetId>(),
        workoutExerciseId,
        exerciseId: exercise.exerciseId,
        performedAt: clock.now(),
        position: lastPosition(siblings) + 1,
        setType: last?.setType ?? 'normal',
        weightKg: null,
        reps: null,
        rir: null,
        isCompleted: false,
        target: last ? { ...last.target } : { repsMin: null, repsMax: null, weightKg: null },
        notes: null,
      };
      await r.workouts.putSets([extra]);
      return extra.id;
    });
  };
}

/**
 * Quita una serie de la sesión en curso y renumera las que quedan, para que no aparezca
 * un hueco en la numeración que la interfaz muestra al lado de cada fila.
 */
export function makeRemoveSet(store: LocalStore) {
  return async function removeSet(setId: SetId): Promise<void> {
    return store.transact(async (r) => {
      const active = await r.workouts.getActive();
      const set = active?.sets.find((s) => s.id === setId);
      if (!active || !set) return;

      await r.workouts.deleteSet(setId);

      const remaining = active.sets
        .filter((s) => s.workoutExerciseId === set.workoutExerciseId && s.id !== setId)
        .sort(byPosition)
        .map((s, index) => ({ ...s, position: index + 1 }));
      if (remaining.length > 0) await r.workouts.putSets(remaining);
    });
  };
}
