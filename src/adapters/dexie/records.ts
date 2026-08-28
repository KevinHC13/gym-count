import type { LoadType, SetType, Unit, WorkoutStatus } from '@/domain/models';
import type { OutboxStatus, TableName } from '@/ports';

/**
 * Filas de Dexie. Llevan lo que los modelos de dominio no llevan: `userId` (lo necesita
 * RLS al hacer push), `createdAt`/`updatedAt` (LWW), `deletedAt` (borrado lógico),
 * `archivedAt` y `seedKey`. La traducción vive en `mappers.ts`. Ver documento 01 §7.1.
 */
export interface BaseRecord {
  id: string;
  userId: string;
  createdAt: string;
  updatedAt: string;
  /** Tombstone. Las consultas filtran por `deletedAt === null`; la purga física es
   * aparte. Ver documento 01 §6. */
  deletedAt: string | null;
  /**
   * Cuándo subió esta fila por última vez, o null si nunca. Es local: no viaja en el
   * payload ni existe en Postgres. Sin este dato, el outbox no puede distinguir "creé
   * esto y lo borré antes de sincronizar" (se anula) de "esto ya existe en el servidor
   * y lo borré" (tiene que viajar el delete). Ver documento 03 §2.2.
   */
  syncedAt: string | null;
}

export interface ExerciseGroupRecord extends BaseRecord {
  name: string;
  seedKey: string | null;
  sortOrder: number;
  /** Archivado no es borrado: no se ofrece al armar rutinas, el historial sigue válido. */
  archivedAt: string | null;
}

export interface ExerciseRecord extends BaseRecord {
  groupId: string;
  name: string;
  loadType: LoadType;
  isUnilateral: boolean;
  defaultRestSeconds: number | null;
  notes: string | null;
  seedKey: string | null;
  archivedAt: string | null;
}

export interface RoutineRecord extends BaseRecord {
  name: string;
  notes: string | null;
  sortOrder: number;
  archivedAt: string | null;
}

export interface RoutineExerciseRecord extends BaseRecord {
  routineId: string;
  exerciseId: string;
  position: number;
  supersetGroup: number | null;
  restSeconds: number | null;
  notes: string | null;
}

export interface RoutineSetRecord extends BaseRecord {
  routineExerciseId: string;
  position: number;
  setType: SetType;
  targetRepsMin: number | null;
  targetRepsMax: number | null;
  targetWeightKg: number | null;
  targetRir: number | null;
}

export interface WorkoutRecord extends BaseRecord {
  routineId: string | null;
  routineName: string | null;
  status: WorkoutStatus;
  startedAt: string;
  endedAt: string | null;
  notes: string | null;
}

export interface WorkoutExerciseRecord extends BaseRecord {
  workoutId: string;
  exerciseId: string;
  exerciseName: string;
  groupName: string;
  loadType: LoadType;
  isUnilateral: boolean;
  position: number;
  supersetGroup: number | null;
  restSeconds: number | null;
  notes: string | null;
}

export interface WorkoutSetRecord extends BaseRecord {
  workoutExerciseId: string;
  /** Denormalizado a propósito: IndexedDB no tiene joins y `[exerciseId+performedAt]`
   * es el índice que sostiene toda la app. Ver documento 01 §4.1. */
  exerciseId: string;
  performedAt: string;
  position: number;
  setType: SetType;
  weightKg: number | null;
  reps: number | null;
  rir: number | null;
  /** IndexedDB no indexa booleanos; este campo no está indexado y se filtra en memoria. */
  isCompleted: boolean;
  targetRepsMin: number | null;
  targetRepsMax: number | null;
  targetWeightKg: number | null;
  notes: string | null;
}

export interface BodyWeightRecord extends BaseRecord {
  /** Fecha civil `YYYY-MM-DD`, sin hora. */
  measuredOn: string;
  weightKg: number;
}

/** La configuración no se borra: vive mientras viva el usuario. Sin `deletedAt`. */
export interface SettingsRecord {
  userId: string;
  unit: Unit;
  weightIncrementKg: number;
  barWeightKg: number;
  availablePlatesKg: number[];
  defaultRestSeconds: number;
  timerSound: boolean;
  timezone: string;
  seedVersion: number;
  createdAt: string;
  updatedAt: string;
}

export interface OutboxRecord {
  /** `++seq` autoincremental: el orden de aplicación importa, así que no es UUID. */
  seq?: number;
  entity: TableName;
  entityId: string;
  op: 'upsert' | 'delete';
  payload: Record<string, unknown>;
  payloadVersion: number;
  createdAt: string;
  attempts: number;
  status: OutboxStatus;
  wasSynced: boolean;
  lastError?: string;
}

/** `syncMeta` guarda cursores (`pull:workoutSets`) y marcas de tiempo. */
export interface SyncMetaRecord {
  key: string;
  value: unknown;
}

/** Una sola fila, con `key = 'current'`. */
export interface IdentityRecord {
  key: 'current';
  userId: string;
  email: string;
}
