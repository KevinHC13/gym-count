import { describe, it, expect, afterEach } from 'vitest';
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
  anExercise,
} from '@/testing/factories';
import {
  makeAddExerciseToWorkout,
  makeReorderWorkoutExercises,
  makeReplaceExerciseInWorkout,
  makeSetWorkoutExerciseRest,
  makeSkipExerciseInWorkout,
} from './modifyWorkout';

const NOW = '2026-08-24T18:30:00.000Z';

const we = (id: string, exerciseId: string, position: number, name: string) => ({
  id: id as WorkoutExerciseId,
  workoutId: 'w-1' as WorkoutId,
  exerciseId: exerciseId as ExerciseId,
  exerciseName: name,
  groupName: 'Pecho',
  loadType: 'external' as const,
  isUnilateral: false,
  position,
  supersetGroup: null,
  restSeconds: 180,
  notes: null,
});

const set = (id: string, parent: string, position: number, isCompleted: boolean) =>
  aLoggedSet({
    id: id as SetId,
    workoutExerciseId: parent as WorkoutExerciseId,
    exerciseId: 'ex-bench' as ExerciseId,
    position,
    performedAt: '2026-08-24T18:00:00.000Z',
    weightKg: isCompleted ? 80 : null,
    reps: isCompleted ? 8 : null,
    isCompleted,
    target: { repsMin: 6, repsMax: 8, weightKg: 80 },
  });

/**
 * Sesión venida de una rutina con 2 ejercicios: el primero con 3 series (dos
 * completadas), el segundo con 1 serie sin completar.
 */
const seed = (): SeedData => ({
  groups: [
    aGroup({ id: 'g-chest' as GroupId, name: 'Pecho' }),
    aGroup({ id: 'g-back' as GroupId, name: 'Espalda' }),
  ],
  exercises: [
    anExercise({
      id: 'ex-bench' as ExerciseId,
      groupId: 'g-chest' as GroupId,
      name: 'Press de banca',
    }),
    anExercise({
      id: 'ex-row' as ExerciseId,
      groupId: 'g-back' as GroupId,
      name: 'Remo con barra',
    }),
    anExercise({
      id: 'ex-dip' as ExerciseId,
      groupId: 'g-chest' as GroupId,
      name: 'Fondos',
      loadType: 'bodyweight',
      defaultRestSeconds: 120,
    }),
  ],
  routines: [aRoutine({ name: 'Torso A' })],
  routineExercises: [
    aRoutineExercise({
      id: 'rtex-1' as RoutineExerciseId,
      exerciseId: 'ex-bench' as ExerciseId,
      position: 1,
    }),
  ],
  routineSets: [
    aPlannedSet({ id: 'rts-1' as RoutineSetId, routineExerciseId: 'rtex-1' as RoutineExerciseId }),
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
  workoutExercises: [
    we('we-1', 'ex-bench', 1, 'Press de banca'),
    we('we-2', 'ex-row', 2, 'Remo con barra'),
  ],
  workoutSets: [
    set('s-1', 'we-1', 1, true),
    set('s-2', 'we-1', 2, true),
    set('s-3', 'we-1', 3, false),
    set('s-4', 'we-2', 1, false),
  ],
});

describe.each(storeCases)('modificación en vivo sobre $name', (storeCase) => {
  let store: LocalStore;

  const setup = async (data?: SeedData) => {
    store = await storeCase.make(data);
    return store;
  };

  afterEach(async () => {
    await storeCase.dispose?.(store);
  });

  describe('addExerciseToWorkout', () => {
    it('congela el ejercicio al final, con una serie vacía', async () => {
      const store = await setup(seed());
      const add = makeAddExerciseToWorkout(store, makeSeqIds('nuevo'), makeFixedClock(NOW));

      const id = await add({ exerciseId: 'ex-dip' as ExerciseId });

      const active = (await store.workouts.getActive())!;
      const added = active.exercises.find((e) => e.id === id)!;
      expect(added).toMatchObject({
        exerciseName: 'Fondos',
        groupName: 'Pecho',
        loadType: 'bodyweight',
        position: 3,
        restSeconds: 120,
      });
      expect(active.sets.filter((s) => s.workoutExerciseId === id)).toHaveLength(1);
    });

    it('acepta cuántas series nacen con él', async () => {
      const store = await setup(seed());
      const add = makeAddExerciseToWorkout(store, makeSeqIds('nuevo'), makeFixedClock(NOW));

      const id = await add({ exerciseId: 'ex-dip' as ExerciseId, setCount: 3 });

      const active = (await store.workouts.getActive())!;
      const sets = active.sets.filter((s) => s.workoutExerciseId === id);
      expect(sets.map((s) => s.position)).toEqual([1, 2, 3]);
      expect(sets.every((s) => !s.isCompleted && s.weightKg === null)).toBe(true);
    });

    it('devuelve null sin sesión activa', async () => {
      const store = await setup();
      const add = makeAddExerciseToWorkout(store, makeSeqIds('nuevo'), makeFixedClock(NOW));
      expect(await add({ exerciseId: 'ex-dip' as ExerciseId })).toBeNull();
    });
  });

  describe('replaceExerciseInWorkout', () => {
    it('conserva las series completadas del anterior', async () => {
      const store = await setup(seed());
      const replace = makeReplaceExerciseInWorkout(store, makeSeqIds('nuevo'), makeFixedClock(NOW));

      const incomingId = await replace('we-1' as WorkoutExerciseId, 'ex-dip' as ExerciseId);

      const active = (await store.workouts.getActive())!;
      const outgoing = active.exercises.find((e) => e.id === 'we-1')!;
      expect(outgoing.exerciseName).toBe('Press de banca');
      expect(active.sets.filter((s) => s.workoutExerciseId === 'we-1')).toHaveLength(2);
      expect(
        active.sets.filter((s) => s.workoutExerciseId === 'we-1').every((s) => s.isCompleted),
      ).toBe(true);

      const incoming = active.exercises.find((e) => e.id === incomingId)!;
      expect(incoming).toMatchObject({ exerciseName: 'Fondos', loadType: 'bodyweight' });
      // La serie pendiente pasó al ejercicio nuevo, con su objetivo del día.
      const carried = active.sets.filter((s) => s.workoutExerciseId === incomingId);
      expect(carried).toHaveLength(1);
      expect(carried[0]).toMatchObject({
        isCompleted: false,
        weightKg: null,
        target: { repsMin: 6, repsMax: 8, weightKg: 80 },
      });
    });

    it('deja el entrante justo después del saliente', async () => {
      const store = await setup(seed());
      const replace = makeReplaceExerciseInWorkout(store, makeSeqIds('nuevo'), makeFixedClock(NOW));

      const incomingId = await replace('we-1' as WorkoutExerciseId, 'ex-dip' as ExerciseId);

      const active = (await store.workouts.getActive())!;
      expect(active.exercises.map((e) => [e.id, e.position])).toEqual([
        ['we-1', 1],
        [incomingId, 2],
        ['we-2', 3],
      ]);
    });

    it('si no había nada completado, el saliente desaparece', async () => {
      const store = await setup(seed());
      const replace = makeReplaceExerciseInWorkout(store, makeSeqIds('nuevo'), makeFixedClock(NOW));

      const incomingId = await replace('we-2' as WorkoutExerciseId, 'ex-dip' as ExerciseId);

      const active = (await store.workouts.getActive())!;
      expect(active.exercises.map((e) => e.id)).toEqual(['we-1', incomingId]);
      expect(active.sets.filter((s) => s.workoutExerciseId === 'we-2')).toEqual([]);
      expect(active.sets.filter((s) => s.workoutExerciseId === incomingId)).toHaveLength(1);
    });

    it('no altera la rutina plantilla', async () => {
      const store = await setup(seed());
      const replace = makeReplaceExerciseInWorkout(store, makeSeqIds('nuevo'), makeFixedClock(NOW));

      await replace('we-1' as WorkoutExerciseId, 'ex-dip' as ExerciseId);

      const routine = (await store.routines.getFull('rt-1' as RoutineId))!;
      expect(routine.exercises.map((e) => e.exerciseId)).toEqual(['ex-bench']);
      expect(routine.sets).toHaveLength(1);
    });

    it('devuelve null si el ejercicio nuevo no existe en el catálogo', async () => {
      const store = await setup(seed());
      const replace = makeReplaceExerciseInWorkout(store, makeSeqIds('nuevo'), makeFixedClock(NOW));

      expect(await replace('we-1' as WorkoutExerciseId, 'ex-fantasma' as ExerciseId)).toBeNull();
      expect((await store.workouts.getActive())!.exercises).toHaveLength(2);
    });
  });

  describe('skipExerciseInWorkout', () => {
    it('quita el ejercicio entero si no tenía nada completado', async () => {
      const store = await setup(seed());

      await makeSkipExerciseInWorkout(store)('we-2' as WorkoutExerciseId);

      const active = (await store.workouts.getActive())!;
      expect(active.exercises.map((e) => [e.id, e.position])).toEqual([['we-1', 1]]);
      expect(active.sets.filter((s) => s.workoutExerciseId === 'we-2')).toEqual([]);
    });

    it('conserva lo completado y borra solo lo pendiente', async () => {
      const store = await setup(seed());

      await makeSkipExerciseInWorkout(store)('we-1' as WorkoutExerciseId);

      const active = (await store.workouts.getActive())!;
      const own = active.sets.filter((s) => s.workoutExerciseId === 'we-1');
      expect(own.map((s) => [s.id, s.position])).toEqual([
        ['s-1', 1],
        ['s-2', 2],
      ]);
      expect(active.exercises).toHaveLength(2);
    });
  });

  describe('setWorkoutExerciseRest', () => {
    it('fija el descanso del ejercicio en la sesión', async () => {
      const store = await setup(seed());

      await makeSetWorkoutExerciseRest(store)('we-1' as WorkoutExerciseId, 60);

      const active = (await store.workouts.getActive())!;
      expect(active.exercises.find((e) => e.id === 'we-1')?.restSeconds).toBe(60);
      // Y no toca a los demás.
      expect(active.exercises.find((e) => e.id === 'we-2')?.restSeconds).toBe(180);
    });

    it('null devuelve el ejercicio al descanso por omisión', async () => {
      const store = await setup(seed());

      await makeSetWorkoutExerciseRest(store)('we-1' as WorkoutExerciseId, null);

      const active = (await store.workouts.getActive())!;
      expect(active.exercises.find((e) => e.id === 'we-1')?.restSeconds).toBeNull();
    });

    it('un ejercicio que no está en la sesión no hace nada', async () => {
      const store = await setup(seed());

      await makeSetWorkoutExerciseRest(store)('we-fantasma' as WorkoutExerciseId, 60);

      const active = (await store.workouts.getActive())!;
      expect(active.exercises).toHaveLength(2);
    });
  });

  describe('reorderWorkoutExercises', () => {
    it('renumera en el orden recibido', async () => {
      const store = await setup(seed());

      await makeReorderWorkoutExercises(store)([
        'we-2' as WorkoutExerciseId,
        'we-1' as WorkoutExerciseId,
      ]);

      const active = (await store.workouts.getActive())!;
      expect(active.exercises.map((e) => [e.id, e.position])).toEqual([
        ['we-2', 1],
        ['we-1', 2],
      ]);
    });

    it('deja al final los que no vengan en la lista', async () => {
      const store = await setup(seed());

      await makeReorderWorkoutExercises(store)(['we-2' as WorkoutExerciseId]);

      const active = (await store.workouts.getActive())!;
      expect(active.exercises.map((e) => e.id)).toEqual(['we-2', 'we-1']);
    });

    it('no mueve las series de sitio', async () => {
      const store = await setup(seed());

      await makeReorderWorkoutExercises(store)([
        'we-2' as WorkoutExerciseId,
        'we-1' as WorkoutExerciseId,
      ]);

      const active = (await store.workouts.getActive())!;
      expect(active.sets.filter((s) => s.workoutExerciseId === 'we-1')).toHaveLength(3);
      expect(active.sets.filter((s) => s.workoutExerciseId === 'we-2')).toHaveLength(1);
    });
  });
});
