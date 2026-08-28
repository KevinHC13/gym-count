import { describe, it, expect } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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
import type { SeedData } from '@/adapters/memory';
import { aGroup, aLoggedSet, anExercise, aRoutine } from '@/testing/factories';
import { renderApp, TEST_NOW } from '@/testing/renderApp';

const CHEST = 'g-chest' as GroupId;
const BENCH = 'ex-bench' as ExerciseId;

/** Una rutina de un ejercicio y una sesión terminada de esta semana. */
const seed = (): SeedData => ({
  groups: [aGroup({ id: CHEST, name: 'Pecho' })],
  exercises: [anExercise({ id: BENCH, groupId: CHEST, name: 'Press de banca' })],
  routines: [aRoutine({ id: 'rt-1' as RoutineId, name: 'Torso A' })],
  routineExercises: [
    {
      id: 're-1' as RoutineExerciseId,
      routineId: 'rt-1' as RoutineId,
      exerciseId: BENCH,
      position: 1,
      supersetGroup: null,
      restSeconds: null,
      notes: null,
    },
  ],
  routineSets: [
    {
      id: 'rs-1' as RoutineSetId,
      routineExerciseId: 're-1' as RoutineExerciseId,
      position: 1,
      setType: 'normal',
      target: { repsMin: null, repsMax: 8, weightKg: null },
      targetRir: null,
    },
  ],
  workouts: [
    {
      id: 'w-0' as WorkoutId,
      routineId: 'rt-1' as RoutineId,
      routineName: 'Torso A',
      status: 'completed',
      startedAt: '2026-08-24T10:00:00.000Z',
      endedAt: '2026-08-24T11:00:00.000Z',
      notes: null,
    },
  ],
  workoutExercises: [
    {
      id: 'we-0' as WorkoutExerciseId,
      workoutId: 'w-0' as WorkoutId,
      exerciseId: BENCH,
      exerciseName: 'Press de banca',
      groupName: 'Pecho',
      loadType: 'external',
      isUnilateral: false,
      position: 1,
      supersetGroup: null,
      restSeconds: null,
      notes: null,
    },
  ],
  workoutSets: [1, 2].map((position) =>
    aLoggedSet({
      id: `s-${position}` as SetId,
      workoutExerciseId: 'we-0' as WorkoutExerciseId,
      exerciseId: BENCH,
      position,
      performedAt: `2026-08-24T10:1${position}:00.000Z`,
      weightKg: 80,
      reps: 8,
      isCompleted: true,
    }),
  ),
});

describe('Hoy', () => {
  it('lleva la cuenta de las series de la semana en curso', async () => {
    renderApp('/', seed(), { now: TEST_NOW });

    await screen.findByRole('heading', { name: 'Hoy' });
    expect(await screen.findByText('series esta semana')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
  });

  it('empieza el entrenamiento sin pasar por Rutinas', async () => {
    const user = userEvent.setup();
    const { store } = renderApp('/', seed(), { now: TEST_NOW });

    await screen.findByRole('heading', { name: 'Hoy' });
    await user.click(screen.getByRole('button', { name: 'Empezar entrenamiento' }));

    const sheet = await screen.findByRole('dialog', { name: 'Empezar entrenamiento' });
    await user.click(within(sheet).getByRole('button', { name: 'Torso A' }));

    // La sesión es pantalla completa: se reconoce por su salida.
    expect(await screen.findByRole('link', { name: 'Volver a Hoy' })).toBeInTheDocument();
    const active = await store.workouts.getActive();
    expect(active?.header.routineName).toBe('Torso A');
  });

  it('con una sesión en curso ofrece continuarla en vez de empezar otra', async () => {
    const data = seed();
    renderApp(
      '/',
      {
        ...data,
        workouts: [
          ...(data.workouts ?? []),
          {
            id: 'w-1' as WorkoutId,
            routineId: 'rt-1' as RoutineId,
            routineName: 'Torso A',
            status: 'in_progress',
            startedAt: TEST_NOW,
            endedAt: null,
            notes: null,
          },
        ],
      },
      { now: TEST_NOW },
    );

    expect(await screen.findByRole('link', { name: /Continuar Torso A/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Empezar entrenamiento' })).not.toBeInTheDocument();
  });
});
