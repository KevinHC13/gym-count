import { describe, it, expect, afterEach } from 'vitest';
import type {
  ExerciseId,
  GroupId,
  RoutineId,
  SetId,
  WorkoutExerciseId,
  WorkoutId,
} from '@/domain/models';
import { makeFixedClock, makeSeqIds } from '@/adapters/memory';
import type { LocalStore } from '@/ports';
import { storeCases, type SeedData } from '@/testing/stores';
import { aGroup, aLoggedSet, anExercise } from '@/testing/factories';
import { makeAddExtraSet, makeRemoveSet } from './addExtraSet';
import { makeLogSet, makeUncompleteSet } from './logSet';

const NOW = '2026-08-24T18:30:00.000Z';

const workoutExercise = (over: Partial<{ id: string; exerciseId: string }> = {}) => ({
  id: (over.id ?? 'we-1') as WorkoutExerciseId,
  workoutId: 'w-1' as WorkoutId,
  exerciseId: (over.exerciseId ?? 'ex-bench') as ExerciseId,
  exerciseName: 'Press de banca',
  groupName: 'Pecho',
  loadType: 'external' as const,
  isUnilateral: false,
  position: 1,
  supersetGroup: null,
  restSeconds: 180,
  notes: null,
});

/** Sesión en curso con un ejercicio y dos series planeadas, ninguna completada. */
const inProgress = (): SeedData => ({
  groups: [aGroup({ id: 'g-chest' as GroupId, name: 'Pecho' })],
  exercises: [
    anExercise({
      id: 'ex-bench' as ExerciseId,
      groupId: 'g-chest' as GroupId,
      name: 'Press de banca',
    }),
  ],
  workouts: [
    {
      id: 'w-1' as WorkoutId,
      routineId: 'rt-1' as RoutineId,
      routineName: 'Torso A',
      status: 'in_progress',
      startedAt: '2026-08-24T18:00:00.000Z',
      endedAt: null,
      notes: null,
    },
  ],
  workoutExercises: [workoutExercise()],
  workoutSets: [
    aLoggedSet({
      id: 's-1' as SetId,
      workoutExerciseId: 'we-1' as WorkoutExerciseId,
      exerciseId: 'ex-bench' as ExerciseId,
      position: 1,
      performedAt: '2026-08-24T18:00:00.000Z',
      weightKg: null,
      reps: null,
      isCompleted: false,
      target: { repsMin: 6, repsMax: 8, weightKg: 80 },
    }),
    aLoggedSet({
      id: 's-2' as SetId,
      workoutExerciseId: 'we-1' as WorkoutExerciseId,
      exerciseId: 'ex-bench' as ExerciseId,
      position: 2,
      performedAt: '2026-08-24T18:00:00.000Z',
      weightKg: null,
      reps: null,
      isCompleted: false,
      target: { repsMin: 6, repsMax: 8, weightKg: 80 },
    }),
  ],
});

/** Sesión pasada del mismo ejercicio, para que haya récord contra el cual comparar. */
const withHistory = (weightKg: number, reps: number): SeedData => {
  const seed = inProgress();
  return {
    ...seed,
    workouts: [
      ...seed.workouts!,
      {
        id: 'w-0' as WorkoutId,
        routineId: null,
        routineName: null,
        status: 'completed',
        startedAt: '2026-08-17T18:00:00.000Z',
        endedAt: '2026-08-17T19:00:00.000Z',
        notes: null,
      },
    ],
    workoutExercises: [
      ...seed.workoutExercises!,
      { ...workoutExercise({ id: 'we-0' }), workoutId: 'w-0' as WorkoutId },
    ],
    workoutSets: [
      ...seed.workoutSets!,
      aLoggedSet({
        id: 's-0' as SetId,
        workoutExerciseId: 'we-0' as WorkoutExerciseId,
        exerciseId: 'ex-bench' as ExerciseId,
        performedAt: '2026-08-17T18:20:00.000Z',
        weightKg,
        reps,
        isCompleted: true,
      }),
    ],
  };
};

describe.each(storeCases)('captura de series sobre $name', (storeCase) => {
  let store: LocalStore;

  const setup = async (seed?: SeedData) => {
    store = await storeCase.make(seed);
    return store;
  };

  afterEach(async () => {
    await storeCase.dispose?.(store);
  });

  describe('logSet', () => {
    it('marca completada y sella la hora con el reloj inyectado', async () => {
      const store = await setup(inProgress());

      const result = await makeLogSet(
        store,
        makeFixedClock(NOW),
      )({
        setId: 's-1' as SetId,
        weightKg: 82.5,
        reps: 7,
        rir: 2,
      });

      expect(result?.set).toMatchObject({
        weightKg: 82.5,
        reps: 7,
        rir: 2,
        isCompleted: true,
        performedAt: NOW,
      });
      const active = (await store.workouts.getActive())!;
      expect(active.sets.find((s) => s.id === 's-1')).toMatchObject({
        isCompleted: true,
        performedAt: NOW,
      });
    });

    it('conserva el objetivo copiado del día', async () => {
      const store = await setup(inProgress());

      const result = await makeLogSet(
        store,
        makeFixedClock(NOW),
      )({
        setId: 's-1' as SetId,
        weightKg: 80,
        reps: 6,
      });

      expect(result?.set.target).toEqual({ repsMin: 6, repsMax: 8, weightKg: 80 });
    });

    it('avisa del récord de e1RM cuando se supera', async () => {
      const store = await setup(withHistory(100, 5)); // e1RM previo 116.7

      const result = await makeLogSet(
        store,
        makeFixedClock(NOW),
      )({
        setId: 's-1' as SetId,
        weightKg: 105,
        reps: 5,
      });

      expect(result?.pr).toBe('e1rm');
    });

    it('no avisa si no supera el récord', async () => {
      const store = await setup(withHistory(100, 5));

      const result = await makeLogSet(
        store,
        makeFixedClock(NOW),
      )({
        setId: 's-1' as SetId,
        weightKg: 90,
        reps: 5,
      });

      expect(result?.pr).toBeNull();
    });

    it('compara contra el pasado, no contra la serie que se acaba de escribir', async () => {
      const store = await setup(inProgress()); // sin historial: el primer registro es récord
      const logSet = makeLogSet(store, makeFixedClock(NOW));

      expect((await logSet({ setId: 's-1' as SetId, weightKg: 100, reps: 5 }))?.pr).toBe('e1rm');
      // La segunda serie, más floja, ya no rompe nada: la primera quedó como récord.
      expect((await logSet({ setId: 's-2' as SetId, weightKg: 90, reps: 5 }))?.pr).toBeNull();
    });

    it('en peso corporal sin carga el récord son las repeticiones', async () => {
      const seed = withHistory(0, 12);
      seed.exercises = [
        anExercise({
          id: 'ex-bench' as ExerciseId,
          groupId: 'g-chest' as GroupId,
          name: 'Dominadas',
          loadType: 'bodyweight',
        }),
      ];
      seed.workoutSets = seed.workoutSets!.map((s) => ({ ...s, weightKg: s.weightKg && 0 }));
      const store = await setup(seed);

      const result = await makeLogSet(
        store,
        makeFixedClock(NOW),
      )({
        setId: 's-1' as SetId,
        weightKg: null,
        reps: 14,
      });

      expect(result?.pr).toBe('reps');
    });

    it('devuelve null si la serie no está en la sesión en curso', async () => {
      const store = await setup(inProgress());

      const result = await makeLogSet(
        store,
        makeFixedClock(NOW),
      )({
        setId: 's-fantasma' as SetId,
        weightKg: 80,
        reps: 6,
      });

      expect(result).toBeNull();
    });
  });

  describe('uncompleteSet', () => {
    it('desmarca sin borrar lo capturado', async () => {
      const store = await setup(inProgress());
      await makeLogSet(
        store,
        makeFixedClock(NOW),
      )({
        setId: 's-1' as SetId,
        weightKg: 82.5,
        reps: 7,
      });

      await makeUncompleteSet(store)('s-1' as SetId);

      const active = (await store.workouts.getActive())!;
      expect(active.sets.find((s) => s.id === 's-1')).toMatchObject({
        isCompleted: false,
        weightKg: 82.5,
        reps: 7,
      });
    });
  });

  describe('addExtraSet', () => {
    it('agrega al final copiando tipo y objetivo de la última', async () => {
      const store = await setup(inProgress());

      const id = await makeAddExtraSet(
        store,
        makeSeqIds('extra'),
        makeFixedClock(NOW),
      )('we-1' as WorkoutExerciseId);

      const active = (await store.workouts.getActive())!;
      const extra = active.sets.find((s) => s.id === id)!;
      expect(extra).toMatchObject({
        position: 3,
        setType: 'normal',
        isCompleted: false,
        weightKg: null,
        reps: null,
      });
      expect(extra.target).toEqual({ repsMin: 6, repsMax: 8, weightKg: 80 });
      expect(active.sets).toHaveLength(3);
    });

    it('funciona en un ejercicio sin series todavía', async () => {
      const seed = inProgress();
      seed.workoutSets = [];
      const store = await setup(seed);

      const id = await makeAddExtraSet(
        store,
        makeSeqIds('extra'),
        makeFixedClock(NOW),
      )('we-1' as WorkoutExerciseId);

      const active = (await store.workouts.getActive())!;
      expect(active.sets.find((s) => s.id === id)).toMatchObject({
        position: 1,
        target: { repsMin: null, repsMax: null, weightKg: null },
      });
    });

    it('devuelve null si el ejercicio no está en la sesión', async () => {
      const store = await setup(inProgress());
      const id = await makeAddExtraSet(
        store,
        makeSeqIds('extra'),
        makeFixedClock(NOW),
      )('we-fantasma' as WorkoutExerciseId);
      expect(id).toBeNull();
    });
  });

  describe('removeSet', () => {
    it('borra y renumera las que quedan', async () => {
      const store = await setup(inProgress());

      await makeRemoveSet(store)('s-1' as SetId);

      const active = (await store.workouts.getActive())!;
      expect(active.sets.map((s) => [s.id, s.position])).toEqual([['s-2', 1]]);
    });

    it('no toca las series de otro ejercicio', async () => {
      const seed = inProgress();
      seed.workoutExercises = [...seed.workoutExercises!, workoutExercise({ id: 'we-2' })];
      seed.workoutSets = [
        ...seed.workoutSets!,
        aLoggedSet({
          id: 's-3' as SetId,
          workoutExerciseId: 'we-2' as WorkoutExerciseId,
          exerciseId: 'ex-bench' as ExerciseId,
          position: 1,
        }),
      ];
      const store = await setup(seed);

      await makeRemoveSet(store)('s-1' as SetId);

      const active = (await store.workouts.getActive())!;
      expect(active.sets.find((s) => s.id === 's-3')?.position).toBe(1);
      expect(active.sets).toHaveLength(2);
    });
  });
});
