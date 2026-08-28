import type { ExerciseId, LoggedSet, SetId, SetTarget, WorkoutExerciseId } from '@/domain/models';

/** Fábricas de datos para tests. Sin librerías de fixtures: un objeto por omisión
 * más overrides alcanza y deja ver en el test qué campo importa. */
export const aTarget = (over: Partial<SetTarget> = {}): SetTarget => ({
  repsMin: null,
  repsMax: null,
  weightKg: null,
  ...over,
});

export const aLoggedSet = (over: Partial<LoggedSet> = {}): LoggedSet => ({
  id: 'set-1' as SetId,
  workoutExerciseId: 'we-1' as WorkoutExerciseId,
  exerciseId: 'ex-1' as ExerciseId,
  performedAt: '2026-08-24T18:00:00.000Z',
  position: 1,
  setType: 'normal',
  weightKg: 100,
  reps: 5,
  rir: null,
  isCompleted: true,
  target: aTarget(),
  notes: null,
  ...over,
});
