import type {
  PlannedSet,
  RoutineExercise,
  RoutineExerciseId,
  RoutineId,
  RoutineSetId,
} from '@/domain/models';
import { DomainError } from '@/domain/errors';
import type { Ids, LocalStore } from '@/ports';

/**
 * Copia la rutina con ids nuevos. Es una copia, no una referencia: editar la copia no
 * toca el original, igual que el snapshot de sesión.
 */
export function makeDuplicateRoutine(store: LocalStore, ids: Ids) {
  return async function duplicateRoutine(id: RoutineId, name?: string): Promise<RoutineId> {
    return store.transact(async (r) => {
      const source = await r.routines.getFull(id);
      if (!source) throw new DomainError('RUTINA_NO_ENCONTRADA', { id });

      const existing = await r.routines.list({ includeArchived: true });
      const newRoutineId = ids.newId<RoutineId>();

      const idByOldParent = new Map<RoutineExerciseId, RoutineExerciseId>();
      const exercises: RoutineExercise[] = source.exercises.map((exercise) => {
        const newId = ids.newId<RoutineExerciseId>();
        idByOldParent.set(exercise.id, newId);
        return { ...exercise, id: newId, routineId: newRoutineId };
      });

      const sets: PlannedSet[] = source.sets.map((set) => ({
        ...set,
        id: ids.newId<RoutineSetId>(),
        routineExerciseId: idByOldParent.get(set.routineExerciseId)!,
        target: { ...set.target },
      }));

      await r.routines.putFull({
        header: {
          ...source.header,
          id: newRoutineId,
          name: name?.trim() ?? `${source.header.name} (copia)`,
          sortOrder: (existing.at(-1)?.sortOrder ?? 0) + 10,
          isArchived: false,
        },
        exercises,
        sets,
      });

      return newRoutineId;
    });
  };
}
