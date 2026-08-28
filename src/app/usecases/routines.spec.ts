import { describe, it, expect, afterEach } from 'vitest';
import type {
  RoutineExerciseId,
  RoutineId,
  RoutineSetId,
  RoutineWithChildren,
} from '@/domain/models';
import { makeSeqIds } from '@/adapters/memory';
import type { LocalStore } from '@/ports';
import { storeCases, type SeedData } from '@/testing/stores';
import { aPlannedSet, aRoutine, aRoutineExercise, aTarget } from '@/testing/factories';
import { makeCreateRoutine } from './createRoutine';
import { makeDuplicateRoutine } from './duplicateRoutine';
import { makeUpdateRoutine } from './updateRoutine';

/** Rutina sembrada: 2 ejercicios, 3 series en el primero y 1 en el segundo. */
const seededRoutine = (): SeedData => ({
  routines: [aRoutine({ name: 'Torso A' })],
  routineExercises: [
    aRoutineExercise({ id: 'rtex-1' as RoutineExerciseId, position: 1 }),
    aRoutineExercise({ id: 'rtex-2' as RoutineExerciseId, position: 2, restSeconds: 90 }),
  ],
  routineSets: [
    aPlannedSet({
      id: 'rts-1' as RoutineSetId,
      routineExerciseId: 'rtex-1' as RoutineExerciseId,
      position: 1,
    }),
    aPlannedSet({
      id: 'rts-2' as RoutineSetId,
      routineExerciseId: 'rtex-1' as RoutineExerciseId,
      position: 2,
    }),
    aPlannedSet({
      id: 'rts-3' as RoutineSetId,
      routineExerciseId: 'rtex-1' as RoutineExerciseId,
      position: 3,
    }),
    aPlannedSet({
      id: 'rts-4' as RoutineSetId,
      routineExerciseId: 'rtex-2' as RoutineExerciseId,
      position: 1,
    }),
  ],
});

describe.each(storeCases)('rutinas sobre $name', (storeCase) => {
  let store: LocalStore;

  const setup = async (seed?: SeedData) => {
    store = await storeCase.make(seed);
    return store;
  };

  afterEach(async () => {
    await storeCase.dispose?.(store);
  });

  describe('createRoutine', () => {
    it('crea la rutina vacía al final del orden', async () => {
      const store = await setup({ routines: [aRoutine({ sortOrder: 30 })] });
      const createRoutine = makeCreateRoutine(store, makeSeqIds('rt'));

      const id = await createRoutine({ name: '  Pierna  ' });

      const created = await store.routines.getFull(id);
      expect(created?.header).toMatchObject({ name: 'Pierna', sortOrder: 40, isArchived: false });
      expect(created?.exercises).toEqual([]);
      expect(created?.sets).toEqual([]);
    });
  });

  describe('updateRoutine', () => {
    it('reemplaza los hijos: lo que no viene, deja de existir', async () => {
      const store = await setup(seededRoutine());
      const updateRoutine = makeUpdateRoutine(store);
      const current = (await store.routines.getFull('rt-1' as RoutineId))!;

      await updateRoutine({
        header: { ...current.header, name: 'Torso A pesado' },
        exercises: [current.exercises[0]!],
        sets: current.sets.filter((s) => s.routineExerciseId === 'rtex-1'),
      });

      const updated = (await store.routines.getFull('rt-1' as RoutineId))!;
      expect(updated.header.name).toBe('Torso A pesado');
      expect(updated.exercises).toHaveLength(1);
      expect(updated.sets).toHaveLength(3);
    });

    it('renumera posiciones contiguas desde 1 tras reordenar', async () => {
      const store = await setup(seededRoutine());
      const updateRoutine = makeUpdateRoutine(store);
      const current = (await store.routines.getFull('rt-1' as RoutineId))!;

      // La interfaz arrastra el segundo ejercicio arriba: llegan posiciones sueltas.
      await updateRoutine({
        ...current,
        exercises: [
          { ...current.exercises[1]!, position: 7 },
          { ...current.exercises[0]!, position: 12 },
        ],
      });

      const updated = (await store.routines.getFull('rt-1' as RoutineId))!;
      expect(updated.exercises.map((e) => [e.id, e.position])).toEqual([
        ['rtex-2', 1],
        ['rtex-1', 2],
      ]);
      expect(
        updated.sets.filter((s) => s.routineExerciseId === 'rtex-1').map((s) => s.position),
      ).toEqual([1, 2, 3]);
    });

    it('guarda objetivos por serie', async () => {
      const store = await setup(seededRoutine());
      const updateRoutine = makeUpdateRoutine(store);
      const current = (await store.routines.getFull('rt-1' as RoutineId))!;

      await updateRoutine({
        ...current,
        sets: current.sets.map((set) =>
          set.id === 'rts-1'
            ? { ...set, target: aTarget({ repsMin: 3, repsMax: 5, weightKg: 100 }) }
            : set,
        ),
      });

      const updated = (await store.routines.getFull('rt-1' as RoutineId))!;
      expect(updated.sets.find((s) => s.id === 'rts-1')?.target).toEqual({
        repsMin: 3,
        repsMax: 5,
        weightKg: 100,
      });
    });

    it('lanza RUTINA_NO_ENCONTRADA si la rutina no existe', async () => {
      const store = await setup();
      const routine: RoutineWithChildren = {
        header: aRoutine({ id: 'rt-fantasma' as RoutineId }),
        exercises: [],
        sets: [],
      };

      await expect(makeUpdateRoutine(store)(routine)).rejects.toMatchObject({
        code: 'RUTINA_NO_ENCONTRADA',
      });
    });
  });

  describe('duplicateRoutine', () => {
    it('copia la rutina completa con ids nuevos', async () => {
      const store = await setup(seededRoutine());
      const duplicate = makeDuplicateRoutine(store, makeSeqIds('copia'));

      const newId = await duplicate('rt-1' as RoutineId);
      const copy = (await store.routines.getFull(newId))!;

      expect(copy.header.name).toBe('Torso A (copia)');
      expect(copy.exercises).toHaveLength(2);
      expect(copy.sets).toHaveLength(4);
      expect(copy.exercises.every((e) => e.routineId === newId)).toBe(true);
      expect(copy.exercises.map((e) => e.id)).not.toContain('rtex-1');
      expect(copy.sets.map((s) => s.id)).not.toContain('rts-1');
    });

    it('mantiene qué serie cuelga de qué ejercicio', async () => {
      const store = await setup(seededRoutine());
      const newId = await makeDuplicateRoutine(store, makeSeqIds('copia'))('rt-1' as RoutineId);
      const copy = (await store.routines.getFull(newId))!;

      const [first, second] = copy.exercises;
      expect(copy.sets.filter((s) => s.routineExerciseId === first!.id)).toHaveLength(3);
      expect(copy.sets.filter((s) => s.routineExerciseId === second!.id)).toHaveLength(1);
    });

    it('editar la copia no toca el original', async () => {
      const store = await setup(seededRoutine());
      const newId = await makeDuplicateRoutine(store, makeSeqIds('copia'))('rt-1' as RoutineId);
      const copy = (await store.routines.getFull(newId))!;

      await makeUpdateRoutine(store)({
        ...copy,
        header: { ...copy.header, name: 'Torso B' },
        exercises: [copy.exercises[0]!],
        sets: copy.sets.filter((s) => s.routineExerciseId === copy.exercises[0]!.id),
      });

      const original = (await store.routines.getFull('rt-1' as RoutineId))!;
      expect(original.header.name).toBe('Torso A');
      expect(original.exercises).toHaveLength(2);
      expect(original.sets).toHaveLength(4);
    });

    it('acepta un nombre explícito', async () => {
      const store = await setup(seededRoutine());
      const newId = await makeDuplicateRoutine(store, makeSeqIds('copia'))(
        'rt-1' as RoutineId,
        '  Torso A v2  ',
      );

      expect((await store.routines.getFull(newId))?.header.name).toBe('Torso A v2');
    });

    it('lanza RUTINA_NO_ENCONTRADA si no existe', async () => {
      const store = await setup();
      await expect(
        makeDuplicateRoutine(store, makeSeqIds('copia'))('rt-fantasma' as RoutineId),
      ).rejects.toMatchObject({ code: 'RUTINA_NO_ENCONTRADA' });
    });
  });
});
