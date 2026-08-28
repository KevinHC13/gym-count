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

/** Estado completo del almacén en memoria. Las entidades se tratan como inmutables:
 * escribir es reemplazar el objeto entero, nunca mutarlo. */
export interface Snapshot {
  groups: Map<GroupId, ExerciseGroup>;
  exercises: Map<ExerciseId, Exercise>;
  routines: Map<RoutineId, Routine>;
  routineExercises: Map<RoutineExerciseId, RoutineExercise>;
  routineSets: Map<RoutineSetId, PlannedSet>;
  workouts: Map<WorkoutId, Workout>;
  workoutExercises: Map<WorkoutExerciseId, WorkoutExercise>;
  workoutSets: Map<SetId, LoggedSet>;
  bodyWeights: Map<BodyWeightId, BodyWeight>;
  settings: Settings;
  /** `seedKey` → id, por tabla. Es metadato de persistencia, igual que en Dexie. */
  seedKeys: { exerciseGroups: Map<string, string>; exercises: Map<string, string> };
}

/** Valores por omisión del documento 01 §3.1. */
export const defaultSettings = (): Settings => ({
  unit: 'kg',
  weightIncrementKg: 2.5,
  barWeightKg: 20,
  availablePlatesKg: [25, 20, 15, 10, 5, 2.5, 1.25],
  defaultRestSeconds: 120,
  timerSound: true,
  timezone: 'America/Monterrey',
  seedVersion: 0,
});

const indexById = <K extends string, V extends { id: K }>(items?: V[]): Map<K, V> =>
  new Map((items ?? []).map((item) => [item.id, item]));

export interface SeedData {
  groups?: ExerciseGroup[];
  exercises?: Exercise[];
  routines?: Routine[];
  routineExercises?: RoutineExercise[];
  routineSets?: PlannedSet[];
  workouts?: Workout[];
  workoutExercises?: WorkoutExercise[];
  workoutSets?: LoggedSet[];
  bodyWeights?: BodyWeight[];
  settings?: Partial<Settings>;
}

export const makeSnapshot = (seed: SeedData = {}): Snapshot => ({
  groups: indexById(seed.groups),
  exercises: indexById(seed.exercises),
  routines: indexById(seed.routines),
  routineExercises: indexById(seed.routineExercises),
  routineSets: indexById(seed.routineSets),
  workouts: indexById(seed.workouts),
  workoutExercises: indexById(seed.workoutExercises),
  workoutSets: indexById(seed.workoutSets),
  bodyWeights: indexById(seed.bodyWeights),
  settings: { ...defaultSettings(), ...seed.settings },
  seedKeys: { exerciseGroups: new Map(), exercises: new Map() },
});

/** Copia superficial: alcanza porque las entidades no se mutan en el lugar. Es lo que
 * permite descartar una transacción fallida sin rastro. */
export const cloneSnapshot = (s: Snapshot): Snapshot => ({
  groups: new Map(s.groups),
  exercises: new Map(s.exercises),
  routines: new Map(s.routines),
  routineExercises: new Map(s.routineExercises),
  routineSets: new Map(s.routineSets),
  workouts: new Map(s.workouts),
  workoutExercises: new Map(s.workoutExercises),
  workoutSets: new Map(s.workoutSets),
  bodyWeights: new Map(s.bodyWeights),
  settings: s.settings,
  seedKeys: {
    exerciseGroups: new Map(s.seedKeys.exerciseGroups),
    exercises: new Map(s.seedKeys.exercises),
  },
});
