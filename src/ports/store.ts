import type {
  BodyWeight,
  EffectiveSetRow,
  Exercise,
  ExerciseGroup,
  ExerciseId,
  GroupId,
  LoggedSet,
  Routine,
  RoutineId,
  RoutineWithChildren,
  SetId,
  Settings,
  Workout,
  WorkoutExercise,
  WorkoutExerciseId,
  WorkoutId,
  WorkoutSummary,
  WorkoutWithChildren,
} from '@/domain/models';
import type { Watchable } from './watchable';

export interface GroupRepo {
  list(opts?: { includeArchived?: boolean }): Promise<ExerciseGroup[]>;
  get(id: GroupId): Promise<ExerciseGroup | null>;
  put(group: ExerciseGroup): Promise<void>;
  archive(id: GroupId): Promise<void>;
  /** Borrado lógico. Solo procede si el grupo no tiene ejercicios. */
  remove(id: GroupId): Promise<void>;
  hasExercises(id: GroupId): Promise<boolean>;
  watchAll(): Watchable<ExerciseGroup[]>;
}

export interface ExerciseRepo {
  list(opts?: { includeArchived?: boolean }): Promise<Exercise[]>;
  get(id: ExerciseId): Promise<Exercise | null>;
  put(exercise: Exercise): Promise<void>;
  archive(id: ExerciseId): Promise<void>;
  /** Borrado lógico. Solo procede si el ejercicio nunca se usó. */
  remove(id: ExerciseId): Promise<void>;
  hasHistory(id: ExerciseId): Promise<boolean>;
  watchAll(): Watchable<Exercise[]>;
}

export interface RoutineRepo {
  list(opts?: { includeArchived?: boolean }): Promise<Routine[]>;
  getFull(id: RoutineId): Promise<RoutineWithChildren | null>;
  /** Reemplaza la rutina y sus hijos: lo que no venga en el argumento se borra. */
  putFull(routine: RoutineWithChildren): Promise<void>;
  archive(id: RoutineId): Promise<void>;
  watchAll(): Watchable<Routine[]>;
}

export interface WorkoutRepo {
  getActive(): Promise<WorkoutWithChildren | null>;
  getFull(id: WorkoutId): Promise<WorkoutWithChildren | null>;
  listRecent(limit: number): Promise<WorkoutSummary[]>;
  putHeader(workout: Workout): Promise<void>;
  putExercises(items: WorkoutExercise[]): Promise<void>;
  putSets(sets: LoggedSet[]): Promise<void>;
  deleteExercise(id: WorkoutExerciseId): Promise<void>;
  deleteSet(id: SetId): Promise<void>;
  watchActive(): Watchable<WorkoutWithChildren | null>;
  watchRecent(limit: number): Watchable<WorkoutSummary[]>;
}

export interface HistoryRepo {
  /** Series efectivas de la última sesión completa del ejercicio, en orden. */
  lastSessionOf(exerciseId: ExerciseId, excludeWorkoutId?: WorkoutId): Promise<LoggedSet[]>;
  bestSetOf(exerciseId: ExerciseId): Promise<LoggedSet | null>;
  setsSince(exerciseId: ExerciseId, fromIso: string): Promise<LoggedSet[]>;
  effectiveSetsBetween(fromIso: string, toIso: string): Promise<EffectiveSetRow[]>;
}

export interface SettingsRepo {
  get(): Promise<Settings>;
  put(settings: Settings): Promise<void>;
  watch(): Watchable<Settings>;
}

export interface BodyWeightRepo {
  /** Medición más cercana a la fecha dada; alimenta el e1RM de peso corporal. */
  nearest(dateIso: string): Promise<BodyWeight | null>;
  list(): Promise<BodyWeight[]>;
  put(entry: BodyWeight): Promise<void>;
}

/** Tablas del catálogo que pueden venir de la semilla. */
export type SeedEntity = 'exerciseGroups' | 'exercises';

/**
 * Acceso al `seedKey`, que es metadato de persistencia y por eso no está en los modelos
 * de dominio. Existe solo para que `applySeed` pueda saber qué falta sin comparar por
 * nombre: el usuario puede renombrar "Dominadas" y la semilla no debe reinsertarlo.
 * Ver documento 01 §8.
 */
export interface SeedRepo {
  /** `seedKey` → id de la fila, incluidas las archivadas. */
  seedIds(entity: SeedEntity): Promise<Map<string, string>>;
  putGroup(group: ExerciseGroup, seedKey: string): Promise<void>;
  putExercise(exercise: Exercise, seedKey: string): Promise<void>;
}

export interface Repos {
  groups: GroupRepo;
  exercises: ExerciseRepo;
  routines: RoutineRepo;
  workouts: WorkoutRepo;
  history: HistoryRepo;
  settings: SettingsRepo;
  bodyWeights: BodyWeightRepo;
  seed: SeedRepo;
}

/**
 * Almacén local: inmediato, siempre disponible, no falla por red. No comparte
 * interfaz con el gateway remoto a propósito. Ver documento 02 §1.
 */
export interface LocalStore extends Repos {
  /**
   * Obligatorio para escrituras multi-tabla. Iniciar una sesión escribe workout,
   * ejercicios, series y outbox: si eso no es atómico, cerrar la app a media escritura
   * deja una sesión sin series o series que nunca se sincronizan.
   */
  transact<T>(fn: (repos: Repos) => Promise<T>): Promise<T>;
  wipe(): Promise<void>;
}
