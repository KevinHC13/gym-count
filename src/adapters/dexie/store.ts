import Dexie, { type Table } from 'dexie';
import type {
  BodyWeight,
  EffectiveSetRow,
  Exercise,
  ExerciseGroup,
  ExerciseId,
  GroupId,
  LoggedSet,
  Routine,
  RoutineId,
  RoutineWithChildren,
  SetId,
  Settings,
  Workout,
  WorkoutExercise,
  WorkoutExerciseId,
  WorkoutId,
  WorkoutSummary,
  WorkoutWithChildren,
} from '@/domain/models';
import { e1rm } from '@/domain/rules/e1rm';
import { countsForPr, isEffective, setTonnage } from '@/domain/rules/volume';
import type { Clock, LocalStore, Repos, TableName, Watchable } from '@/ports';
import type { GymDb } from './db';
import {
  bodyWeightToDomain,
  bodyWeightToRecord,
  exerciseToDomain,
  exerciseToRecord,
  groupToDomain,
  groupToRecord,
  loggedSetToDomain,
  loggedSetToRecord,
  plannedSetToDomain,
  plannedSetToRecord,
  routineExerciseToDomain,
  routineExerciseToRecord,
  routineToDomain,
  routineToRecord,
  settingsToDomain,
  settingsToRecord,
  workoutExerciseToDomain,
  workoutExerciseToRecord,
  workoutToDomain,
  workoutToRecord,
  type RecordMeta,
} from './mappers';
import { enqueue } from './outbox';
import { toPayload } from './payloads';
import type {
  BaseRecord,
  BodyWeightRecord,
  ExerciseGroupRecord,
  ExerciseRecord,
  RoutineExerciseRecord,
  RoutineRecord,
  RoutineSetRecord,
  SettingsRecord,
  WorkoutExerciseRecord,
  WorkoutRecord,
  WorkoutSetRecord,
} from './records';
import { makeTransactor } from './tx';
import { fromLiveQuery } from './watch';

const DEFAULT_SETTINGS = {
  unit: 'kg',
  weightIncrementKg: 2.5,
  barWeightKg: 20,
  availablePlatesKg: [25, 20, 15, 10, 5, 2.5, 1.25],
  defaultRestSeconds: 120,
  timerSound: true,
  timezone: 'America/Monterrey',
  seedVersion: 0,
} satisfies Settings;

/** Toda consulta ignora los tombstones. La purga física es aparte. */
const alive = <T extends BaseRecord>(rows: T[]): T[] => rows.filter((r) => r.deletedAt === null);

const byPosition = <T extends { position: number }>(a: T, b: T): number => a.position - b.position;
const bySortOrder = <T extends { sortOrder: number; name: string }>(a: T, b: T): number =>
  a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'es');
const byName = <T extends { name: string }>(a: T, b: T): number =>
  a.name.localeCompare(b.name, 'es');

/**
 * Adaptador Dexie del puerto `LocalStore`. Escribe el outbox dentro de la misma
 * transacción que el dato: si el caso de uso tuviera que acordarse de encolar, algún día
 * se le olvidaría en uno. Ver documento 02 §8.1.
 */
export function makeDexieStore(db: GymDb, userId: string, clock: Clock): LocalStore {
  const txr = makeTransactor(db);

  /**
   * Tablas del ámbito vigente: las de la transacción si hay una abierta, las de la base
   * si no. Se leen como getters para que cada acceso pregunte por el ámbito del momento.
   */
  const t = {
    get exerciseGroups() {
      return txr.scope().table<ExerciseGroupRecord>('exerciseGroups');
    },
    get exercises() {
      return txr.scope().table<ExerciseRecord>('exercises');
    },
    get routines() {
      return txr.scope().table<RoutineRecord>('routines');
    },
    get routineExercises() {
      return txr.scope().table<RoutineExerciseRecord>('routineExercises');
    },
    get routineSets() {
      return txr.scope().table<RoutineSetRecord>('routineSets');
    },
    get workouts() {
      return txr.scope().table<WorkoutRecord>('workouts');
    },
    get workoutExercises() {
      return txr.scope().table<WorkoutExerciseRecord>('workoutExercises');
    },
    get workoutSets() {
      return txr.scope().table<WorkoutSetRecord>('workoutSets');
    },
    get bodyWeights() {
      return txr.scope().table<BodyWeightRecord>('bodyWeights');
    },
    get settings() {
      return txr.scope().table<SettingsRecord>('settings');
    },
  };

  /** Metadatos de la fila: `createdAt` y `syncedAt` se heredan de la versión anterior,
   * `updatedAt` siempre sale del reloj inyectado porque decide el ganador en LWW. */
  const metaOf = async <T extends BaseRecord>(
    table: Table<T, string>,
    id: string,
    deletedAt: string | null = null,
  ): Promise<RecordMeta & { previous: T | undefined }> => {
    const previous = await table.get(id);
    const now = clock.now();
    return {
      userId,
      createdAt: previous?.createdAt ?? now,
      updatedAt: now,
      deletedAt,
      syncedAt: previous?.syncedAt ?? null,
      previous,
    };
  };

  /** Guarda la fila y encola su operación. Nunca se llama una sin la otra. */
  const put = async <T extends BaseRecord>(
    table: Table<T, string>,
    entity: TableName,
    record: T,
  ): Promise<void> =>
    txr.run(async () => {
      await table.put(record);
      await enqueue(txr.scope(), {
        entity,
        entityId: record.id,
        op: record.deletedAt === null ? 'upsert' : 'delete',
        payload: toPayload(record),
        createdAt: record.updatedAt,
      });
    });

  /** Borrado lógico: la fila queda como tombstone para que el borrado viaje. */
  const softDelete = async <T extends BaseRecord>(
    table: Table<T, string>,
    entity: TableName,
    id: string,
  ): Promise<void> => {
    const existing = await table.get(id);
    if (!existing) return;
    const now = clock.now();
    await put(table, entity, { ...existing, updatedAt: now, deletedAt: now });
  };

  // Nada de `Promise.all` dentro de una transacción: Dexie pierde la zona al esperar una
  // promesa nativa que tarda más de un tick y la transacción se cierra antes de tiempo
  // (PrematureCommitError). Los recorridos van en serie a propósito.
  const setsOfWorkout = async (workoutId: WorkoutId) => {
    const exercises = alive(
      await t.workoutExercises.where('workoutId').equals(workoutId).toArray(),
    );
    const sets = [];
    for (const exercise of exercises) {
      sets.push(...(await t.workoutSets.where('workoutExerciseId').equals(exercise.id).toArray()));
    }
    return { exercises, sets: alive(sets) };
  };

  const toSummary = async (header: Workout): Promise<WorkoutSummary> => {
    const { exercises, sets } = await setsOfWorkout(header.id);
    const unilateralBy = new Map(
      exercises.map((e) => [e.exerciseId as ExerciseId, e.isUnilateral]),
    );
    const domainSets = sets.map(loggedSetToDomain);
    const effective = domainSets.filter(isEffective);
    return {
      id: header.id,
      routineName: header.routineName,
      status: header.status,
      startedAt: header.startedAt,
      endedAt: header.endedAt,
      exerciseCount: new Set(effective.map((s) => s.workoutExerciseId)).size,
      effectiveSetCount: effective.length,
      tonnageKg: domainSets.reduce(
        (sum, s) => sum + setTonnage(s, unilateralBy.get(s.exerciseId) ?? false),
        0,
      ),
    };
  };

  const fullWorkout = async (id: WorkoutId): Promise<WorkoutWithChildren | null> => {
    const header = await t.workouts.get(id);
    if (!header || header.deletedAt !== null) return null;
    const { exercises, sets } = await setsOfWorkout(id);
    return {
      header: workoutToDomain(header),
      exercises: exercises.map(workoutExerciseToDomain).sort(byPosition),
      sets: sets.map(loggedSetToDomain).sort(byPosition),
    };
  };

  const activeWorkout = async (): Promise<WorkoutWithChildren | null> => {
    const candidates = alive(await t.workouts.where('status').equals('in_progress').toArray());
    // Si hubiera más de una, gana la más reciente: misma regla que la decisión D-06.
    const header = candidates.sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
    return header ? fullWorkout(header.id as WorkoutId) : null;
  };

  const recentSummaries = async (limit: number): Promise<WorkoutSummary[]> => {
    const headers = alive(await t.workouts.orderBy('startedAt').reverse().toArray()).slice(
      0,
      limit,
    );
    const summaries: WorkoutSummary[] = [];
    for (const header of headers) summaries.push(await toSummary(workoutToDomain(header)));
    return summaries;
  };

  /** Historial de un ejercicio por el índice compuesto `[exerciseId+performedAt]`. */
  const historyOf = async (exerciseId: ExerciseId, fromIso = '') =>
    alive(
      await t.workoutSets
        .where('[exerciseId+performedAt]')
        .between([exerciseId, fromIso], [exerciseId, '￿'])
        .toArray(),
    );

  const readSettings = async (): Promise<Settings> => {
    const record = await t.settings.get(userId);
    return record ? settingsToDomain(record) : { ...DEFAULT_SETTINGS };
  };

  const repos: Repos = {
    groups: {
      list: async ({ includeArchived = false } = {}) =>
        alive(await t.exerciseGroups.toArray())
          .filter((g) => includeArchived || g.archivedAt === null)
          .map(groupToDomain)
          .sort(bySortOrder),

      get: async (id) => {
        const record = await t.exerciseGroups.get(id);
        return record && record.deletedAt === null ? groupToDomain(record) : null;
      },

      put: async (group: ExerciseGroup) => {
        const meta = await metaOf(t.exerciseGroups, group.id);
        await put(
          t.exerciseGroups,
          'exerciseGroups',
          groupToRecord(group, {
            ...meta,
            seedKey: meta.previous?.seedKey ?? null,
            archivedAt: group.isArchived ? (meta.previous?.archivedAt ?? meta.updatedAt) : null,
          }),
        );
      },

      archive: async (id: GroupId) => {
        const existing = await t.exerciseGroups.get(id);
        if (!existing) return;
        const now = clock.now();
        await put(t.exerciseGroups, 'exerciseGroups', {
          ...existing,
          archivedAt: existing.archivedAt ?? now,
          updatedAt: now,
        });
      },

      remove: (id: GroupId) => softDelete(t.exerciseGroups, 'exerciseGroups', id),

      hasExercises: async (id: GroupId) =>
        alive(await t.exercises.where('groupId').equals(id).toArray()).length > 0,

      watchAll: (): Watchable<ExerciseGroup[]> =>
        fromLiveQuery(async () =>
          alive(await t.exerciseGroups.toArray())
            .filter((g) => g.archivedAt === null)
            .map(groupToDomain)
            .sort(bySortOrder),
        ),
    },

    exercises: {
      list: async ({ includeArchived = false } = {}) =>
        alive(await t.exercises.toArray())
          .filter((e) => includeArchived || e.archivedAt === null)
          .map(exerciseToDomain)
          .sort(byName),

      get: async (id) => {
        const record = await t.exercises.get(id);
        return record && record.deletedAt === null ? exerciseToDomain(record) : null;
      },

      put: async (exercise: Exercise) => {
        const meta = await metaOf(t.exercises, exercise.id);
        await put(
          t.exercises,
          'exercises',
          exerciseToRecord(exercise, {
            ...meta,
            seedKey: meta.previous?.seedKey ?? null,
            archivedAt: exercise.isArchived ? (meta.previous?.archivedAt ?? meta.updatedAt) : null,
          }),
        );
      },

      archive: async (id: ExerciseId) => {
        const existing = await t.exercises.get(id);
        if (!existing) return;
        const now = clock.now();
        await put(t.exercises, 'exercises', {
          ...existing,
          archivedAt: existing.archivedAt ?? now,
          updatedAt: now,
        });
      },

      remove: (id: ExerciseId) => softDelete(t.exercises, 'exercises', id),

      hasHistory: async (id: ExerciseId) => (await historyOf(id)).length > 0,

      watchAll: (): Watchable<Exercise[]> =>
        fromLiveQuery(async () =>
          alive(await t.exercises.toArray())
            .filter((e) => e.archivedAt === null)
            .map(exerciseToDomain)
            .sort(byName),
        ),
    },

    routines: {
      list: async ({ includeArchived = false } = {}) =>
        alive(await t.routines.toArray())
          .filter((r) => includeArchived || r.archivedAt === null)
          .map(routineToDomain)
          .sort(bySortOrder),

      getFull: async (id: RoutineId): Promise<RoutineWithChildren | null> => {
        const header = await t.routines.get(id);
        if (!header || header.deletedAt !== null) return null;
        const exercises = alive(await t.routineExercises.where('routineId').equals(id).toArray());
        const sets = [];
        for (const exercise of exercises) {
          sets.push(
            ...(await t.routineSets.where('routineExerciseId').equals(exercise.id).toArray()),
          );
        }
        return {
          header: routineToDomain(header),
          exercises: exercises.map(routineExerciseToDomain).sort(byPosition),
          sets: alive(sets).map(plannedSetToDomain).sort(byPosition),
        };
      },

      putFull: (routine: RoutineWithChildren) =>
        txr.run(async () => {
          const headerMeta = await metaOf(t.routines, routine.header.id);
          await put(
            t.routines,
            'routines',
            routineToRecord(routine.header, {
              ...headerMeta,
              archivedAt: routine.header.isArchived
                ? (headerMeta.previous?.archivedAt ?? headerMeta.updatedAt)
                : null,
            }),
          );

          // Reemplazo completo: lo que ya no viene se borra lógicamente, para que el
          // borrado también viaje al servidor.
          const previousExercises = alive(
            await t.routineExercises.where('routineId').equals(routine.header.id).toArray(),
          );
          const keptExercises = new Set(routine.exercises.map((e) => e.id as string));
          const previousSets = [];
          for (const exercise of previousExercises) {
            previousSets.push(
              ...(await t.routineSets.where('routineExerciseId').equals(exercise.id).toArray()),
            );
          }
          const keptSets = new Set(routine.sets.map((s) => s.id as string));

          for (const set of alive(previousSets)) {
            if (!keptSets.has(set.id)) await softDelete(t.routineSets, 'routineSets', set.id);
          }
          for (const exercise of previousExercises) {
            if (!keptExercises.has(exercise.id)) {
              await softDelete(t.routineExercises, 'routineExercises', exercise.id);
            }
          }

          for (const exercise of routine.exercises) {
            const meta = await metaOf(t.routineExercises, exercise.id);
            await put(
              t.routineExercises,
              'routineExercises',
              routineExerciseToRecord(exercise, meta),
            );
          }
          for (const set of routine.sets) {
            const meta = await metaOf(t.routineSets, set.id);
            await put(t.routineSets, 'routineSets', plannedSetToRecord(set, meta));
          }
        }),

      archive: async (id: RoutineId) => {
        const existing = await t.routines.get(id);
        if (!existing) return;
        const now = clock.now();
        await put(t.routines, 'routines', {
          ...existing,
          archivedAt: existing.archivedAt ?? now,
          updatedAt: now,
        });
      },

      watchAll: (): Watchable<Routine[]> =>
        fromLiveQuery(async () =>
          alive(await t.routines.toArray())
            .filter((r) => r.archivedAt === null)
            .map(routineToDomain)
            .sort(bySortOrder),
        ),
    },

    workouts: {
      getActive: () => activeWorkout(),
      getFull: (id) => fullWorkout(id),
      listRecent: (limit) => recentSummaries(limit),

      putHeader: async (workout: Workout) => {
        const meta = await metaOf(t.workouts, workout.id);
        await put(t.workouts, 'workouts', workoutToRecord(workout, meta));
      },

      putExercises: (items: WorkoutExercise[]) =>
        txr.run(async () => {
          for (const item of items) {
            const meta = await metaOf(t.workoutExercises, item.id);
            await put(t.workoutExercises, 'workoutExercises', workoutExerciseToRecord(item, meta));
          }
        }),

      putSets: (sets: LoggedSet[]) =>
        txr.run(async () => {
          for (const set of sets) {
            const meta = await metaOf(t.workoutSets, set.id);
            await put(t.workoutSets, 'workoutSets', loggedSetToRecord(set, meta));
          }
        }),

      deleteExercise: (id: WorkoutExerciseId) =>
        txr.run(async () => {
          const sets = alive(await t.workoutSets.where('workoutExerciseId').equals(id).toArray());
          for (const set of sets) await softDelete(t.workoutSets, 'workoutSets', set.id);
          await softDelete(t.workoutExercises, 'workoutExercises', id);
        }),

      deleteSet: (id: SetId) => softDelete(t.workoutSets, 'workoutSets', id),

      watchActive: (): Watchable<WorkoutWithChildren | null> => fromLiveQuery(activeWorkout),
      watchRecent: (limit): Watchable<WorkoutSummary[]> =>
        fromLiveQuery(() => recentSummaries(limit)),
    },

    history: {
      lastSessionOf: async (exerciseId, excludeWorkoutId) => {
        // Se camina el índice [exerciseId+performedAt] hacia atrás por lotes hasta topar
        // con la primera serie utilizable, en vez de traer el historial entero: con
        // cientos de sesiones sembradas la diferencia es de dos órdenes de magnitud.
        const parents = new Map<string, WorkoutExerciseRecord | undefined>();
        const headers = new Map<string, WorkoutRecord | undefined>();

        const workoutIdOf = async (set: LoggedSet): Promise<string | null> => {
          const parentId = set.workoutExerciseId as string;
          if (!parents.has(parentId)) parents.set(parentId, await t.workoutExercises.get(parentId));
          const parent = parents.get(parentId);
          if (!parent || parent.deletedAt !== null) return null;
          if (!headers.has(parent.workoutId)) {
            headers.set(parent.workoutId, await t.workouts.get(parent.workoutId));
          }
          const header = headers.get(parent.workoutId);
          if (!header || header.deletedAt !== null) return null;
          // La sesión en curso no es referencia de nada: todavía se está haciendo.
          if (header.status === 'in_progress') return null;
          if (header.id === excludeWorkoutId) return null;
          return header.id;
        };

        const BATCH = 60;
        let found: string | null = null;
        for (let offset = 0; found === null; offset += BATCH) {
          const batch = alive(
            await t.workoutSets
              .where('[exerciseId+performedAt]')
              .between([exerciseId, Dexie.minKey], [exerciseId, Dexie.maxKey])
              .reverse()
              .offset(offset)
              .limit(BATCH)
              .toArray(),
          ).map(loggedSetToDomain);
          if (batch.length === 0) return [];

          for (const set of batch) {
            if (!isEffective(set)) continue;
            const workoutId = await workoutIdOf(set);
            if (workoutId !== null) {
              found = workoutId;
              break;
            }
          }
        }

        // Ya con la sesión identificada, sus series salen por el índice del padre.
        const ownParents = alive(
          await t.workoutExercises.where('workoutId').equals(found).toArray(),
        ).filter((e) => e.exerciseId === exerciseId);
        const sets: LoggedSet[] = [];
        for (const parent of ownParents) {
          sets.push(
            ...alive(await t.workoutSets.where('workoutExerciseId').equals(parent.id).toArray())
              .map(loggedSetToDomain)
              .filter(isEffective),
          );
        }
        return sets.sort(byPosition);
      },

      bestSetOf: async (exerciseId) =>
        (await historyOf(exerciseId))
          .map(loggedSetToDomain)
          .filter(countsForPr)
          .reduce<LoggedSet | null>(
            (best, set) =>
              best === null ||
              e1rm(set.weightKg ?? 0, set.reps ?? 0) > e1rm(best.weightKg ?? 0, best.reps ?? 0)
                ? set
                : best,
            null,
          ),

      setsSince: async (exerciseId, fromIso) =>
        (await historyOf(exerciseId, fromIso)).map(loggedSetToDomain).filter(isEffective),

      effectiveSetsBetween: async (fromIso, toIso): Promise<EffectiveSetRow[]> => {
        const sets = alive(await t.workoutSets.toArray())
          .map(loggedSetToDomain)
          .filter(isEffective)
          .filter((s) => s.performedAt >= fromIso && s.performedAt < toIso)
          .sort((a, b) => a.performedAt.localeCompare(b.performedAt));

        const groupNames = new Map(
          (
            await t.workoutExercises
              .where('id')
              .anyOf([...new Set(sets.map((s) => s.workoutExerciseId as string))])
              .toArray()
          ).map((e) => [e.id, e.groupName]),
        );

        return sets.map((s) => ({
          exerciseId: s.exerciseId,
          groupName: groupNames.get(s.workoutExerciseId) ?? '',
          performedAt: s.performedAt,
        }));
      },
    },

    settings: {
      get: readSettings,

      put: (settings: Settings) =>
        txr.run(async () => {
          const previous = await t.settings.get(userId);
          const now = clock.now();
          const record: SettingsRecord = settingsToRecord(settings, {
            userId,
            createdAt: previous?.createdAt ?? now,
            updatedAt: now,
          });
          await t.settings.put(record);
          await enqueue(txr.scope(), {
            entity: 'settings',
            entityId: userId,
            op: 'upsert',
            payload: toPayload({ ...record, id: userId }),
            createdAt: now,
          });
        }),

      watch: (): Watchable<Settings> => fromLiveQuery(readSettings),
    },

    bodyWeights: {
      list: async () =>
        alive(await t.bodyWeights.orderBy('measuredOn').toArray()).map(bodyWeightToDomain),

      nearest: async (dateIso) => {
        const target = new Date(dateIso).getTime();
        return alive(await t.bodyWeights.toArray())
          .map(bodyWeightToDomain)
          .reduce<BodyWeight | null>((best, entry) => {
            if (best === null) return entry;
            const distance = Math.abs(new Date(entry.measuredOn).getTime() - target);
            const bestDistance = Math.abs(new Date(best.measuredOn).getTime() - target);
            return distance < bestDistance ? entry : best;
          }, null);
      },

      put: async (entry: BodyWeight) => {
        const meta = await metaOf(t.bodyWeights, entry.id);
        await put(t.bodyWeights, 'bodyWeights', bodyWeightToRecord(entry, meta));
      },
    },

    seed: {
      seedIds: async (entity) => {
        const rows =
          entity === 'exerciseGroups'
            ? await t.exerciseGroups.toArray()
            : await t.exercises.toArray();
        // Se miran también las borradas: reinsertar un seedKey que el usuario borró
        // sería devolverle un ejercicio que ya descartó.
        return new Map(
          rows.filter((row) => row.seedKey !== null).map((row) => [row.seedKey as string, row.id]),
        );
      },

      putGroup: async (group, seedKey) => {
        const meta = await metaOf(t.exerciseGroups, group.id);
        await put(
          t.exerciseGroups,
          'exerciseGroups',
          groupToRecord(group, { ...meta, seedKey, archivedAt: null }),
        );
      },

      putExercise: async (exercise, seedKey) => {
        const meta = await metaOf(t.exercises, exercise.id);
        await put(
          t.exercises,
          'exercises',
          exerciseToRecord(exercise, { ...meta, seedKey, archivedAt: null }),
        );
      },
    },
  };

  return {
    ...repos,

    transact: <T>(fn: (r: Repos) => Promise<T>): Promise<T> => txr.run(() => fn(repos)),

    wipe: async () => {
      await txr.run(async () => {
        for (const table of db.tables) {
          if (table.name !== 'identity') await table.clear();
        }
      });
    },
  };
}
