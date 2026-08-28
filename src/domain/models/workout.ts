import type { ExerciseId, RoutineId, WorkoutExerciseId, WorkoutId } from './ids';
import type { LoadType } from './exercise';
import type { LoggedSet } from './set';

export type WorkoutStatus = 'in_progress' | 'completed' | 'abandoned';

export interface Workout {
  id: WorkoutId;
  routineId: RoutineId | null;
  routineName: string | null;
  status: WorkoutStatus;
  startedAt: string;
  endedAt: string | null;
  notes: string | null;
}

/** Copia congelada del ejercicio al iniciar la sesión: nombre, grupo y tipo de carga
 * quedan como estaban ese día. Ver documento 01 §1. */
export interface WorkoutExercise {
  id: WorkoutExerciseId;
  workoutId: WorkoutId;
  exerciseId: ExerciseId;
  exerciseName: string;
  groupName: string;
  loadType: LoadType;
  isUnilateral: boolean;
  position: number;
  supersetGroup: number | null;
  restSeconds: number | null;
  notes: string | null;
}

export interface WorkoutWithChildren {
  header: Workout;
  exercises: WorkoutExercise[];
  sets: LoggedSet[];
}

/** Fila del feed de historial: no trae series, solo lo que se pinta en la tarjeta. */
export interface WorkoutSummary {
  id: WorkoutId;
  routineName: string | null;
  status: WorkoutStatus;
  startedAt: string;
  endedAt: string | null;
  exerciseCount: number;
  effectiveSetCount: number;
  tonnageKg: number;
}

/** Fila mínima para contar series efectivas por grupo y semana. `groupName` sale del
 * snapshot, no del catálogo actual: mover un ejercicio de grupo hoy no reclasifica las
 * semanas pasadas. Ver documento 04 §3. */
export interface EffectiveSetRow {
  exerciseId: ExerciseId;
  groupName: string;
  performedAt: string;
}
