import type {
  BodyWeight,
  BodyWeightId,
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
  Settings,
  Workout,
  WorkoutExercise,
  WorkoutExerciseId,
  WorkoutId,
} from '@/domain/models';
import type {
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

/**
 * Metadatos que el dominio no conoce y el registro sí. Los arma el repo: `createdAt`
 * viene de la fila anterior si existía, `updatedAt` siempre del reloj inyectado, porque
 * es lo que decide el ganador en LWW.
 */
export interface RecordMeta {
  userId: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  /** Se conserva de la fila anterior; solo el push lo escribe. */
  syncedAt: string | null;
}

/** Metadatos de una fila que además se puede archivar y venir de la semilla. */
export interface CatalogMeta extends RecordMeta {
  archivedAt: string | null;
  seedKey: string | null;
}

// ── Grupos ────────────────────────────────────────────────────────────────────

export const groupToDomain = (r: ExerciseGroupRecord): ExerciseGroup => ({
  id: r.id as GroupId,
  name: r.name,
  sortOrder: r.sortOrder,
  // Aquí queda encapsulado que `archivedAt: string | null` se presenta como booleano.
  isArchived: r.archivedAt !== null,
});

export const groupToRecord = (g: ExerciseGroup, meta: CatalogMeta): ExerciseGroupRecord => ({
  id: g.id,
  userId: meta.userId,
  name: g.name,
  seedKey: meta.seedKey,
  sortOrder: g.sortOrder,
  archivedAt: meta.archivedAt,
  createdAt: meta.createdAt,
  updatedAt: meta.updatedAt,
  deletedAt: meta.deletedAt,
  syncedAt: meta.syncedAt,
});

// ── Ejercicios ────────────────────────────────────────────────────────────────

export const exerciseToDomain = (r: ExerciseRecord): Exercise => ({
  id: r.id as ExerciseId,
  groupId: r.groupId as GroupId,
  name: r.name,
  loadType: r.loadType,
  isUnilateral: r.isUnilateral,
  defaultRestSeconds: r.defaultRestSeconds,
  notes: r.notes,
  isArchived: r.archivedAt !== null,
});

export const exerciseToRecord = (e: Exercise, meta: CatalogMeta): ExerciseRecord => ({
  id: e.id,
  userId: meta.userId,
  groupId: e.groupId,
  name: e.name,
  loadType: e.loadType,
  isUnilateral: e.isUnilateral,
  defaultRestSeconds: e.defaultRestSeconds,
  notes: e.notes,
  seedKey: meta.seedKey,
  archivedAt: meta.archivedAt,
  createdAt: meta.createdAt,
  updatedAt: meta.updatedAt,
  deletedAt: meta.deletedAt,
  syncedAt: meta.syncedAt,
});

// ── Rutinas ───────────────────────────────────────────────────────────────────

export const routineToDomain = (r: RoutineRecord): Routine => ({
  id: r.id as RoutineId,
  name: r.name,
  notes: r.notes,
  sortOrder: r.sortOrder,
  isArchived: r.archivedAt !== null,
});

export const routineToRecord = (
  routine: Routine,
  meta: RecordMeta & { archivedAt: string | null },
): RoutineRecord => ({
  id: routine.id,
  userId: meta.userId,
  name: routine.name,
  notes: routine.notes,
  sortOrder: routine.sortOrder,
  archivedAt: meta.archivedAt,
  createdAt: meta.createdAt,
  updatedAt: meta.updatedAt,
  deletedAt: meta.deletedAt,
  syncedAt: meta.syncedAt,
});

export const routineExerciseToDomain = (r: RoutineExerciseRecord): RoutineExercise => ({
  id: r.id as RoutineExerciseId,
  routineId: r.routineId as RoutineId,
  exerciseId: r.exerciseId as ExerciseId,
  position: r.position,
  supersetGroup: r.supersetGroup,
  restSeconds: r.restSeconds,
  notes: r.notes,
});

export const routineExerciseToRecord = (
  e: RoutineExercise,
  meta: RecordMeta,
): RoutineExerciseRecord => ({
  id: e.id,
  userId: meta.userId,
  routineId: e.routineId,
  exerciseId: e.exerciseId,
  position: e.position,
  supersetGroup: e.supersetGroup,
  restSeconds: e.restSeconds,
  notes: e.notes,
  createdAt: meta.createdAt,
  updatedAt: meta.updatedAt,
  deletedAt: meta.deletedAt,
  syncedAt: meta.syncedAt,
});

export const plannedSetToDomain = (r: RoutineSetRecord): PlannedSet => ({
  id: r.id as RoutineSetId,
  routineExerciseId: r.routineExerciseId as RoutineExerciseId,
  position: r.position,
  setType: r.setType,
  target: {
    repsMin: r.targetRepsMin,
    repsMax: r.targetRepsMax,
    weightKg: r.targetWeightKg,
  },
  targetRir: r.targetRir,
});

export const plannedSetToRecord = (s: PlannedSet, meta: RecordMeta): RoutineSetRecord => ({
  id: s.id,
  userId: meta.userId,
  routineExerciseId: s.routineExerciseId,
  position: s.position,
  setType: s.setType,
  targetRepsMin: s.target.repsMin,
  targetRepsMax: s.target.repsMax,
  targetWeightKg: s.target.weightKg,
  targetRir: s.targetRir,
  createdAt: meta.createdAt,
  updatedAt: meta.updatedAt,
  deletedAt: meta.deletedAt,
  syncedAt: meta.syncedAt,
});

// ── Sesiones ──────────────────────────────────────────────────────────────────

export const workoutToDomain = (r: WorkoutRecord): Workout => ({
  id: r.id as WorkoutId,
  routineId: r.routineId as RoutineId | null,
  routineName: r.routineName,
  status: r.status,
  startedAt: r.startedAt,
  endedAt: r.endedAt,
  notes: r.notes,
});

export const workoutToRecord = (w: Workout, meta: RecordMeta): WorkoutRecord => ({
  id: w.id,
  userId: meta.userId,
  routineId: w.routineId,
  routineName: w.routineName,
  status: w.status,
  startedAt: w.startedAt,
  endedAt: w.endedAt,
  notes: w.notes,
  createdAt: meta.createdAt,
  updatedAt: meta.updatedAt,
  deletedAt: meta.deletedAt,
  syncedAt: meta.syncedAt,
});

export const workoutExerciseToDomain = (r: WorkoutExerciseRecord): WorkoutExercise => ({
  id: r.id as WorkoutExerciseId,
  workoutId: r.workoutId as WorkoutId,
  exerciseId: r.exerciseId as ExerciseId,
  exerciseName: r.exerciseName,
  groupName: r.groupName,
  loadType: r.loadType,
  isUnilateral: r.isUnilateral,
  position: r.position,
  supersetGroup: r.supersetGroup,
  restSeconds: r.restSeconds,
  notes: r.notes,
});

export const workoutExerciseToRecord = (
  e: WorkoutExercise,
  meta: RecordMeta,
): WorkoutExerciseRecord => ({
  id: e.id,
  userId: meta.userId,
  workoutId: e.workoutId,
  exerciseId: e.exerciseId,
  exerciseName: e.exerciseName,
  groupName: e.groupName,
  loadType: e.loadType,
  isUnilateral: e.isUnilateral,
  position: e.position,
  supersetGroup: e.supersetGroup,
  restSeconds: e.restSeconds,
  notes: e.notes,
  createdAt: meta.createdAt,
  updatedAt: meta.updatedAt,
  deletedAt: meta.deletedAt,
  syncedAt: meta.syncedAt,
});

export const loggedSetToDomain = (r: WorkoutSetRecord): LoggedSet => ({
  id: r.id as SetId,
  workoutExerciseId: r.workoutExerciseId as WorkoutExerciseId,
  exerciseId: r.exerciseId as ExerciseId,
  performedAt: r.performedAt,
  position: r.position,
  setType: r.setType,
  weightKg: r.weightKg,
  reps: r.reps,
  rir: r.rir,
  isCompleted: r.isCompleted,
  target: {
    repsMin: r.targetRepsMin,
    repsMax: r.targetRepsMax,
    weightKg: r.targetWeightKg,
  },
  notes: r.notes,
});

export const loggedSetToRecord = (s: LoggedSet, meta: RecordMeta): WorkoutSetRecord => ({
  id: s.id,
  userId: meta.userId,
  workoutExerciseId: s.workoutExerciseId,
  exerciseId: s.exerciseId,
  performedAt: s.performedAt,
  position: s.position,
  setType: s.setType,
  weightKg: s.weightKg,
  reps: s.reps,
  rir: s.rir,
  isCompleted: s.isCompleted,
  targetRepsMin: s.target.repsMin,
  targetRepsMax: s.target.repsMax,
  targetWeightKg: s.target.weightKg,
  notes: s.notes,
  createdAt: meta.createdAt,
  updatedAt: meta.updatedAt,
  deletedAt: meta.deletedAt,
  syncedAt: meta.syncedAt,
});

// ── Peso corporal y configuración ─────────────────────────────────────────────

export const bodyWeightToDomain = (r: BodyWeightRecord): BodyWeight => ({
  id: r.id as BodyWeightId,
  measuredOn: r.measuredOn,
  weightKg: r.weightKg,
});

export const bodyWeightToRecord = (b: BodyWeight, meta: RecordMeta): BodyWeightRecord => ({
  id: b.id,
  userId: meta.userId,
  measuredOn: b.measuredOn,
  weightKg: b.weightKg,
  createdAt: meta.createdAt,
  updatedAt: meta.updatedAt,
  deletedAt: meta.deletedAt,
  syncedAt: meta.syncedAt,
});

export const settingsToDomain = (r: SettingsRecord): Settings => ({
  unit: r.unit,
  weightIncrementKg: r.weightIncrementKg,
  barWeightKg: r.barWeightKg,
  availablePlatesKg: [...r.availablePlatesKg],
  defaultRestSeconds: r.defaultRestSeconds,
  timerSound: r.timerSound,
  timezone: r.timezone,
  seedVersion: r.seedVersion,
});

export const settingsToRecord = (
  s: Settings,
  meta: { userId: string; createdAt: string; updatedAt: string },
): SettingsRecord => ({
  userId: meta.userId,
  unit: s.unit,
  weightIncrementKg: s.weightIncrementKg,
  barWeightKg: s.barWeightKg,
  availablePlatesKg: [...s.availablePlatesKg],
  defaultRestSeconds: s.defaultRestSeconds,
  timerSound: s.timerSound,
  timezone: s.timezone,
  seedVersion: s.seedVersion,
  createdAt: meta.createdAt,
  updatedAt: meta.updatedAt,
});
