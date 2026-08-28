import { describe, it, expect, afterEach } from 'vitest';
import type { LocalStore } from '@/ports';
import { makeSeqIds } from '@/adapters/memory';
import { storeCases } from '@/testing/stores';
import catalogJson from '@/seed/catalog.v1.json';
import { makeApplySeed, parseSeedCatalog, type SeedCatalog } from './applySeed';

const catalog = parseSeedCatalog(catalogJson);

describe.each(storeCases)('applySeed sobre $name', (storeCase) => {
  let store: LocalStore;

  const setup = async () => {
    store = await storeCase.make();
    return store;
  };

  afterEach(async () => {
    await storeCase.dispose?.(store);
  });

  it('el primer arranque deja 10 grupos y 19 ejercicios', async () => {
    const store = await setup();

    const result = await makeApplySeed(store, makeSeqIds('semilla'))(catalog);

    expect(result).toEqual({ groups: 10, exercises: 19 });
    expect(await store.groups.list()).toHaveLength(10);
    expect(await store.exercises.list()).toHaveLength(19);
    expect((await store.settings.get()).seedVersion).toBe(catalog.version);
  });

  it('el segundo arranque no duplica nada', async () => {
    const store = await setup();
    const applySeed = makeApplySeed(store, makeSeqIds('semilla'));

    await applySeed(catalog);
    const second = await applySeed(catalog);

    expect(second).toEqual({ groups: 0, exercises: 0 });
    expect(await store.exercises.list()).toHaveLength(19);
  });

  it('renombrar un ejercicio semilla y volver a arrancar conserva el nombre nuevo', async () => {
    const store = await setup();
    const applySeed = makeApplySeed(store, makeSeqIds('semilla'));
    await applySeed(catalog);

    const dominadas = (await store.exercises.list()).find((e) => e.name === 'Dominadas')!;
    await store.exercises.put({ ...dominadas, name: 'Pull ups' });

    // Una versión nueva del catálogo obliga a correr la semilla otra vez.
    const next: SeedCatalog = { ...catalog, version: catalog.version + 1 };
    const result = await applySeed(next);

    expect(result).toEqual({ groups: 0, exercises: 0 });
    const names = (await store.exercises.list()).map((e) => e.name);
    expect(names).toContain('Pull ups');
    expect(names).not.toContain('Dominadas');
    expect(await store.exercises.list()).toHaveLength(19);
  });

  it('cuelga cada ejercicio de su grupo', async () => {
    const store = await setup();
    await makeApplySeed(store, makeSeqIds('semilla'))(catalog);

    const groups = await store.groups.list();
    const chest = groups.find((g) => g.name === 'Pecho')!;
    const exercises = await store.exercises.list();

    expect(exercises.find((e) => e.name === 'Press de banca')?.groupId).toBe(chest.id);
    expect(exercises.every((e) => groups.some((g) => g.id === e.groupId))).toBe(true);
  });

  it('copia el tipo de carga y el descanso del catálogo', async () => {
    const store = await setup();
    await makeApplySeed(store, makeSeqIds('semilla'))(catalog);

    const exercises = await store.exercises.list();
    expect(exercises.find((e) => e.name === 'Dominadas')).toMatchObject({
      loadType: 'bodyweight',
      defaultRestSeconds: 180,
    });
    expect(exercises.find((e) => e.name === 'Remo con mancuerna')).toMatchObject({
      isUnilateral: true,
      loadType: 'external',
    });
  });

  it('con seedVersion al día no toca nada', async () => {
    const store = await setup();
    const settings = await store.settings.get();
    await store.settings.put({ ...settings, seedVersion: catalog.version });

    const result = await makeApplySeed(store, makeSeqIds('semilla'))(catalog);

    expect(result).toEqual({ groups: 0, exercises: 0 });
    expect(await store.exercises.list()).toEqual([]);
  });
});

describe('parseSeedCatalog', () => {
  it('acepta el catálogo del bundle', () => {
    expect(parseSeedCatalog(catalogJson)).toMatchObject({ version: 1 });
  });

  it('rechaza un catálogo sin versión', () => {
    expect(() => parseSeedCatalog({ groups: [], exercises: [] })).toThrow(/versión/);
  });

  it('rechaza un ejercicio con tipo de carga inventado', () => {
    expect(() =>
      parseSeedCatalog({
        version: 1,
        groups: [],
        exercises: [{ seedKey: 'x', name: 'X', group: 'chest', loadType: 'magia' }],
      }),
    ).toThrow(/ejercicio mal formado/);
  });
});
