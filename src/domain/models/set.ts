import type {
  ExerciseId,
  RoutineExerciseId,
  RoutineSetId,
  SetId,
  WorkoutExerciseId,
} from './ids';

export type SetType = 'warmup' | 'normal' | 'dropset' | 'failure' | 'backoff';

/** Objetivo de una serie. En la plantilla es el plan vigente; en el historial, el
 * plan que estaba vigente ese día. Ver documento 01 §4.3. */
export interface SetTarget {
  repsMin: number | null;
  repsMax: number | null;
  weightKg: number | null;
}

/** Serie de una rutina (plantilla, mutable). */
export interface PlannedSet {
  id: RoutineSetId;
  routineExerciseId: RoutineExerciseId;
  position: number;
  setType: SetType;
  target: SetTarget;
  targetRir: number | null;
}

/** Serie de una sesión (historial). `exerciseId` y `performedAt` están
 * denormalizados a propósito: IndexedDB no tiene joins. Ver documento 01 §4.1. */
export interface LoggedSet {
  id: SetId;
  workoutExerciseId: WorkoutExerciseId;
  exerciseId: ExerciseId;
  performedAt: string;
  position: number;
  setType: SetType;
  weightKg: number | null;
  reps: number | null;
  rir: number | null;
  isCompleted: boolean;
  target: SetTarget;
  notes: string | null;
}
