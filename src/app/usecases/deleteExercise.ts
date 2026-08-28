import type { ExerciseId } from '@/domain/models';
import { DomainError } from '@/domain/errors';
import type { LocalStore } from '@/ports';

/**
 * Borrado físico, y solo si el ejercicio nunca se usó. En cualquier otro caso la app
 * ofrece archivar: los FK del historial son `on delete restrict` justamente para que
 * no haya forma de destruirlo. Ver documento 01 §4.4.
 *
 * `meta.reason` distingue las dos razones por las que se bloquea, para que la interfaz
 * pueda decir cuál rutina lo está usando.
 */
export function makeDeleteExercise(store: LocalStore) {
  return async function deleteExercise(id: ExerciseId): Promise<void> {
    return store.transact(async (r) => {
      if (await r.exercises.hasHistory(id)) {
        throw new DomainError('EJERCICIO_CON_HISTORIAL', { reason: 'historial' });
      }

      // El puerto no tiene un índice inverso rutina→ejercicio; con las rutinas de un
      // usuario el recorrido es trivial y evita romper una llave foránea en el push.
      const routines = await r.routines.list({ includeArchived: true });
      const usedIn: string[] = [];
      for (const routine of routines) {
        const full = await r.routines.getFull(routine.id);
        if (full?.exercises.some((e) => e.exerciseId === id)) usedIn.push(routine.name);
      }
      if (usedIn.length > 0) {
        throw new DomainError('EJERCICIO_CON_HISTORIAL', { reason: 'rutina', routines: usedIn });
      }

      await r.exercises.remove(id);
    });
  };
}
