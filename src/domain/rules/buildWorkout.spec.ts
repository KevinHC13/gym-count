import { describe, it, expect } from 'vitest';
import { buildWorkoutFromRoutine } from './buildWorkout';
import type {
  ExerciseId,
  GroupId,
  RoutineExerciseId,
  RoutineSetId,
  RoutineWithChildren,
  WorkoutId,
} from '@/domain/models';
import {
  aGroup,
  aPlannedSet,
  aRoutine,
  aRoutineExercise,
  aTarget,
  anExercise,
  byId,
  seqIds,
} from '@/testing/factories';

const NOW = '2026-08-24T18:00:00.000Z';
const WORKOUT_ID = 'w-1' as WorkoutId;

const groups = [
  aGroup({ id: 'g-chest' as GroupId, name: 'Pecho' }),
  aGroup({ id: 'g-back' as GroupId, name: 'Espalda' }),
];

const exercises = [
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
    defaultRestSeconds: 90,
  }),
  anExercise({
    id: 'ex-pullup' as ExerciseId,
    groupId: 'g-back' as GroupId,
    name: 'Dominadas',
    loadType: 'bodyweight',
    defaultRestSeconds: 180,
  }),
];

/** Rutina de 3 ejercicios y 9 series (3 por ejercicio). */
const aFullRoutine = (): RoutineWithChildren => {
  const parents = [
    aRoutineExercise({
      id: 'rtex-bench' as RoutineExerciseId,
      exerciseId: 'ex-bench' as ExerciseId,
      position: 1,
    }),
    aRoutineExercise({
      id: 'rtex-row' as RoutineExerciseId,
      exerciseId: 'ex-row' as ExerciseId,
      position: 2,
      restSeconds: 60,
    }),
    aRoutineExercise({
      id: 'rtex-pullup' as RoutineExerciseId,
      exerciseId: 'ex-pullup' as ExerciseId,
      position: 3,
    }),
  ];
  const sets = parents.flatMap((parent, p) =>
    [1, 2, 3].map((position) =>
      aPlannedSet({
        id: `rtset-${p}-${position}` as RoutineSetId,
        routineExerciseId: parent.id,
        position,
        target: aTarget({ repsMin: 6, repsMax: 8, weightKg: 60 + p * 5 }),
      }),
    ),
  );
  return { header: aRoutine(), exercises: parents, sets };
};

const build = (routine: RoutineWithChildren) =>
  buildWorkoutFromRoutine({
    routine,
    exercises: byId(exercises),
    groups: byId(groups),
    workoutId: WORKOUT_ID,
    now: NOW,
    newId: seqIds(),
  });

describe('buildWorkoutFromRoutine', () => {
  it('produce el header, 3 ejercicios y 9 series', () => {
    const built = build(aFullRoutine());

    expect(built.header).toEqual({
      id: WORKOUT_ID,
      routineId: 'rt-1',
      routineName: 'Torso A',
      status: 'in_progress',
      startedAt: NOW,
      endedAt: null,
      notes: null,
    });
    expect(built.exercises).toHaveLength(3);
    expect(built.sets).toHaveLength(9);
  });

  it('copia nombre, grupo y tipo de carga del catálogo', () => {
    const [bench, row, pullup] = build(aFullRoutine()).exercises;

    expect(bench).toMatchObject({
      exerciseName: 'Press de banca',
      groupName: 'Pecho',
      loadType: 'external',
      isUnilateral: false,
      position: 1,
    });
    expect(row).toMatchObject({
      exerciseName: 'Remo con mancuerna',
      groupName: 'Espalda',
      isUnilateral: true,
      position: 2,
    });
    expect(pullup).toMatchObject({ loadType: 'bodyweight', position: 3 });
  });

  it('prefiere el descanso de la rutina sobre el del ejercicio', () => {
    const [bench, row] = build(aFullRoutine()).exercises;
    expect(bench!.restSeconds).toBe(180); // del ejercicio
    expect(row!.restSeconds).toBe(60); // de la rutina
  });

  it('deja las series vacías, sin completar y con el objetivo copiado', () => {
    const built = build(aFullRoutine());

    for (const set of built.sets) {
      expect(set.isCompleted).toBe(false);
      expect(set.weightKg).toBeNull();
      expect(set.reps).toBeNull();
      expect(set.performedAt).toBe(NOW);
    }
    expect(built.sets[0]!.target).toEqual({ repsMin: 6, repsMax: 8, weightKg: 60 });
    expect(built.sets[3]!.target).toEqual({ repsMin: 6, repsMax: 8, weightKg: 65 });
  });

  it('cuelga cada serie de su ejercicio y numera desde 1', () => {
    const built = build(aFullRoutine());
    const [bench] = built.exercises;
    const benchSets = built.sets.filter((s) => s.workoutExerciseId === bench!.id);

    expect(benchSets).toHaveLength(3);
    expect(benchSets.map((s) => s.position)).toEqual([1, 2, 3]);
    expect(benchSets.every((s) => s.exerciseId === 'ex-bench')).toBe(true);
  });

  it('ordena por posición aunque la rutina llegue desordenada', () => {
    const routine = aFullRoutine();
    routine.exercises.reverse();
    routine.sets.reverse();

    const built = build(routine);
    expect(built.exercises.map((e) => e.exerciseName)).toEqual([
      'Press de banca',
      'Remo con mancuerna',
      'Dominadas',
    ]);
    expect(built.sets.slice(0, 3).map((s) => s.position)).toEqual([1, 2, 3]);
  });

  it('es un snapshot: modificar la rutina después no altera el resultado', () => {
    const routine = aFullRoutine();
    const built = build(routine);

    routine.header.name = 'Torso B';
    routine.exercises[0]!.restSeconds = 999;
    routine.sets[0]!.target.repsMax = 20;
    routine.sets.push(aPlannedSet({ id: 'rtset-extra' as RoutineSetId }));

    expect(built.header.routineName).toBe('Torso A');
    expect(built.exercises[0]!.restSeconds).toBe(180);
    expect(built.sets[0]!.target.repsMax).toBe(8);
    expect(built.sets).toHaveLength(9);
  });

  it('omite un ejercicio que ya no está en el catálogo y renumera', () => {
    const routine = aFullRoutine();
    const built = buildWorkoutFromRoutine({
      routine,
      exercises: byId(exercises.filter((e) => e.id !== 'ex-row')),
      groups: byId(groups),
      workoutId: WORKOUT_ID,
      now: NOW,
      newId: seqIds(),
    });

    expect(built.exercises.map((e) => e.exerciseName)).toEqual(['Press de banca', 'Dominadas']);
    expect(built.exercises.map((e) => e.position)).toEqual([1, 2]);
    expect(built.sets).toHaveLength(6);
  });

  it('una rutina sin series produce ejercicios y ninguna serie', () => {
    const routine = aFullRoutine();
    routine.sets = [];
    const built = build(routine);

    expect(built.exercises).toHaveLength(3);
    expect(built.sets).toEqual([]);
  });
});
