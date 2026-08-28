import type {
  BodyWeight,
  EffectiveSetRow,
  ExerciseId,
  LoggedSet,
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
import type { LocalStore, Repos } from '@/ports';
import { makeEmitter } from './emitter';
import { cloneSnapshot, makeSnapshot, type SeedData, type Snapshot } from './snapshot';

const byPosition = <T extends { position: number }>(a: T, b: T): number => a.position - b.position;

const bySortOrder = <T extends { sortOrder: number; name: string }>(a: T, b: T): number =>
  a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'es');

const byName = <T extends { name: string }>(a: T, b: T): number =>
  a.name.localeCompare(b.name, 'es');

/**
 * Almacén en memoria. No es un juguete: es lo que hace que la arquitectura pague,
 * porque la suite de casos de uso corre contra él en milisegundos y después, sin
 * cambios, contra Dexie. Ver documento 02 §9.
 */
export function makeMemoryStore(seed: SeedData = {}): LocalStore {
  let committed = makeSnapshot(seed);
  /** No nulo solo mientras hay una transacción abierta. */
  let working: Snapshot | null = null;
  const emitter = makeEmitter();

  /** Vista de lectura: dentro de una transacción se ven los cambios sin confirmar. */
  const read = (): Snapshot => working ?? committed;

  /**
   * Escritura. Fuera de una transacción abre una implícita, para que un `put` suelto
   * también sea atómico y notifique una sola vez.
   */
  const mutate = (fn: (s: Snapshot) => void): Promise<void> => {
    if (working) {
      fn(working);
      return Promise.resolve();
    }
    const next = cloneSnapshot(committed);
    fn(next);
    committed = next;
    emitter.emit();
    return Promise.resolve();
  };

  const workoutIdOfSet = (s: Snapshot, set: LoggedSet): WorkoutId | null =>
    s.workoutExercises.get(set.workoutExerciseId)?.workoutId ?? null;

  const setsOfWorkout = (s: Snapshot, workoutId: WorkoutId): LoggedSet[] => {
    const own = new Set(
      [...s.workoutExercises.values()]
        .filter((e) => e.workoutId === workoutId)
        .map((e) => e.id as string),
    );
    return [...s.workoutSets.values()].filter((set) => own.has(set.workoutExerciseId));
  };

  const toSummary = (s: Snapshot, header: Workout): WorkoutSummary => {
    const exercises = [...s.workoutExercises.values()].filter((e) => e.workoutId === header.id);
    const unilateralBy = new Map(exercises.map((e) => [e.exerciseId, e.isUnilateral]));
    const sets = setsOfWorkout(s, header.id);
    const effective = sets.filter(isEffective);
    return {
      id: header.id,
      routineName: header.routineName,
      status: header.status,
      startedAt: header.startedAt,
      endedAt: header.endedAt,
      exerciseCount: new Set(effective.map((set) => set.workoutExerciseId)).size,
      effectiveSetCount: effective.length,
      tonnageKg: sets.reduce(
        (sum, set) => sum + setTonnage(set, unilateralBy.get(set.exerciseId) ?? false),
        0,
      ),
    };
  };

  const fullWorkout = (s: Snapshot, id: WorkoutId): WorkoutWithChildren | null => {
    const header = s.workouts.get(id);
    if (!header) return null;
    return {
      header,
      exercises: [...s.workoutExercises.values()]
        .filter((e) => e.workoutId === id)
        .sort(byPosition),
      sets: setsOfWorkout(s, id).sort(byPosition),
    };
  };

  const activeWorkout = (s: Snapshot): WorkoutWithChildren | null => {
    const header = [...s.workouts.values()].find((w) => w.status === 'in_progress');
    return header ? fullWorkout(s, header.id) : null;
  };

  const recentSummaries = (s: Snapshot, limit: number): WorkoutSummary[] =>
    [...s.workouts.values()]
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
      .slice(0, limit)
      .map((header) => toSummary(s, header));

  const historyOf = (s: Snapshot, exerciseId: ExerciseId): LoggedSet[] =>
    [...s.workoutSets.values()]
      .filter((set) => set.exerciseId === exerciseId)
      .sort((a, b) => a.performedAt.localeCompare(b.performedAt));

  const repos: Repos = {
    groups: {
      list: ({ includeArchived = false } = {}) =>
        Promise.resolve(
          [...read().groups.values()]
            .filter((g) => includeArchived || !g.isArchived)
            .sort(bySortOrder),
        ),
      get: (id) => Promise.resolve(read().groups.get(id) ?? null),
      put: (group) => mutate((s) => void s.groups.set(group.id, group)),
      archive: (id) =>
        mutate((s) => {
          const group = s.groups.get(id);
          if (group) s.groups.set(id, { ...group, isArchived: true });
        }),
      remove: (id) => mutate((s) => void s.groups.delete(id)),
      hasExercises: (id) =>
        Promise.resolve([...read().exercises.values()].some((e) => e.groupId === id)),
      watchAll: () =>
        emitter.watchable(() =>
          [...committed.groups.values()].filter((g) => !g.isArchived).sort(bySortOrder),
        ),
    },

    exercises: {
      list: ({ includeArchived = false } = {}) =>
        Promise.resolve(
          [...read().exercises.values()]
            .filter((e) => includeArchived || !e.isArchived)
            .sort(byName),
        ),
      get: (id) => Promise.resolve(read().exercises.get(id) ?? null),
      put: (exercise) => mutate((s) => void s.exercises.set(exercise.id, exercise)),
      archive: (id) =>
        mutate((s) => {
          const exercise = s.exercises.get(id);
          if (exercise) s.exercises.set(id, { ...exercise, isArchived: true });
        }),
      remove: (id) => mutate((s) => void s.exercises.delete(id)),
      hasHistory: (id) =>
        Promise.resolve([...read().workoutSets.values()].some((set) => set.exerciseId === id)),
      watchAll: () =>
        emitter.watchable(() =>
          [...committed.exercises.values()].filter((e) => !e.isArchived).sort(byName),
        ),
    },

    routines: {
      list: ({ includeArchived = false } = {}) =>
        Promise.resolve(
          [...read().routines.values()]
            .filter((r) => includeArchived || !r.isArchived)
            .sort(bySortOrder),
        ),
      getFull: (id) => {
        const s = read();
        const header = s.routines.get(id);
        if (!header) return Promise.resolve(null);
        const exercises = [...s.routineExercises.values()]
          .filter((e) => e.routineId === id)
          .sort(byPosition);
        const parents = new Set(exercises.map((e) => e.id as string));
        return Promise.resolve({
          header,
          exercises,
          sets: [...s.routineSets.values()]
            .filter((set) => parents.has(set.routineExerciseId))
            .sort(byPosition),
        });
      },
      putFull: (routine: RoutineWithChildren) =>
        mutate((s) => {
          // Reemplazo completo: lo que no venga en el argumento deja de existir.
          for (const child of [...s.routineExercises.values()]) {
            if (child.routineId !== routine.header.id) continue;
            for (const set of [...s.routineSets.values()]) {
              if (set.routineExerciseId === child.id) s.routineSets.delete(set.id);
            }
            s.routineExercises.delete(child.id);
          }
          s.routines.set(routine.header.id, routine.header);
          for (const child of routine.exercises) s.routineExercises.set(child.id, child);
          for (const set of routine.sets) s.routineSets.set(set.id, set);
        }),
      archive: (id) =>
        mutate((s) => {
          const routine = s.routines.get(id);
          if (routine) s.routines.set(id, { ...routine, isArchived: true });
        }),
      watchAll: () =>
        emitter.watchable(() =>
          [...committed.routines.values()].filter((r) => !r.isArchived).sort(bySortOrder),
        ),
    },

    workouts: {
      getActive: () => Promise.resolve(activeWorkout(read())),
      getFull: (id) => Promise.resolve(fullWorkout(read(), id)),
      listRecent: (limit) => Promise.resolve(recentSummaries(read(), limit)),
      putHeader: (workout: Workout) => mutate((s) => void s.workouts.set(workout.id, workout)),
      putExercises: (items: WorkoutExercise[]) =>
        mutate((s) => {
          for (const item of items) s.workoutExercises.set(item.id, item);
        }),
      putSets: (sets: LoggedSet[]) =>
        mutate((s) => {
          for (const set of sets) s.workoutSets.set(set.id, set);
        }),
      deleteExercise: (id: WorkoutExerciseId) =>
        mutate((s) => {
          for (const set of [...s.workoutSets.values()]) {
            if (set.workoutExerciseId === id) s.workoutSets.delete(set.id);
          }
          s.workoutExercises.delete(id);
        }),
      deleteSet: (id: SetId) => mutate((s) => void s.workoutSets.delete(id)),
      watchActive: () => emitter.watchable(() => activeWorkout(committed)),
      watchRecent: (limit) => emitter.watchable(() => recentSummaries(committed, limit)),
    },

    history: {
      lastSessionOf: (exerciseId, excludeWorkoutId) => {
        const s = read();
        const candidates = historyOf(s, exerciseId)
          .filter(isEffective)
          .filter((set) => {
            const workoutId = workoutIdOfSet(s, set);
            if (workoutId === null || workoutId === excludeWorkoutId) return false;
            // La sesión en curso no es referencia de nada: todavía se está haciendo.
            return s.workouts.get(workoutId)?.status !== 'in_progress';
          });

        const last = candidates.at(-1);
        if (!last) return Promise.resolve([]);
        const workoutId = workoutIdOfSet(s, last);
        return Promise.resolve(
          candidates.filter((set) => workoutIdOfSet(s, set) === workoutId).sort(byPosition),
        );
      },

      bestSetOf: (exerciseId) =>
        Promise.resolve(
          historyOf(read(), exerciseId)
            .filter(countsForPr)
            .reduce<LoggedSet | null>(
              (best, set) =>
                best === null ||
                e1rm(set.weightKg ?? 0, set.reps ?? 0) > e1rm(best.weightKg ?? 0, best.reps ?? 0)
                  ? set
                  : best,
              null,
            ),
        ),

      setsSince: (exerciseId, fromIso) =>
        Promise.resolve(
          historyOf(read(), exerciseId)
            .filter(isEffective)
            .filter((set) => set.performedAt >= fromIso),
        ),

      effectiveSetsBetween: (fromIso, toIso): Promise<EffectiveSetRow[]> => {
        const s = read();
        return Promise.resolve(
          [...s.workoutSets.values()]
            .filter(isEffective)
            .filter((set) => set.performedAt >= fromIso && set.performedAt < toIso)
            .sort((a, b) => a.performedAt.localeCompare(b.performedAt))
            .map((set) => ({
              exerciseId: set.exerciseId,
              groupName: s.workoutExercises.get(set.workoutExerciseId)?.groupName ?? '',
              performedAt: set.performedAt,
            })),
        );
      },
    },

    settings: {
      get: (): Promise<Settings> => Promise.resolve(read().settings),
      put: (settings) => mutate((s) => void (s.settings = settings)),
      watch: () => emitter.watchable(() => committed.settings),
    },

    bodyWeights: {
      list: (): Promise<BodyWeight[]> =>
        Promise.resolve(
          [...read().bodyWeights.values()].sort((a, b) => a.measuredOn.localeCompare(b.measuredOn)),
        ),
      nearest: (dateIso) => {
        const target = new Date(dateIso).getTime();
        return Promise.resolve(
          [...read().bodyWeights.values()].reduce<BodyWeight | null>((best, entry) => {
            if (best === null) return entry;
            const distance = Math.abs(new Date(entry.measuredOn).getTime() - target);
            const bestDistance = Math.abs(new Date(best.measuredOn).getTime() - target);
            return distance < bestDistance ? entry : best;
          }, null),
        );
      },
      put: (entry) => mutate((s) => void s.bodyWeights.set(entry.id, entry)),
    },

    seed: {
      seedIds: (entity) => Promise.resolve(new Map(read().seedKeys[entity])),
      putGroup: (group, seedKey) =>
        mutate((s) => {
          s.groups.set(group.id, group);
          s.seedKeys.exerciseGroups.set(seedKey, group.id);
        }),
      putExercise: (exercise, seedKey) =>
        mutate((s) => {
          s.exercises.set(exercise.id, exercise);
          s.seedKeys.exercises.set(seedKey, exercise.id);
        }),
    },
  };

  return {
    ...repos,

    async transact<T>(fn: (r: Repos) => Promise<T>): Promise<T> {
      // Transacción anidada: se reutiliza la abierta, como hace el adaptador Dexie.
      if (working) return fn(repos);

      const pending = cloneSnapshot(committed);
      working = pending;
      try {
        const result = await fn(repos);
        committed = pending;
        return result;
      } finally {
        working = null;
        // Si la función lanzó, `committed` sigue siendo el estado previo: la
        // transacción no dejó rastro y no hay nada que notificar.
        if (committed === pending) emitter.emit();
      }
    },

    wipe(): Promise<void> {
      committed = makeSnapshot();
      working = null;
      emitter.emit();
      return Promise.resolve();
    },
  };
}
