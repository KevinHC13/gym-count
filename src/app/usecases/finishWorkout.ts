import type { WorkoutId } from '@/domain/models';
import { isEffective } from '@/domain/rules/volume';
import type { Clock, LocalStore } from '@/ports';

/**
 * Termina la sesión en curso. Las series planeadas que quedaron sin completar se
 * conservan: no cuentan en ninguna métrica (documento 04 §1.1) y borrarlas escondería
 * qué se había planeado ese día.
 *
 * Sin sesión activa no hace nada: el botón solo existe cuando hay una.
 */
export function makeFinishWorkout(store: LocalStore, clock: Clock) {
  return async function finishWorkout(): Promise<WorkoutId | null> {
    return store.transact(async (r) => {
      const active = await r.workouts.getActive();
      if (!active) return null;

      await r.workouts.putHeader({
        ...active.header,
        status: 'completed',
        endedAt: clock.now(),
      });
      return active.header.id;
    });
  };
}

/**
 * Abandona la sesión en curso. `endedAt` queda en la última serie completada, o en
 * `startedAt` si no se completó ninguna: es la misma regla con la que el motor de sync
 * resuelve dos sesiones activas (decisión D-06), y así las dos rutas coinciden.
 */
export function makeAbandonWorkout(store: LocalStore) {
  return async function abandonWorkout(): Promise<WorkoutId | null> {
    return store.transact(async (r) => {
      const active = await r.workouts.getActive();
      if (!active) return null;

      const lastCompleted = active.sets
        .filter(isEffective)
        .map((set) => set.performedAt)
        .sort()
        .at(-1);

      await r.workouts.putHeader({
        ...active.header,
        status: 'abandoned',
        endedAt: lastCompleted ?? active.header.startedAt,
      });
      return active.header.id;
    });
  };
}
