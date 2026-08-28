import { describe, it, expect, afterEach } from 'vitest';
import type { ExerciseId, GroupId } from '@/domain/models';
import { DomainError } from '@/domain/errors';
import { makeSeqIds } from '@/adapters/memory';
import type { LocalStore } from '@/ports';
import { storeCases, type SeedData } from '@/testing/stores';
import { aGroup, aLoggedSet, aRoutine, aRoutineExercise, anExercise } from '@/testing/factories';
import { makeArchiveExercise } from './archiveExercise';
import { makeCreateExercise } from './createExercise';
import { makeCreateGroup } from './createGroup';
import { makeDeleteExercise } from './deleteExercise';

/**
 * Esta suite se escribe una vez y corre contra cada implementación de `LocalStore`.
 * En C16 se agrega Dexie a `storeCases` y estos tests no se tocan.
 */
describe.each(storeCases)('catálogo sobre $name', (storeCase) => {
  let store: LocalStore;

  const setup = async (seed?: SeedData) => {
    store = await storeCase.make(seed);
    return store;
  };

  afterEach(async () => {
    await storeCase.dispose?.(store);
  });

  describe('createGroup', () => {
    it('crea el grupo y devuelve su id', async () => {
      const store = await setup();
      const createGroup = makeCreateGroup(store, makeSeqIds('grp'));

      const id = await createGroup({ name: 'Pecho' });

      expect(id).toBe('grp-1');
      expect(await store.groups.list()).toMatchObject([{ id: 'grp-1', name: 'Pecho' }]);
    });

    it('recorta el nombre y asigna el orden al final', async () => {
      const store = await setup({
        groups: [aGroup({ id: 'grp-semilla' as GroupId, sortOrder: 40 })],
      });
      const createGroup = makeCreateGroup(store, makeSeqIds('grp'));

      await createGroup({ name: '  Espalda  ' });

      const [, created] = await store.groups.list();
      expect(created).toMatchObject({ name: 'Espalda', sortOrder: 50 });
    });

    it('rechaza un nombre duplicado sin importar mayúsculas', async () => {
      const store = await setup({ groups: [aGroup({ name: 'Pecho' })] });
      const createGroup = makeCreateGroup(store, makeSeqIds('grp'));

      await expect(createGroup({ name: 'PECHO' })).rejects.toThrow(DomainError);
      await expect(createGroup({ name: ' pecho ' })).rejects.toMatchObject({
        code: 'NOMBRE_DUPLICADO',
      });
      expect(await store.groups.list()).toHaveLength(1);
    });

    it('un grupo archivado sigue ocupando su nombre', async () => {
      const store = await setup({ groups: [aGroup({ name: 'Pecho', isArchived: true })] });
      const createGroup = makeCreateGroup(store, makeSeqIds('grp'));

      await expect(createGroup({ name: 'Pecho' })).rejects.toMatchObject({
        code: 'NOMBRE_DUPLICADO',
      });
    });
  });

  describe('createExercise', () => {
    it('crea con los valores por omisión del documento 01', async () => {
      const store = await setup({ groups: [aGroup()] });
      const createExercise = makeCreateExercise(store, makeSeqIds('ex'));

      const id = await createExercise({ name: 'Press de banca', groupId: 'grp-1' as GroupId });

      expect(await store.exercises.get(id)).toEqual({
        id: 'ex-1',
        groupId: 'grp-1',
        name: 'Press de banca',
        loadType: 'external',
        isUnilateral: false,
        defaultRestSeconds: null,
        notes: null,
        isArchived: false,
      });
    });

    it('respeta lo que se le pasa', async () => {
      const store = await setup({ groups: [aGroup()] });
      const createExercise = makeCreateExercise(store, makeSeqIds('ex'));

      const id = await createExercise({
        name: 'Dominadas',
        groupId: 'grp-1' as GroupId,
        loadType: 'bodyweight',
        isUnilateral: true,
        defaultRestSeconds: 180,
        notes: 'con lastre',
      });

      expect(await store.exercises.get(id)).toMatchObject({
        loadType: 'bodyweight',
        isUnilateral: true,
        defaultRestSeconds: 180,
        notes: 'con lastre',
      });
    });

    it('rechaza un nombre duplicado', async () => {
      const store = await setup({ exercises: [anExercise({ name: 'Sentadilla' })] });
      const createExercise = makeCreateExercise(store, makeSeqIds('ex'));

      await expect(
        createExercise({ name: 'sentadilla', groupId: 'grp-1' as GroupId }),
      ).rejects.toMatchObject({ code: 'NOMBRE_DUPLICADO' });
    });
  });

  describe('archiveExercise', () => {
    it('lo saca del catálogo activo sin tocar el historial', async () => {
      const store = await setup({
        exercises: [anExercise()],
        workoutSets: [aLoggedSet({ exerciseId: 'ex-1' as ExerciseId })],
      });

      await makeArchiveExercise(store)('ex-1' as ExerciseId);

      expect(await store.exercises.list()).toEqual([]);
      expect(await store.exercises.get('ex-1' as ExerciseId)).toMatchObject({ isArchived: true });
      expect(await store.exercises.hasHistory('ex-1' as ExerciseId)).toBe(true);
    });
  });

  describe('deleteExercise', () => {
    it('borra un ejercicio que nunca se usó', async () => {
      const store = await setup({ exercises: [anExercise()] });

      await makeDeleteExercise(store)('ex-1' as ExerciseId);

      expect(await store.exercises.get('ex-1' as ExerciseId)).toBeNull();
    });

    it('lanza EJERCICIO_CON_HISTORIAL si hay series', async () => {
      const store = await setup({
        exercises: [anExercise()],
        workoutSets: [aLoggedSet({ exerciseId: 'ex-1' as ExerciseId })],
      });

      await expect(makeDeleteExercise(store)('ex-1' as ExerciseId)).rejects.toMatchObject({
        code: 'EJERCICIO_CON_HISTORIAL',
        meta: { reason: 'historial' },
      });
      expect(await store.exercises.get('ex-1' as ExerciseId)).not.toBeNull();
    });

    it('lanza si alguna rutina lo está usando, y dice cuál', async () => {
      const store = await setup({
        exercises: [anExercise()],
        routines: [aRoutine({ name: 'Torso A' })],
        routineExercises: [aRoutineExercise()],
      });

      await expect(makeDeleteExercise(store)('ex-1' as ExerciseId)).rejects.toMatchObject({
        code: 'EJERCICIO_CON_HISTORIAL',
        meta: { reason: 'rutina', routines: ['Torso A'] },
      });
    });
  });
});
