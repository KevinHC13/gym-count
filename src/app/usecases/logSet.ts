import type { LoggedSet, SetId } from '@/domain/models';
import { computePersonalRecords } from '@/domain/rules/records';
import { detectPr } from '@/domain/rules/records';
import { progressMetricFor } from '@/domain/rules/progress';
import type { Clock, LocalStore, Repos } from '@/ports';

export interface LogSetInput {
  setId: SetId;
  weightKg: number | null;
  reps: number | null;
  rir?: number | null;
}

export interface LogSetResult {
  set: LoggedSet;
  /** Qué récord se rompió con esta serie, si alguno. Solo el e1RM dispara aviso.
   * Ver documento 04 §7. */
  pr: 'e1rm' | 'reps' | null;
}

const EPOCH = '1970-01-01T00:00:00.000Z';

/** Busca la serie en la sesión en curso. La captura solo ocurre ahí; editar una sesión
 * pasada es otro caso de uso (C24). */
const findInActive = async (r: Repos, setId: SetId) => {
  const active = await r.workouts.getActive();
  const set = active?.sets.find((s) => s.id === setId) ?? null;
  return { active, set };
};

/**
 * Marca la serie como completada con lo que se capturó y sella `performedAt` con el
 * reloj inyectado: es la hora real de la serie, no la del inicio de la sesión.
 */
export function makeLogSet(store: LocalStore, clock: Clock) {
  return async function logSet(input: LogSetInput): Promise<LogSetResult | null> {
    return store.transact(async (r) => {
      const { set } = await findInActive(r, input.setId);
      if (!set) return null;

      // El récord se calcula **antes** de escribir, para comparar contra el pasado y no
      // contra la serie que se acaba de hacer.
      const exercise = await r.exercises.get(set.exerciseId);
      const history = await r.history.setsSince(set.exerciseId, EPOCH);
      const previous = computePersonalRecords(history);

      const logged: LoggedSet = {
        ...set,
        weightKg: input.weightKg,
        reps: input.reps,
        rir: input.rir ?? set.rir,
        isCompleted: true,
        performedAt: clock.now(),
      };
      await r.workouts.putSets([logged]);

      const metric = exercise ? progressMetricFor(exercise, [...history, logged]) : 'e1rm';
      return { set: logged, pr: detectPr(logged, previous, metric) };
    });
  };
}

/** Desmarca la serie sin borrar lo capturado: el usuario suele corregir y volver a
 * completar, y perder el peso escrito sería hostil. */
export function makeUncompleteSet(store: LocalStore) {
  return async function uncompleteSet(setId: SetId): Promise<void> {
    return store.transact(async (r) => {
      const { set } = await findInActive(r, setId);
      if (!set) return;
      await r.workouts.putSets([{ ...set, isCompleted: false }]);
    });
  };
}
