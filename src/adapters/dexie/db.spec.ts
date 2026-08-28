import { describe, it, expect, afterEach } from 'vitest';
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { databaseName, deleteGymDb, openGymDb, type GymDb } from './db';

const opened: GymDb[] = [];

const open = async (userId: string) => {
  const db = await openGymDb(userId);
  opened.push(db);
  return db;
};

afterEach(async () => {
  while (opened.length > 0) {
    const db = opened.pop()!;
    db.close();
    await Dexie.delete(db.name);
  }
});

describe('openGymDb', () => {
  it('nombra la base por usuario', async () => {
    const db = await open('u1');
    expect(db.name).toBe('gym_u1');
    expect(databaseName('u2')).toBe('gym_u2');
  });

  it('dos usuarios abren dos bases distintas y aisladas', async () => {
    const a = await open('u1');
    const b = await open('u2');

    await a.exercises.put({
      id: 'ex-1',
      userId: 'u1',
      groupId: 'g-1',
      name: 'Press de banca',
      loadType: 'external',
      isUnilateral: false,
      defaultRestSeconds: null,
      notes: null,
      seedKey: null,
      archivedAt: null,
      createdAt: '2026-08-24T18:00:00.000Z',
      updatedAt: '2026-08-24T18:00:00.000Z',
      deletedAt: null,
      syncedAt: null,
    });

    expect(await a.exercises.count()).toBe(1);
    expect(await b.exercises.count()).toBe(0);
  });

  it('declara las trece tablas del documento 01', async () => {
    const db = await open('u1');

    expect(db.tables.map((t) => t.name).sort()).toEqual(
      [
        'bodyWeights',
        'exerciseGroups',
        'exercises',
        'identity',
        'outbox',
        'routineExercises',
        'routineSets',
        'routines',
        'settings',
        'syncMeta',
        'workoutExercises',
        'workouts',
        'workoutSets',
      ].sort(),
    );
  });

  it('declara los índices que sostienen las consultas de la app', async () => {
    const db = await open('u1');
    const indexesOf = (table: string) =>
      db
        .table(table)
        .schema.indexes.map((i) => i.name)
        .sort();

    // El índice que sostiene la referencia del entrenamiento anterior y las gráficas.
    expect(indexesOf('workoutSets')).toContain('[exerciseId+performedAt]');
    expect(indexesOf('workoutSets')).toContain('[workoutExerciseId+position]');
    expect(indexesOf('workoutExercises')).toContain('[workoutId+position]');
    expect(indexesOf('routineExercises')).toContain('[routineId+position]');
    expect(indexesOf('routineSets')).toContain('[routineExerciseId+position]');
    // `updatedAt` alimenta el push: todo lo modificado después del último sync.
    for (const table of [
      'exerciseGroups',
      'exercises',
      'routines',
      'routineExercises',
      'routineSets',
      'workouts',
      'workoutExercises',
      'workoutSets',
      'bodyWeights',
    ]) {
      expect(indexesOf(table)).toContain('updatedAt');
    }
    // El outbox coalesce por [entity+entityId] y se aplica en orden de `seq`.
    expect(indexesOf('outbox')).toContain('[entity+entityId]');
    expect(db.outbox.schema.primKey.auto).toBe(true);
  });

  it('las llaves primarias son las del esquema', async () => {
    const db = await open('u1');
    expect(db.identity.schema.primKey.keyPath).toBe('key');
    expect(db.settings.schema.primKey.keyPath).toBe('userId');
    expect(db.exercises.schema.primKey.keyPath).toBe('id');
    expect(db.outbox.schema.primKey.keyPath).toBe('seq');
  });

  it('deleteGymDb borra la base entera', async () => {
    const db = await openGymDb('u-borrado');
    await db.syncMeta.put({ key: 'pull:workoutSets', value: { updatedAt: 'x', id: 'y' } });
    db.close();

    await deleteGymDb('u-borrado');

    expect(await Dexie.exists('gym_u-borrado')).toBe(false);
  });
});
