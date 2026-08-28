import type { ExerciseId } from '@/domain/models';
import type { LocalStore } from '@/ports';

/** Archivar es la salida siempre disponible: el ejercicio deja de ofrecerse al armar
 * rutinas y el historial sigue intacto. Ver documento 01 §4.4. */
export function makeArchiveExercise(store: LocalStore) {
  return async function archiveExercise(id: ExerciseId): Promise<void> {
    await store.exercises.archive(id);
  };
}
