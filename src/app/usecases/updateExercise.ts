import type { Exercise, ExerciseId } from '@/domain/models';
import { DomainError } from '@/domain/errors';
import { sameName } from '@/domain/rules/names';
import type { LocalStore } from '@/ports';

/** Edita un ejercicio del catálogo. El nombre sigue siendo único, sin contarse a sí
 * mismo; el resto de campos se reemplaza tal cual llega. */
export function makeUpdateExercise(store: LocalStore) {
  return async function updateExercise(exercise: Exercise): Promise<void> {
    return store.transact(async (r) => {
      const existing = await r.exercises.list({ includeArchived: true });
      if (existing.some((e) => e.id !== exercise.id && sameName(e.name, exercise.name))) {
        throw new DomainError('NOMBRE_DUPLICADO', { name: exercise.name });
      }
      await r.exercises.put({ ...exercise, name: exercise.name.trim() });
    });
  };
}

/** Desarchivar es la vuelta de `archiveExercise`: el ejercicio vuelve a ofrecerse al
 * armar rutinas. */
export function makeUnarchiveExercise(store: LocalStore) {
  return async function unarchiveExercise(id: ExerciseId): Promise<void> {
    return store.transact(async (r) => {
      const exercise = await r.exercises.get(id);
      if (!exercise) return;
      await r.exercises.put({ ...exercise, isArchived: false });
    });
  };
}
