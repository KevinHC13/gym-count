import { describe, it, expect, vi } from 'vitest';
import { makeMemoryStore } from './store';
import { makeFixedClock, makeSeqIds } from './clock';
import type { ExerciseId, GroupId, SetId, WorkoutExerciseId, WorkoutId } from '@/domain/models';
import { aGroup, aLoggedSet, anExercise } from '@/testing/factories';

describe('makeMemoryStore', () => {
  it('escribe y lee un ejercicio', async () => {
    const store = makeMemoryStore();
    await store.exercises.put(anExercise({ name: 'Sentadilla' }));

    expect(await store.exercises.list()).toHaveLength(1);
    expect((await store.exercises.get('ex-1' as ExerciseId))?.name).toBe('Sentadilla');
  });

  it('notifica a quien mira watchAll al escribir', async () => {
    const store = makeMemoryStore();
    const seen: string[][] = [];
    const unsubscribe = store.exercises
      .watchAll()
      .subscribe((list) => seen.push(list.map((e) => e.name)));

    expect(seen).toEqual([[]]); // el valor actual llega al suscribirse

    await store.exercises.put(anExercise({ name: 'Press de banca' }));
    expect(seen.at(-1)).toEqual(['Press de banca']);

    await store.exercises.put(anExercise({ id: 'ex-2' as ExerciseId, name: 'Dominadas' }));
    expect(seen.at(-1)).toEqual(['Dominadas', 'Press de banca']); // orden alfabético

    unsubscribe();
    await store.exercises.put(anExercise({ id: 'ex-3' as ExerciseId, name: 'Fondos' }));
    expect(seen).toHaveLength(3);
  });

  it('esconde lo archivado salvo que se pida', async () => {
    const store = makeMemoryStore({ exercises: [anExercise()] });
    await store.exercises.archive('ex-1' as ExerciseId);

    expect(await store.exercises.list()).toEqual([]);
    expect(await store.exercises.list({ includeArchived: true })).toHaveLength(1);
  });

  it('reporta si un ejercicio tiene historial', async () => {
    const store = makeMemoryStore({
      exercises: [anExercise()],
      workoutSets: [aLoggedSet({ exerciseId: 'ex-1' as ExerciseId })],
    });

    expect(await store.exercises.hasHistory('ex-1' as ExerciseId)).toBe(true);
    expect(await store.exercises.hasHistory('ex-9' as ExerciseId)).toBe(false);
  });

  describe('transact', () => {
    it('confirma todas las escrituras juntas', async () => {
      const store = makeMemoryStore();
      const seen: number[] = [];
      store.exercises.watchAll().subscribe((list) => seen.push(list.length));

      await store.transact(async (r) => {
        await r.groups.put(aGroup());
        await r.exercises.put(anExercise({ id: 'ex-1' as ExerciseId }));
        await r.exercises.put(anExercise({ id: 'ex-2' as ExerciseId, name: 'Remo' }));
      });

      expect(await store.exercises.list()).toHaveLength(2);
      // Una sola notificación para toda la transacción, no una por escritura.
      expect(seen).toEqual([0, 2]);
    });

    it('revierte todo si la función lanza', async () => {
      const store = makeMemoryStore({ groups: [aGroup()] });
      const seen: number[] = [];
      store.exercises.watchAll().subscribe((list) => seen.push(list.length));

      const boom = store.transact(async (r) => {
        await r.exercises.put(anExercise());
        await r.groups.remove('grp-1' as GroupId);
        throw new Error('a mitad de la escritura');
      });

      await expect(boom).rejects.toThrow('a mitad de la escritura');
      expect(await store.exercises.list()).toEqual([]);
      expect(await store.groups.list()).toHaveLength(1);
      expect(seen).toEqual([0]); // nadie se enteró de un estado que no existió
    });

    it('deja leer dentro de la transacción lo que se acaba de escribir', async () => {
      const store = makeMemoryStore();

      const found = await store.transact(async (r) => {
        await r.exercises.put(anExercise({ name: 'Prensa' }));
        return r.exercises.get('ex-1' as ExerciseId);
      });

      expect(found?.name).toBe('Prensa');
    });

    it('reutiliza la transacción abierta en vez de anidar otra', async () => {
      const store = makeMemoryStore();

      const boom = store.transact(async (r) => {
        await r.exercises.put(anExercise());
        await store.transact(async (inner) => {
          await inner.exercises.put(anExercise({ id: 'ex-2' as ExerciseId, name: 'Remo' }));
        });
        throw new Error('la interna tampoco se confirma sola');
      });

      await expect(boom).rejects.toThrow();
      expect(await store.exercises.list()).toEqual([]);
    });

    it('devuelve el valor de la función', async () => {
      const store = makeMemoryStore();
      await expect(store.transact(() => Promise.resolve(42))).resolves.toBe(42);
    });
  });

  it('wipe deja la base vacía y con la configuración por omisión', async () => {
    const store = makeMemoryStore({
      exercises: [anExercise()],
      settings: { unit: 'lb', seedVersion: 3 },
    });

    await store.wipe();

    expect(await store.exercises.list()).toEqual([]);
    expect(await store.settings.get()).toMatchObject({ unit: 'kg', seedVersion: 0 });
  });

  it('watchActive sigue la sesión en curso', async () => {
    const store = makeMemoryStore();
    const seen: (string | null)[] = [];
    store.workouts.watchActive().subscribe((w) => seen.push(w?.header.id ?? null));

    await store.workouts.putHeader({
      id: 'w-1' as WorkoutId,
      routineId: null,
      routineName: null,
      status: 'in_progress',
      startedAt: '2026-08-24T18:00:00.000Z',
      endedAt: null,
      notes: null,
    });
    expect(seen.at(-1)).toBe('w-1');

    await store.workouts.putHeader({
      id: 'w-1' as WorkoutId,
      routineId: null,
      routineName: null,
      status: 'completed',
      startedAt: '2026-08-24T18:00:00.000Z',
      endedAt: '2026-08-24T19:00:00.000Z',
      notes: null,
    });
    expect(seen.at(-1)).toBeNull();
  });

  it('deleteExercise arrastra las series de ese ejercicio en la sesión', async () => {
    const store = makeMemoryStore({
      workoutSets: [
        aLoggedSet({ id: 's-1' as SetId, workoutExerciseId: 'we-1' as WorkoutExerciseId }),
        aLoggedSet({ id: 's-2' as SetId, workoutExerciseId: 'we-2' as WorkoutExerciseId }),
      ],
    });

    await store.workouts.deleteExercise('we-1' as WorkoutExerciseId);

    const remaining = await store.history.setsSince('ex-1' as ExerciseId, '2000-01-01T00:00:00Z');
    expect(remaining.map((s) => s.id)).toEqual(['s-2']);
  });
});

describe('makeFixedClock', () => {
  it('no avanza solo', () => {
    const clock = makeFixedClock('2026-08-24T18:00:00.000Z');
    expect(clock.now()).toBe('2026-08-24T18:00:00.000Z');
    expect(clock.now()).toBe('2026-08-24T18:00:00.000Z');
  });

  it('avanza cuando el test lo pide', () => {
    const clock = makeFixedClock('2026-08-24T18:00:00.000Z');
    clock.advance(90_000);
    expect(clock.now()).toBe('2026-08-24T18:01:30.000Z');
    clock.set('2027-01-01T00:00:00.000Z');
    expect(clock.now()).toBe('2027-01-01T00:00:00.000Z');
  });
});

describe('makeSeqIds', () => {
  it('genera ids consecutivos y con prefijo', () => {
    const ids = makeSeqIds('w');
    expect(ids.newId()).toBe('w-1');
    expect(ids.newId()).toBe('w-2');
  });
});

describe('emitter', () => {
  it('no deja suscriptores colgados al cancelar dentro de una notificación', async () => {
    const store = makeMemoryStore();
    const next = vi.fn();
    const unsubscribe = store.exercises.watchAll().subscribe(next);
    unsubscribe();

    await store.exercises.put(anExercise());
    expect(next).toHaveBeenCalledTimes(1);
  });
});
