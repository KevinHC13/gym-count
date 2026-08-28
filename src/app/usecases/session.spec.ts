import { describe, it, expect, afterEach, vi } from 'vitest';
import type {
  ExerciseId,
  GroupId,
  RoutineExerciseId,
  RoutineId,
  RoutineSetId,
  SetId,
  WorkoutExerciseId,
  WorkoutId,
} from '@/domain/models';
import { makeFixedClock, makeSeqIds } from '@/adapters/memory';
import type { LocalStore } from '@/ports';
import { storeCases, type SeedData } from '@/testing/stores';
import {
  aGroup,
  aLoggedSet,
  aPlannedSet,
  aRoutine,
  aRoutineExercise,
  aTarget,
  anExercise,
} from '@/testing/factories';
import { makeAbandonWorkout, makeFinishWorkout } from './finishWorkout';
import { makeResumeWorkout } from './resumeWorkout';
import { makeStartWorkout } from './startWorkout';

const NOW = '2026-08-24T18:00:00.000Z';

/** Rutina de 2 ejercicios con 2 series cada uno. */
const catalogAndRoutine = (): SeedData => ({
  groups: [
    aGroup({ id: 'g-chest' as GroupId, name: 'Pecho' }),
    aGroup({ id: 'g-back' as GroupId, name: 'Espalda' }),
  ],
  exercises: [
    anExercise({
      id: 'ex-bench' as ExerciseId,
      groupId: 'g-chest' as GroupId,
      name: 'Press de banca',
      defaultRestSeconds: 180,
    }),
    anExercise({
      id: 'ex-row' as ExerciseId,
      groupId: 'g-back' as GroupId,
      name: 'Remo con mancuerna',
      isUnilateral: true,
    }),
  ],
  routines: [aRoutine({ name: 'Torso A' })],
  routineExercises: [
    aRoutineExercise({
      id: 'rtex-1' as RoutineExerciseId,
      exerciseId: 'ex-bench' as ExerciseId,
      position: 1,
    }),
    aRoutineExercise({
      id: 'rtex-2' as RoutineExerciseId,
      exerciseId: 'ex-row' as ExerciseId,
      position: 2,
    }),
  ],
  routineSets: [
    aPlannedSet({
      id: 'rts-1' as RoutineSetId,
      routineExerciseId: 'rtex-1' as RoutineExerciseId,
      position: 1,
      target: aTarget({ repsMin: 6, repsMax: 8, weightKg: 80 }),
    }),
    aPlannedSet({
      id: 'rts-2' as RoutineSetId,
      routineExerciseId: 'rtex-1' as RoutineExerciseId,
      position: 2,
      target: aTarget({ repsMin: 6, repsMax: 8, weightKg: 80 }),
    }),
    aPlannedSet({
      id: 'rts-3' as RoutineSetId,
      routineExerciseId: 'rtex-2' as RoutineExerciseId,
      position: 1,
    }),
    aPlannedSet({
      id: 'rts-4' as RoutineSetId,
      routineExerciseId: 'rtex-2' as RoutineExerciseId,
      position: 2,
    }),
  ],
});

/** Sesión ya en curso, con una serie completada. */
const activeWorkout = (): SeedData => ({
  workouts: [
    {
      id: 'w-1' as WorkoutId,
      routineId: 'rt-1' as RoutineId,
      routineName: 'Torso A',
      status: 'in_progress',
      startedAt: '2026-08-24T17:00:00.000Z',
      endedAt: null,
      notes: null,
    },
  ],
  workoutExercises: [
    {
      id: 'we-1' as WorkoutExerciseId,
      workoutId: 'w-1' as WorkoutId,
      exerciseId: 'ex-bench' as ExerciseId,
      exerciseName: 'Press de banca',
      groupName: 'Pecho',
      loadType: 'external',
      isUnilateral: false,
      position: 1,
      supersetGroup: null,
      restSeconds: 180,
      notes: null,
    },
  ],
  workoutSets: [
    aLoggedSet({
      id: 's-1' as SetId,
      workoutExerciseId: 'we-1' as WorkoutExerciseId,
      exerciseId: 'ex-bench' as ExerciseId,
      position: 1,
      performedAt: '2026-08-24T17:10:00.000Z',
      isCompleted: true,
    }),
    aLoggedSet({
      id: 's-2' as SetId,
      workoutExerciseId: 'we-1' as WorkoutExerciseId,
      exerciseId: 'ex-bench' as ExerciseId,
      position: 2,
      performedAt: '2026-08-24T17:00:00.000Z',
      weightKg: null,
      reps: null,
      isCompleted: false,
    }),
  ],
});

describe.each(storeCases)('ciclo de vida de la sesión sobre $name', (storeCase) => {
  let store: LocalStore;

  const setup = async (seed?: SeedData) => {
    store = await storeCase.make(seed);
    return store;
  };

  afterEach(async () => {
    await storeCase.dispose?.(store);
  });

  describe('startWorkout', () => {
    it('congela la rutina en una sesión completa', async () => {
      const store = await setup(catalogAndRoutine());
      const startWorkout = makeStartWorkout(store, makeSeqIds('w'), makeFixedClock(NOW));

      const workoutId = await startWorkout('rt-1' as RoutineId);
      const workout = (await store.workouts.getFull(workoutId))!;

      expect(workout.header).toMatchObject({
        routineId: 'rt-1',
        routineName: 'Torso A',
        status: 'in_progress',
        startedAt: NOW,
        endedAt: null,
      });
      expect(workout.exercises.map((e) => e.exerciseName)).toEqual([
        'Press de banca',
        'Remo con mancuerna',
      ]);
      expect(workout.exercises[0]).toMatchObject({ groupName: 'Pecho', restSeconds: 180 });
      expect(workout.sets).toHaveLength(4);
      expect(workout.sets.every((s) => !s.isCompleted)).toBe(true);
      expect(workout.sets[0]!.target).toEqual({ repsMin: 6, repsMax: 8, weightKg: 80 });
    });

    it('sin rutina crea una sesión libre', async () => {
      const store = await setup();
      const startWorkout = makeStartWorkout(store, makeSeqIds('w'), makeFixedClock(NOW));

      const workoutId = await startWorkout(null);
      const workout = (await store.workouts.getFull(workoutId))!;

      expect(workout.header).toMatchObject({
        routineId: null,
        routineName: null,
        status: 'in_progress',
        startedAt: NOW,
      });
      expect(workout.exercises).toEqual([]);
      expect(workout.sets).toEqual([]);
    });

    it('lanza SESION_ACTIVA_EXISTENTE si ya hay una en curso', async () => {
      const store = await setup(activeWorkout());
      const startWorkout = makeStartWorkout(store, makeSeqIds('w'), makeFixedClock(NOW));

      await expect(startWorkout(null)).rejects.toMatchObject({
        code: 'SESION_ACTIVA_EXISTENTE',
        meta: { id: 'w-1' },
      });
      expect(await store.workouts.listRecent(10)).toHaveLength(1);
    });

    it('lanza RUTINA_NO_ENCONTRADA sin dejar nada escrito', async () => {
      const store = await setup();
      const startWorkout = makeStartWorkout(store, makeSeqIds('w'), makeFixedClock(NOW));

      await expect(startWorkout('rt-fantasma' as RoutineId)).rejects.toMatchObject({
        code: 'RUTINA_NO_ENCONTRADA',
      });
      // La transacción se revirtió entera: ni siquiera quedó el header.
      expect(await store.workouts.getActive()).toBeNull();
      expect(await store.workouts.listRecent(10)).toEqual([]);
    });

    it('congela también un ejercicio archivado', async () => {
      const seed = catalogAndRoutine();
      seed.exercises = seed.exercises!.map((e) =>
        e.id === 'ex-row' ? { ...e, isArchived: true } : e,
      );
      const store = await setup(seed);
      const startWorkout = makeStartWorkout(store, makeSeqIds('w'), makeFixedClock(NOW));

      const workoutId = await startWorkout('rt-1' as RoutineId);
      const workout = (await store.workouts.getFull(workoutId))!;

      expect(workout.exercises).toHaveLength(2);
      expect(workout.exercises[1]).toMatchObject({
        exerciseName: 'Remo con mancuerna',
        groupName: 'Espalda',
        isUnilateral: true,
      });
    });

    it('notifica a watchActive con la sesión ya completa', async () => {
      const store = await setup(catalogAndRoutine());
      const seen: (number | null)[] = [];
      store.workouts.watchActive().subscribe((w) => seen.push(w?.sets.length ?? null));

      await makeStartWorkout(store, makeSeqIds('w'), makeFixedClock(NOW))('rt-1' as RoutineId);

      // `Watchable` no promete avisar de forma síncrona: liveQuery lo hace en el
      // siguiente tick. Lo que sí promete es que nunca se ve la sesión a medio escribir,
      // así que la secuencia va de "sin sesión" a "sesión con sus 4 series", sin pasos
      // intermedios.
      await vi.waitFor(() => expect(seen.at(-1)).toBe(4));
      expect(seen).toEqual([null, 4]);
    });
  });

  describe('resumeWorkout', () => {
    it('devuelve la sesión en curso con sus hijos', async () => {
      const store = await setup(activeWorkout());

      const resumed = await makeResumeWorkout(store)();

      expect(resumed?.header.id).toBe('w-1');
      expect(resumed?.exercises).toHaveLength(1);
      expect(resumed?.sets.map((s) => s.id)).toEqual(['s-1', 's-2']);
    });

    it('devuelve null si no hay ninguna', async () => {
      const store = await setup();
      expect(await makeResumeWorkout(store)()).toBeNull();
    });
  });

  describe('finishWorkout', () => {
    it('cierra la sesión con la hora del reloj inyectado', async () => {
      const store = await setup(activeWorkout());

      const id = await makeFinishWorkout(store, makeFixedClock(NOW))();

      expect(id).toBe('w-1');
      expect(await store.workouts.getActive()).toBeNull();
      expect((await store.workouts.getFull('w-1' as WorkoutId))!.header).toMatchObject({
        status: 'completed',
        endedAt: NOW,
      });
    });

    it('conserva las series que quedaron sin completar', async () => {
      const store = await setup(activeWorkout());

      await makeFinishWorkout(store, makeFixedClock(NOW))();

      const workout = (await store.workouts.getFull('w-1' as WorkoutId))!;
      expect(workout.sets).toHaveLength(2);
      expect(workout.sets.find((s) => s.id === 's-2')?.isCompleted).toBe(false);
    });

    it('sin sesión activa no hace nada', async () => {
      const store = await setup();
      expect(await makeFinishWorkout(store, makeFixedClock(NOW))()).toBeNull();
    });
  });

  describe('abandonWorkout', () => {
    it('cierra en la hora de la última serie completada', async () => {
      const store = await setup(activeWorkout());

      const id = await makeAbandonWorkout(store)();

      expect(id).toBe('w-1');
      expect((await store.workouts.getFull('w-1' as WorkoutId))!.header).toMatchObject({
        status: 'abandoned',
        endedAt: '2026-08-24T17:10:00.000Z',
      });
    });

    it('sin series completadas cierra en el inicio', async () => {
      const seed = activeWorkout();
      seed.workoutSets = seed.workoutSets!.map((s) => ({ ...s, isCompleted: false }));
      const store = await setup(seed);

      await makeAbandonWorkout(store)();

      expect((await store.workouts.getFull('w-1' as WorkoutId))!.header).toMatchObject({
        status: 'abandoned',
        endedAt: '2026-08-24T17:00:00.000Z',
      });
    });

    it('la sesión abandonada conserva sus series y sigue en el historial', async () => {
      const store = await setup(activeWorkout());

      await makeAbandonWorkout(store)();

      const [summary] = await store.workouts.listRecent(10);
      expect(summary).toMatchObject({ id: 'w-1', status: 'abandoned', effectiveSetCount: 1 });
    });
  });
});
