import type { Exercise, ExerciseGroup, ExerciseId, GroupId, LoadType } from '@/domain/models';
import type { Ids, LocalStore } from '@/ports';

export interface SeedGroup {
  seedKey: string;
  name: string;
  sortOrder: number;
}

export interface SeedExercise {
  seedKey: string;
  name: string;
  group: string;
  loadType: LoadType;
  isUnilateral: boolean;
  defaultRestSeconds: number | null;
}

export interface SeedCatalog {
  version: number;
  groups: SeedGroup[];
  exercises: SeedExercise[];
}

export interface SeedResult {
  groups: number;
  exercises: number;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isLoadType = (value: unknown): value is LoadType =>
  value === 'external' || value === 'bodyweight';

/** El catálogo llega de un JSON del bundle: se valida antes de escribir nada, para que un
 * archivo mal editado falle aquí y no a medio arranque. */
export function parseSeedCatalog(input: unknown): SeedCatalog {
  if (!isRecord(input) || typeof input.version !== 'number') {
    throw new Error('Catálogo semilla inválido: falta la versión');
  }
  const groups = Array.isArray(input.groups) ? input.groups : [];
  const exercises = Array.isArray(input.exercises) ? input.exercises : [];

  return {
    version: input.version,
    groups: groups.map((raw): SeedGroup => {
      if (!isRecord(raw) || typeof raw.seedKey !== 'string' || typeof raw.name !== 'string') {
        throw new Error('Catálogo semilla inválido: grupo mal formado');
      }
      return {
        seedKey: raw.seedKey,
        name: raw.name,
        sortOrder: typeof raw.sortOrder === 'number' ? raw.sortOrder : 0,
      };
    }),
    exercises: exercises.map((raw): SeedExercise => {
      if (
        !isRecord(raw) ||
        typeof raw.seedKey !== 'string' ||
        typeof raw.name !== 'string' ||
        typeof raw.group !== 'string' ||
        !isLoadType(raw.loadType)
      ) {
        throw new Error('Catálogo semilla inválido: ejercicio mal formado');
      }
      return {
        seedKey: raw.seedKey,
        name: raw.name,
        group: raw.group,
        loadType: raw.loadType,
        isUnilateral: raw.isUnilateral === true,
        defaultRestSeconds:
          typeof raw.defaultRestSeconds === 'number' ? raw.defaultRestSeconds : null,
      };
    }),
  };
}

/**
 * Aplica el catálogo semilla. Reglas del documento 01 §8:
 *
 * 1. Corre al crear la identidad local y en cada arranque con `seedVersion` atrasado.
 * 2. Inserta solo los `seedKey` que no existan; nunca actualiza filas existentes, así que
 *    renombrar "Dominadas" a "Pull ups" sobrevive al siguiente arranque.
 * 3. Todo local y en una sola transacción. No depende del servidor.
 */
export function makeApplySeed(store: LocalStore, ids: Ids) {
  return async function applySeed(catalog: SeedCatalog): Promise<SeedResult> {
    return store.transact(async (r) => {
      const settings = await r.settings.get();
      if (settings.seedVersion >= catalog.version) return { groups: 0, exercises: 0 };

      const groupIdByKey = await r.seed.seedIds('exerciseGroups');
      let insertedGroups = 0;
      for (const seedGroup of catalog.groups) {
        if (groupIdByKey.has(seedGroup.seedKey)) continue;
        const group: ExerciseGroup = {
          id: ids.newId<GroupId>(),
          name: seedGroup.name,
          sortOrder: seedGroup.sortOrder,
          isArchived: false,
        };
        await r.seed.putGroup(group, seedGroup.seedKey);
        groupIdByKey.set(seedGroup.seedKey, group.id);
        insertedGroups += 1;
      }

      const exerciseIdByKey = await r.seed.seedIds('exercises');
      let insertedExercises = 0;
      for (const seedExercise of catalog.exercises) {
        if (exerciseIdByKey.has(seedExercise.seedKey)) continue;
        const groupId = groupIdByKey.get(seedExercise.group);
        // Un ejercicio cuyo grupo no existe se salta: insertarlo sin grupo rompería la
        // llave foránea al sincronizar.
        if (groupId === undefined) continue;

        const exercise: Exercise = {
          id: ids.newId<ExerciseId>(),
          groupId: groupId as GroupId,
          name: seedExercise.name,
          loadType: seedExercise.loadType,
          isUnilateral: seedExercise.isUnilateral,
          defaultRestSeconds: seedExercise.defaultRestSeconds,
          notes: null,
          isArchived: false,
        };
        await r.seed.putExercise(exercise, seedExercise.seedKey);
        insertedExercises += 1;
      }

      await r.settings.put({ ...settings, seedVersion: catalog.version });
      return { groups: insertedGroups, exercises: insertedExercises };
    });
  };
}
