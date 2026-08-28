import type { WorkoutWithChildren } from '@/domain/models';
import type { LocalStore } from '@/ports';

/** La sesión en curso vive en el almacén local, no en memoria de la interfaz: por eso
 * reanudar es solo volver a leerla. Ver documento 02 §11. */
export function makeResumeWorkout(store: LocalStore) {
  return async function resumeWorkout(): Promise<WorkoutWithChildren | null> {
    return store.workouts.getActive();
  };
}
