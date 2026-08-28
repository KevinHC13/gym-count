import type { RoutineId } from '@/domain/models';
import type { LocalStore } from '@/ports';

/** Archivar una rutina la saca de la lista sin tocar las sesiones que salieron de ella:
 * el historial es un snapshot y no depende de la plantilla. Ver decisión D-02. */
export function makeArchiveRoutine(store: LocalStore) {
  return async function archiveRoutine(id: RoutineId): Promise<void> {
    await store.routines.archive(id);
  };
}
