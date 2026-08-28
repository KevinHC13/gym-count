import type { Routine, RoutineId } from '@/domain/models';
import type { Ids, LocalStore } from '@/ports';

export interface CreateRoutineInput {
  name: string;
  notes?: string | null;
}

/** Crea la rutina vacía. Los ejercicios y series se agregan con `updateRoutine`, que
 * es una sola escritura de la rutina completa. */
export function makeCreateRoutine(store: LocalStore, ids: Ids) {
  return async function createRoutine(input: CreateRoutineInput): Promise<RoutineId> {
    return store.transact(async (r) => {
      const existing = await r.routines.list({ includeArchived: true });
      const routine: Routine = {
        id: ids.newId<RoutineId>(),
        name: input.name.trim(),
        notes: input.notes ?? null,
        sortOrder: (existing.at(-1)?.sortOrder ?? 0) + 10,
        isArchived: false,
      };
      await r.routines.putFull({ header: routine, exercises: [], sets: [] });
      return routine.id;
    });
  };
}
