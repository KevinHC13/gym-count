import type {
  Exercise,
  ExerciseGroup,
  ExerciseId,
  GroupId,
  LoggedSet,
  RoutineWithChildren,
  SetId,
  Workout,
  WorkoutExercise,
  WorkoutExerciseId,
  WorkoutId,
} from '../models';

export interface BuildWorkoutInput {
  routine: RoutineWithChildren;
  exercises: Map<ExerciseId, Exercise>;
  groups: Map<GroupId, ExerciseGroup>;
  workoutId: WorkoutId;
  now: string;
  newId: <T extends string>() => T;
}

export interface BuiltWorkout {
  header: Workout;
  exercises: WorkoutExercise[];
  sets: LoggedSet[];
}

/** Un ejercicio siempre pertenece a un grupo, pero el snapshot no puede quedarse sin
 * `groupName`: es la clave de agrupación de los reportes por grupo muscular. */
const SIN_GRUPO = 'Sin grupo';

const byPosition = <T extends { position: number }>(a: T, b: T): number => a.position - b.position;

/**
 * Congela una rutina en una sesión. Es la regla más importante del sistema y por eso
 * es pura: nombre, grupo, tipo de carga y objetivos se **copian**, no se referencian,
 * para que editar la rutina mañana no reescriba el historial de hoy.
 *
 * Un ejercicio de la rutina que ya no existe en el catálogo se omite y las posiciones
 * se renumeran; no hay forma honesta de congelar lo que no se puede leer.
 */
export function buildWorkoutFromRoutine(input: BuildWorkoutInput): BuiltWorkout {
  const { routine, exercises, groups, workoutId, now, newId } = input;

  const header: Workout = {
    id: workoutId,
    routineId: routine.header.id,
    routineName: routine.header.name,
    status: 'in_progress',
    startedAt: now,
    endedAt: null,
    notes: null,
  };

  const setsByParent = new Map<string, typeof routine.sets>();
  for (const planned of routine.sets) {
    const bucket = setsByParent.get(planned.routineExerciseId);
    if (bucket) bucket.push(planned);
    else setsByParent.set(planned.routineExerciseId, [planned]);
  }

  const builtExercises: WorkoutExercise[] = [];
  const builtSets: LoggedSet[] = [];
  let position = 1;

  for (const routineExercise of [...routine.exercises].sort(byPosition)) {
    const exercise = exercises.get(routineExercise.exerciseId);
    if (!exercise) continue;

    const workoutExerciseId = newId<WorkoutExerciseId>();
    builtExercises.push({
      id: workoutExerciseId,
      workoutId,
      exerciseId: exercise.id,
      exerciseName: exercise.name,
      groupName: groups.get(exercise.groupId)?.name ?? SIN_GRUPO,
      loadType: exercise.loadType,
      isUnilateral: exercise.isUnilateral,
      position,
      supersetGroup: routineExercise.supersetGroup,
      restSeconds: routineExercise.restSeconds ?? exercise.defaultRestSeconds,
      notes: routineExercise.notes,
    });

    const planned = [...(setsByParent.get(routineExercise.id) ?? [])].sort(byPosition);
    planned.forEach((plannedSet, index) => {
      builtSets.push({
        id: newId<SetId>(),
        workoutExerciseId,
        exerciseId: exercise.id,
        performedAt: now,
        position: index + 1,
        setType: plannedSet.setType,
        weightKg: null,
        reps: null,
        rir: null,
        isCompleted: false,
        // Copia, no referencia: el objetivo es el que estaba vigente hoy.
        target: { ...plannedSet.target },
        notes: null,
      });
    });

    position += 1;
  }

  return { header, exercises: builtExercises, sets: builtSets };
}
