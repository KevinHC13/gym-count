import Dexie, { type Table } from 'dexie';
import type {
  BodyWeightRecord,
  ExerciseGroupRecord,
  ExerciseRecord,
  IdentityRecord,
  OutboxRecord,
  RoutineExerciseRecord,
  RoutineRecord,
  RoutineSetRecord,
  SettingsRecord,
  SyncMetaRecord,
  WorkoutExerciseRecord,
  WorkoutRecord,
  WorkoutSetRecord,
} from './records';

/**
 * Una base por usuario: `gym_<userId>`. Así es imposible que una consulta filtre filas
 * de otra persona por olvidar un `where('userId')`, y borrar la cuenta del dispositivo
 * es eliminar la base entera. Ver documento 03 §1.7.
 */
export class GymDb extends Dexie {
  identity!: Table<IdentityRecord, string>;
  settings!: Table<SettingsRecord, string>;
  exerciseGroups!: Table<ExerciseGroupRecord, string>;
  exercises!: Table<ExerciseRecord, string>;
  routines!: Table<RoutineRecord, string>;
  routineExercises!: Table<RoutineExerciseRecord, string>;
  routineSets!: Table<RoutineSetRecord, string>;
  workouts!: Table<WorkoutRecord, string>;
  workoutExercises!: Table<WorkoutExerciseRecord, string>;
  workoutSets!: Table<WorkoutSetRecord, string>;
  bodyWeights!: Table<BodyWeightRecord, string>;
  outbox!: Table<OutboxRecord, number>;
  syncMeta!: Table<SyncMetaRecord, string>;

  constructor(userId: string) {
    super(databaseName(userId));

    // Esquema del documento 01 §7. Sin `userId` en los índices: la base ya es por
    // usuario. `updatedAt` indexado en cada tabla alimenta el push.
    this.version(1).stores({
      identity: 'key',
      settings: 'userId',
      exerciseGroups: 'id, sortOrder, updatedAt',
      exercises: 'id, groupId, name, updatedAt',
      routines: 'id, sortOrder, updatedAt',
      routineExercises: 'id, routineId, [routineId+position], exerciseId, updatedAt',
      routineSets: 'id, routineExerciseId, [routineExerciseId+position], updatedAt',
      workouts: 'id, status, startedAt, updatedAt',
      workoutExercises: 'id, workoutId, [workoutId+position], exerciseId, updatedAt',
      workoutSets:
        'id, workoutExerciseId, [workoutExerciseId+position], [exerciseId+performedAt], updatedAt',
      bodyWeights: 'id, measuredOn, updatedAt',
      outbox: '++seq, [entity+entityId], status, createdAt',
      syncMeta: 'key',
    });
  }
}

export const databaseName = (userId: string): string => `gym_${userId}`;

/** Abre (y migra) la base del usuario. Se llama en la raíz de composición al arrancar. */
export async function openGymDb(userId: string): Promise<GymDb> {
  const db = new GymDb(userId);
  await db.open();
  return db;
}

/** Borra la base entera del dispositivo. Es "cerrar sesión y borrar los datos". */
export async function deleteGymDb(userId: string): Promise<void> {
  await Dexie.delete(databaseName(userId));
}
