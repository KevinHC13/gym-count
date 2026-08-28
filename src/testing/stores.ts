import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { makeFixedClock, makeMemoryStore, makeSeqIds, type SeedData } from '@/adapters/memory';
import { makeDexieStore, openGymDb, type GymDb } from '@/adapters/dexie';
import type { LocalStore } from '@/ports';

export type { SeedData };

export interface StoreCase {
  name: string;
  /** Crea un almacén vacío o sembrado. La suite de casos de uso corre contra cada
   * implementación **sin cambios**: si un test necesita ramificar, el puerto está mal
   * diseñado. Ver documento 02 §9. */
  make: (seed?: SeedData) => Promise<LocalStore> | LocalStore;
  /** Se llama al terminar cada test (cerrar y borrar la base, en Dexie). */
  dispose?: (store: LocalStore) => Promise<void> | void;
}

/** Reloj de la siembra. No es el reloj de los casos de uso: cada test inyecta el suyo. */
const SEED_AT = '2026-01-01T00:00:00.000Z';

const openDexie = async (seed: SeedData = {}): Promise<LocalStore> => {
  const db = await openGymDb(`test-${Math.random().toString(36).slice(2)}`);
  const store = makeDexieStore(db, 'u-test', makeFixedClock(SEED_AT));
  databases.set(store, db);

  // La siembra pasa por el propio puerto, no por Dexie: así el estado inicial es el
  // mismo que produciría la app y no una fila inventada a mano.
  await store.transact(async (r) => {
    for (const group of seed.groups ?? []) await r.groups.put(group);
    for (const exercise of seed.exercises ?? []) await r.exercises.put(exercise);
    for (const routine of seed.routines ?? []) {
      const exercises = (seed.routineExercises ?? []).filter((e) => e.routineId === routine.id);
      const parents = new Set(exercises.map((e) => e.id as string));
      await r.routines.putFull({
        header: routine,
        exercises,
        sets: (seed.routineSets ?? []).filter((s) => parents.has(s.routineExerciseId)),
      });
    }
    for (const workout of seed.workouts ?? []) await r.workouts.putHeader(workout);
    if (seed.workoutExercises?.length) await r.workouts.putExercises(seed.workoutExercises);
    if (seed.workoutSets?.length) await r.workouts.putSets(seed.workoutSets);
    for (const entry of seed.bodyWeights ?? []) await r.bodyWeights.put(entry);
    if (seed.settings) {
      await r.settings.put({ ...(await r.settings.get()), ...seed.settings });
    }
  });

  return store;
};

const databases = new Map<LocalStore, GymDb>();

/** Implementaciones del puerto `LocalStore` contra las que corre la suite. */
export const storeCases: StoreCase[] = [
  { name: 'memory', make: (seed) => makeMemoryStore(seed) },
  {
    name: 'dexie',
    make: openDexie,
    dispose: async (store) => {
      const db = databases.get(store);
      if (!db) return;
      databases.delete(store);
      db.close();
      await Dexie.delete(db.name);
    },
  },
];

export { makeFixedClock, makeSeqIds };
