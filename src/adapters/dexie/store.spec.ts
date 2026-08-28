import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import type { ExerciseId, GroupId, SetId, WorkoutExerciseId, WorkoutId } from '@/domain/models';
import { makeFixedClock } from '@/adapters/memory';
import type { LocalStore } from '@/ports';
import { aGroup, aLoggedSet, anExercise } from '@/testing/factories';
import { openGymDb, type GymDb } from './db';
import { makeDexieStore } from './store';

const NOW = '2026-08-24T18:00:00.000Z';
let db: GymDb;
let store: LocalStore;

beforeEach(async () => {
  db = await openGymDb(`u-${Math.random().toString(36).slice(2)}`);
  store = makeDexieStore(db, 'u1', makeFixedClock(NOW));
});

afterEach(async () => {
  db.close();
  await Dexie.delete(db.name);
});

describe('makeDexieStore', () => {
  it('escribe el dato y su operación de outbox en la misma transacción', async () => {
    await store.exercises.put(anExercise({ name: 'Sentadilla' }));

    expect(await db.exercises.count()).toBe(1);
    expect(await db.outbox.count()).toBe(1);
    const [op] = await db.outbox.toArray();
    expect(op).toMatchObject({ entity: 'exercises', entityId: 'ex-1', op: 'upsert' });
  });

  it('el payload va en formato remoto, sin la marca local', async () => {
    await store.workouts.putSets([
      aLoggedSet({ weightKg: 82.5, reps: 7, target: { repsMin: 6, repsMax: 8, weightKg: 80 } }),
    ]);

    const [op] = await db.outbox.toArray();
    expect(op!.payload).toMatchObject({
      workout_exercise_id: 'we-1',
      exercise_id: 'ex-1',
      performed_at: '2026-08-24T18:00:00.000Z',
      weight: 82.5,
      reps: 7,
      is_completed: true,
      target_reps_min: 6,
      target_weight: 80,
      user_id: 'u1',
    });
    expect(op!.payload).not.toHaveProperty('syncedAt');
    expect(op!.payload).not.toHaveProperty('synced_at');
  });

  it('una transacción abortada no deja operaciones huérfanas en el outbox', async () => {
    const boom = store.transact(async (r) => {
      await r.groups.put(aGroup());
      await r.exercises.put(anExercise());
      await r.workouts.putSets([aLoggedSet()]);
      throw new Error('a mitad de la escritura');
    });

    await expect(boom).rejects.toThrow('a mitad de la escritura');
    expect(await db.exercises.count()).toBe(0);
    expect(await db.exerciseGroups.count()).toBe(0);
    expect(await db.workoutSets.count()).toBe(0);
    // Lo que importa: tampoco quedó nada por subir de un estado que nunca existió.
    expect(await db.outbox.count()).toBe(0);
  });

  it('escribe una sesión entera en una sola transacción', async () => {
    await store.transact(async (r) => {
      await r.workouts.putHeader({
        id: 'w-1' as WorkoutId,
        routineId: null,
        routineName: null,
        status: 'in_progress',
        startedAt: NOW,
        endedAt: null,
        notes: null,
      });
      await r.workouts.putExercises([
        {
          id: 'we-1' as WorkoutExerciseId,
          workoutId: 'w-1' as WorkoutId,
          exerciseId: 'ex-1' as ExerciseId,
          exerciseName: 'Press de banca',
          groupName: 'Pecho',
          loadType: 'external',
          isUnilateral: false,
          position: 1,
          supersetGroup: null,
          restSeconds: 180,
          notes: null,
        },
      ]);
      await r.workouts.putSets([
        aLoggedSet({ id: 's-1' as SetId, position: 1 }),
        aLoggedSet({ id: 's-2' as SetId, position: 2 }),
      ]);
    });

    expect(await db.workouts.count()).toBe(1);
    expect(await db.workoutExercises.count()).toBe(1);
    expect(await db.workoutSets.count()).toBe(2);
    expect(await db.outbox.count()).toBe(4);
  });

  it('borrar deja tombstone y encola el borrado', async () => {
    await store.exercises.put(anExercise());
    await db.outbox.clear();

    await store.exercises.remove('ex-1' as ExerciseId);

    const row = await db.exercises.get('ex-1');
    expect(row?.deletedAt).toBe(NOW);
    expect(await store.exercises.get('ex-1' as ExerciseId)).toBeNull();
    expect(await store.exercises.list()).toEqual([]);
    // La fila nunca subió, así que la operación se anula sola. Ver documento 03 §2.2.
    expect(await db.outbox.count()).toBe(0);
  });

  it('archivar escribe archivedAt y lo presenta como booleano', async () => {
    await store.exercises.put(anExercise());

    await store.exercises.archive('ex-1' as ExerciseId);

    expect((await db.exercises.get('ex-1'))?.archivedAt).toBe(NOW);
    expect(await store.exercises.get('ex-1' as ExerciseId)).toMatchObject({ isArchived: true });
  });

  it('conserva createdAt y seedKey al reescribir la fila', async () => {
    await db.exercises.put({
      id: 'ex-semilla',
      userId: 'u1',
      groupId: 'grp-1',
      name: 'Dominadas',
      loadType: 'bodyweight',
      isUnilateral: false,
      defaultRestSeconds: 180,
      notes: null,
      seedKey: 'pull-up',
      archivedAt: null,
      createdAt: '2020-01-01T00:00:00.000Z',
      updatedAt: '2020-01-01T00:00:00.000Z',
      deletedAt: null,
      syncedAt: '2020-01-02T00:00:00.000Z',
    });

    await store.exercises.put({
      id: 'ex-semilla' as ExerciseId,
      groupId: 'grp-1' as GroupId,
      name: 'Pull ups',
      loadType: 'bodyweight',
      isUnilateral: false,
      defaultRestSeconds: 180,
      notes: null,
      isArchived: false,
    });

    const row = await db.exercises.get('ex-semilla');
    expect(row).toMatchObject({
      name: 'Pull ups',
      seedKey: 'pull-up',
      createdAt: '2020-01-01T00:00:00.000Z',
      updatedAt: NOW,
      syncedAt: '2020-01-02T00:00:00.000Z',
    });
  });

  it('wipe vacía los datos pero conserva la identidad', async () => {
    await db.identity.put({ key: 'current', userId: 'u1', email: 'a@b.c' });
    await store.exercises.put(anExercise());

    await store.wipe();

    expect(await db.exercises.count()).toBe(0);
    expect(await db.outbox.count()).toBe(0);
    expect(await db.identity.count()).toBe(1);
  });
});
