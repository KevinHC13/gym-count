import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import type { ExerciseId, WorkoutId } from '@/domain/models';
import { makeFixedClock } from '@/adapters/memory';
import type { LocalStore } from '@/ports';
import { openGymDb, type GymDb } from './db';
import { makeDexieStore } from './store';

const BENCH = 'ex-bench' as ExerciseId;
const ROW = 'ex-row' as ExerciseId;

let db: GymDb;
let store: LocalStore;

beforeEach(async () => {
  db = await openGymDb(`u-${Math.random().toString(36).slice(2)}`);
  store = makeDexieStore(db, 'u1', makeFixedClock('2026-08-24T18:00:00.000Z'));
});

afterEach(async () => {
  db.close();
  await Dexie.delete(db.name);
});

/**
 * Siembra directa en Dexie: son cientos de filas y lo que se mide es la consulta, no la
 * escritura. La forma de las filas es la misma que produce el store.
 */
const seedSession = async (opts: {
  workoutId: string;
  exerciseId: ExerciseId;
  performedAt: string;
  status?: 'completed' | 'in_progress' | 'abandoned';
  sets: { position: number; weightKg: number; reps: number; setType?: 'warmup' | 'normal' }[];
}) => {
  const at = opts.performedAt;
  await db.workouts.put({
    id: opts.workoutId,
    userId: 'u1',
    routineId: null,
    routineName: 'Torso A',
    status: opts.status ?? 'completed',
    startedAt: at,
    endedAt: at,
    notes: null,
    createdAt: at,
    updatedAt: at,
    deletedAt: null,
    syncedAt: null,
  });
  const parentId = `we-${opts.workoutId}-${opts.exerciseId}`;
  await db.workoutExercises.put({
    id: parentId,
    userId: 'u1',
    workoutId: opts.workoutId,
    exerciseId: opts.exerciseId,
    exerciseName: 'Press de banca',
    groupName: opts.exerciseId === BENCH ? 'Pecho' : 'Espalda',
    loadType: 'external',
    isUnilateral: false,
    position: 1,
    supersetGroup: null,
    restSeconds: null,
    notes: null,
    createdAt: at,
    updatedAt: at,
    deletedAt: null,
    syncedAt: null,
  });
  await db.workoutSets.bulkPut(
    opts.sets.map((s) => ({
      id: `s-${parentId}-${s.position}`,
      userId: 'u1',
      workoutExerciseId: parentId,
      exerciseId: opts.exerciseId,
      performedAt: at,
      position: s.position,
      setType: s.setType ?? ('normal' as const),
      weightKg: s.weightKg,
      reps: s.reps,
      rir: null,
      isCompleted: true,
      targetRepsMin: null,
      targetRepsMax: null,
      targetWeightKg: null,
      notes: null,
      createdAt: at,
      updatedAt: at,
      deletedAt: null,
      syncedAt: null,
    })),
  );
};

describe('consultas de historial', () => {
  describe('lastSessionOf', () => {
    it('devuelve la sesión anterior completa, en orden', async () => {
      await seedSession({
        workoutId: 'w-1',
        exerciseId: BENCH,
        performedAt: '2026-08-10T18:00:00.000Z',
        sets: [
          { position: 1, weightKg: 80, reps: 8 },
          { position: 2, weightKg: 80, reps: 7 },
        ],
      });
      await seedSession({
        workoutId: 'w-2',
        exerciseId: BENCH,
        performedAt: '2026-08-17T18:00:00.000Z',
        sets: [
          { position: 1, weightKg: 85, reps: 6 },
          { position: 2, weightKg: 85, reps: 6 },
          { position: 3, weightKg: 85, reps: 5 },
        ],
      });

      const sets = await store.history.lastSessionOf(BENCH);

      expect(sets).toHaveLength(3);
      expect(sets.map((s) => s.position)).toEqual([1, 2, 3]);
      expect(sets.every((s) => s.weightKg === 85)).toBe(true);
    });

    it('excluye calentamientos', async () => {
      await seedSession({
        workoutId: 'w-1',
        exerciseId: BENCH,
        performedAt: '2026-08-17T18:00:00.000Z',
        sets: [
          { position: 1, weightKg: 40, reps: 10, setType: 'warmup' },
          { position: 2, weightKg: 85, reps: 6 },
        ],
      });

      const sets = await store.history.lastSessionOf(BENCH);

      expect(sets.map((s) => s.weightKg)).toEqual([85]);
    });

    it('excluye la sesión en curso', async () => {
      await seedSession({
        workoutId: 'w-1',
        exerciseId: BENCH,
        performedAt: '2026-08-17T18:00:00.000Z',
        sets: [{ position: 1, weightKg: 85, reps: 6 }],
      });
      await seedSession({
        workoutId: 'w-hoy',
        exerciseId: BENCH,
        performedAt: '2026-08-24T18:00:00.000Z',
        status: 'in_progress',
        sets: [{ position: 1, weightKg: 90, reps: 5 }],
      });

      const sets = await store.history.lastSessionOf(BENCH);

      expect(sets.map((s) => s.weightKg)).toEqual([85]);
    });

    it('excluye la sesión que se le pida', async () => {
      await seedSession({
        workoutId: 'w-1',
        exerciseId: BENCH,
        performedAt: '2026-08-17T18:00:00.000Z',
        sets: [{ position: 1, weightKg: 85, reps: 6 }],
      });
      await seedSession({
        workoutId: 'w-2',
        exerciseId: BENCH,
        performedAt: '2026-08-24T18:00:00.000Z',
        sets: [{ position: 1, weightKg: 90, reps: 5 }],
      });

      const sets = await store.history.lastSessionOf(BENCH, 'w-2' as WorkoutId);

      expect(sets.map((s) => s.weightKg)).toEqual([85]);
    });

    it('no mira el historial de otro ejercicio', async () => {
      await seedSession({
        workoutId: 'w-1',
        exerciseId: ROW,
        performedAt: '2026-08-17T18:00:00.000Z',
        sets: [{ position: 1, weightKg: 60, reps: 10 }],
      });

      expect(await store.history.lastSessionOf(BENCH)).toEqual([]);
    });

    it('con 200 sesiones sembradas responde en menos de 20 ms', async () => {
      for (let week = 0; week < 200; week += 1) {
        const day = String(week % 28).padStart(2, '0');
        await seedSession({
          workoutId: `w-${week}`,
          exerciseId: week % 2 === 0 ? BENCH : ROW,
          performedAt: `20${20 + Math.floor(week / 52)}-0${1 + (week % 9)}-${day || '01'}T18:00:00.000Z`,
          sets: [
            { position: 1, weightKg: 80 + week, reps: 8 },
            { position: 2, weightKg: 80 + week, reps: 7 },
            { position: 3, weightKg: 80 + week, reps: 6 },
          ],
        });
      }

      // Se toma la mejor de varias corridas: lo que se mide es el costo de la consulta,
      // no el ruido de una máquina ocupada corriendo el resto de la suite.
      let best = Infinity;
      let sets: Awaited<ReturnType<typeof store.history.lastSessionOf>> = [];
      for (let run = 0; run < 5; run += 1) {
        const started = performance.now();
        sets = await store.history.lastSessionOf(BENCH);
        best = Math.min(best, performance.now() - started);
      }

      expect(sets).toHaveLength(3);
      expect(best).toBeLessThan(20);
    });
  });

  describe('bestSetOf', () => {
    it('devuelve la mejor serie por e1RM de todo el historial', async () => {
      await seedSession({
        workoutId: 'w-1',
        exerciseId: BENCH,
        performedAt: '2026-08-10T18:00:00.000Z',
        sets: [{ position: 1, weightKg: 100, reps: 5 }], // e1RM 116.7
      });
      await seedSession({
        workoutId: 'w-2',
        exerciseId: BENCH,
        performedAt: '2026-08-17T18:00:00.000Z',
        sets: [{ position: 1, weightKg: 110, reps: 3 }], // e1RM 121
      });

      expect(await store.history.bestSetOf(BENCH)).toMatchObject({ weightKg: 110, reps: 3 });
    });

    it('devuelve null sin historial', async () => {
      expect(await store.history.bestSetOf(BENCH)).toBeNull();
    });
  });

  describe('setsSince', () => {
    it('trae solo lo posterior a la fecha, sin calentamientos', async () => {
      await seedSession({
        workoutId: 'w-1',
        exerciseId: BENCH,
        performedAt: '2026-07-01T18:00:00.000Z',
        sets: [{ position: 1, weightKg: 80, reps: 8 }],
      });
      await seedSession({
        workoutId: 'w-2',
        exerciseId: BENCH,
        performedAt: '2026-08-17T18:00:00.000Z',
        sets: [
          { position: 1, weightKg: 40, reps: 12, setType: 'warmup' },
          { position: 2, weightKg: 85, reps: 6 },
        ],
      });

      const sets = await store.history.setsSince(BENCH, '2026-08-01T00:00:00.000Z');

      expect(sets.map((s) => s.weightKg)).toEqual([85]);
    });
  });

  describe('effectiveSetsBetween', () => {
    it('cuenta series efectivas con el grupo congelado en la sesión', async () => {
      await seedSession({
        workoutId: 'w-1',
        exerciseId: BENCH,
        performedAt: '2026-08-17T18:00:00.000Z',
        sets: [
          { position: 1, weightKg: 40, reps: 12, setType: 'warmup' },
          { position: 2, weightKg: 85, reps: 6 },
        ],
      });
      await seedSession({
        workoutId: 'w-2',
        exerciseId: ROW,
        performedAt: '2026-08-18T18:00:00.000Z',
        sets: [{ position: 1, weightKg: 60, reps: 10 }],
      });
      await seedSession({
        workoutId: 'w-3',
        exerciseId: BENCH,
        performedAt: '2026-09-01T18:00:00.000Z',
        sets: [{ position: 1, weightKg: 90, reps: 5 }],
      });

      const rows = await store.history.effectiveSetsBetween(
        '2026-08-01T00:00:00.000Z',
        '2026-09-01T00:00:00.000Z',
      );

      expect(rows).toHaveLength(2);
      expect(rows.map((r) => r.groupName)).toEqual(['Pecho', 'Espalda']);
      expect(rows.map((r) => r.performedAt)).toEqual([
        '2026-08-17T18:00:00.000Z',
        '2026-08-18T18:00:00.000Z',
      ]);
    });
  });
});
