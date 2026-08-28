import type { ExerciseId, RoutineExerciseId, RoutineId } from './ids';
import type { PlannedSet } from './set';

export interface Routine {
  id: RoutineId;
  name: string;
  notes: string | null;
  sortOrder: number;
  isArchived: boolean;
}

export interface RoutineExercise {
  id: RoutineExerciseId;
  routineId: RoutineId;
  exerciseId: ExerciseId;
  position: number;
  supersetGroup: number | null;
  restSeconds: number | null;
  notes: string | null;
}

/** Rutina con sus hijos, en orden de `position`. */
export interface RoutineWithChildren {
  header: Routine;
  exercises: RoutineExercise[];
  sets: PlannedSet[];
}
