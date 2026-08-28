import type {
  Exercise,
  ExerciseGroup,
  ExerciseId,
  GroupId,
  LoggedSet,
  PlannedSet,
  Routine,
  RoutineExercise,
  RoutineExerciseId,
  RoutineId,
  RoutineSetId,
  SetId,
  SetTarget,
  WorkoutExerciseId,
} from '@/domain/models';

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

export const aGroup = (over: Partial<ExerciseGroup> = {}): ExerciseGroup => ({
  id: 'grp-1' as GroupId,
  name: 'Pecho',
  sortOrder: 10,
  isArchived: false,
  ...over,
});

export const anExercise = (over: Partial<Exercise> = {}): Exercise => ({
  id: 'ex-1' as ExerciseId,
  groupId: 'grp-1' as GroupId,
  name: 'Press de banca',
  loadType: 'external',
  isUnilateral: false,
  defaultRestSeconds: 180,
  notes: null,
  isArchived: false,
  ...over,
});

export const aRoutine = (over: Partial<Routine> = {}): Routine => ({
  id: 'rt-1' as RoutineId,
  name: 'Torso A',
  notes: null,
  sortOrder: 10,
  isArchived: false,
  ...over,
});

export const aRoutineExercise = (over: Partial<RoutineExercise> = {}): RoutineExercise => ({
  id: 'rtex-1' as RoutineExerciseId,
  routineId: 'rt-1' as RoutineId,
  exerciseId: 'ex-1' as ExerciseId,
  position: 1,
  supersetGroup: null,
  restSeconds: null,
  notes: null,
  ...over,
});

export const aPlannedSet = (over: Partial<PlannedSet> = {}): PlannedSet => ({
  id: 'rtset-1' as RoutineSetId,
  routineExerciseId: 'rtex-1' as RoutineExerciseId,
  position: 1,
  setType: 'normal',
  target: aTarget({ repsMin: 6, repsMax: 8, weightKg: 60 }),
  targetRir: null,
  ...over,
});

export const byId = <T extends { id: string }>(items: T[]): Map<T['id'], T> =>
  new Map(items.map((item) => [item.id, item]));

/** Generador de ids determinista para tests: `id-1`, `id-2`, … */
export const seqIds = (prefix = 'id') => {
  let n = 0;
  return <T extends string>(): T => `${prefix}-${++n}` as T;
};
