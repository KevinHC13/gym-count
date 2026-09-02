import { describe, it, expect, afterEach } from 'vitest';
import { screen } from '@testing-library/react';
import type { ExerciseId, GroupId, SetId, WorkoutExerciseId, WorkoutId } from '@/domain/models';
import type { LocalStore } from '@/ports';
import { aGroup, aLoggedSet, anExercise } from '@/testing/factories';
import { storeCases, type SeedData } from '@/testing/stores';
import { renderApp } from '@/testing/renderApp';

const CHEST = 'g-chest' as GroupId;
const BENCH = 'ex-bench' as ExerciseId;

const we = (id: string, workoutId: string, position = 1) => ({
  id: id as WorkoutExerciseId,
  workoutId: workoutId as WorkoutId,
  exerciseId: BENCH,
  exerciseName: 'Press de banca',
  groupName: 'Pecho',
  loadType: 'external' as const,
  isUnilateral: false,
  position,
  supersetGroup: null,
  restSeconds: 180,
  notes: null,
});

/**
 * Dos entrenamientos de la misma rutina: uno terminado la semana pasada con 75 × 8, y
 * el de hoy recién creado. Las series de hoy nacen vacías, que es como las deja
 * `buildWorkoutFromRoutine`: la rutina planea repeticiones, no peso.
 */
const seed = (): SeedData => ({
  groups: [aGroup({ id: CHEST, name: 'Pecho' })],
  exercises: [anExercise({ id: BENCH, groupId: CHEST, name: 'Press de banca' })],
  workouts: [
    {
      id: 'w-0' as WorkoutId,
      routineId: null,
      routineName: 'Torso A',
      status: 'completed',
      startedAt: '2026-08-17T18:00:00.000Z',
      endedAt: '2026-08-17T19:00:00.000Z',
      notes: null,
    },
    {
      id: 'w-1' as WorkoutId,
      routineId: null,
      routineName: 'Torso A',
      status: 'in_progress',
      startedAt: '2026-08-24T18:00:00.000Z',
      endedAt: null,
      notes: null,
    },
  ],
  workoutExercises: [we('we-0', 'w-0'), we('we-1', 'w-1')],
  workoutSets: [
    ...[1, 2].map((position) =>
      aLoggedSet({
        id: `s-prev-${position}` as SetId,
        workoutExerciseId: 'we-0' as WorkoutExerciseId,
        exerciseId: BENCH,
        position,
        performedAt: `2026-08-17T18:1${position}:00.000Z`,
        weightKg: 75,
        reps: 8,
        isCompleted: true,
      }),
    ),
    ...[1, 2].map((position) =>
      aLoggedSet({
        id: `s-${position}` as SetId,
        workoutExerciseId: 'we-1' as WorkoutExerciseId,
        exerciseId: BENCH,
        position,
        performedAt: '2026-08-24T18:00:00.000Z',
        weightKg: null,
        reps: null,
        isCompleted: false,
        // La rutina solo planea repeticiones: sin peso objetivo del que tirar.
        target: { repsMin: null, repsMax: 8, weightKg: null },
      }),
    ),
  ],
});

/**
 * Corre contra los dos almacenes a propósito. El almacén en memoria entrega la sesión
 * en el primer render y Dexie la entrega un tick después, y esa diferencia es
 * exactamente la que escondía el fallo: la referencia de la vez pasada llegaba tarde y
 * las series ya se habían dado por prellenadas con nada.
 */
describe.each(storeCases)('prellenado de la sesión sobre $name', (storeCase) => {
  let open: LocalStore | null = null;

  afterEach(async () => {
    if (open) await storeCase.dispose?.(open);
    open = null;
  });

  it('toma el peso del entrenamiento anterior de la misma rutina', async () => {
    const store = await storeCase.make(seed());
    open = store;
    renderApp('/session/w-1', {}, { store });

    await screen.findByRole('heading', { name: 'Press de banca' });

    expect(await screen.findByDisplayValue('75')).toHaveAttribute('aria-label', 'Peso');
    expect(screen.getByLabelText('Repeticiones')).toHaveValue('8');
  });
});
