import type { RoutineWithChildren } from '@/domain/models';
import { DomainError } from '@/domain/errors';
import type { LocalStore } from '@/ports';

/** Renumera posiciones desde 1 respetando el orden recibido. La interfaz reordena
 * arrastrando; que las posiciones queden contiguas es responsabilidad de aquí. */
const renumber = (routine: RoutineWithChildren): RoutineWithChildren => {
  const exercises = [...routine.exercises]
    .sort((a, b) => a.position - b.position)
    .map((exercise, index) => ({ ...exercise, position: index + 1 }));

  const sets = exercises.flatMap((exercise) =>
    routine.sets
      .filter((set) => set.routineExerciseId === exercise.id)
      .sort((a, b) => a.position - b.position)
      .map((set, index) => ({ ...set, position: index + 1 })),
  );

  return { header: routine.header, exercises, sets };
};

export function makeUpdateRoutine(store: LocalStore) {
  return async function updateRoutine(routine: RoutineWithChildren): Promise<void> {
    return store.transact(async (r) => {
      const current = await r.routines.getFull(routine.header.id);
      if (!current) throw new DomainError('RUTINA_NO_ENCONTRADA', { id: routine.header.id });
      await r.routines.putFull(renumber(routine));
    });
  };
}
