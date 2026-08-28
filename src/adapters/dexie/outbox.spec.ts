import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { makeFixedClock } from '@/adapters/memory';
import type { OutboxPort } from '@/ports';
import { openGymDb, type GymDb } from './db';
import { enqueue, makeDexieOutbox } from './outbox';
import { dbScope } from './tx';

const NOW = '2026-08-24T18:00:00.000Z';
let db: GymDb;
let outbox: OutboxPort;

const exerciseRow = (id: string, syncedAt: string | null = null) => ({
  id,
  userId: 'u1',
  groupId: 'g-1',
  name: `Ejercicio ${id}`,
  loadType: 'external' as const,
  isUnilateral: false,
  defaultRestSeconds: null,
  notes: null,
  seedKey: null,
  archivedAt: null,
  createdAt: NOW,
  updatedAt: NOW,
  deletedAt: null,
  syncedAt,
});

const upsert = (id: string, payload: Record<string, unknown> = { name: 'x' }) =>
  enqueue(dbScope(db), {
    entity: 'exercises',
    entityId: id,
    op: 'upsert',
    payload,
    createdAt: NOW,
  });

const remove = (id: string) =>
  enqueue(dbScope(db), {
    entity: 'exercises',
    entityId: id,
    op: 'delete',
    payload: {},
    createdAt: NOW,
  });

beforeEach(async () => {
  db = await openGymDb(`u-${Math.random().toString(36).slice(2)}`);
  outbox = makeDexieOutbox(db, makeFixedClock(NOW));
});

afterEach(async () => {
  db.close();
  await Dexie.delete(db.name);
});

describe('enqueue', () => {
  it('encola una operación pendiente', async () => {
    await db.exercises.put(exerciseRow('ex-1'));
    await upsert('ex-1', { name: 'Press' });

    const [op] = await outbox.listPending(10);
    expect(op).toMatchObject({
      entity: 'exercises',
      entityId: 'ex-1',
      op: 'upsert',
      payload: { name: 'Press' },
      attempts: 0,
      status: 'pending',
      payloadVersion: 1,
    });
  });

  it('coalesce: cinco ediciones dejan una sola operación con el último payload', async () => {
    await db.exercises.put(exerciseRow('ex-1'));
    for (const name of ['a', 'b', 'c', 'd', 'e']) await upsert('ex-1', { name });

    const pending = await outbox.listPending(10);
    expect(pending).toHaveLength(1);
    expect(pending[0]!.payload).toEqual({ name: 'e' });
    expect(await outbox.countPending()).toBe(1);
  });

  it('no mezcla entidades distintas', async () => {
    await db.exercises.bulkPut([exerciseRow('ex-1'), exerciseRow('ex-2')]);
    await upsert('ex-1');
    await upsert('ex-2');

    expect(await outbox.countPending()).toBe(2);
  });

  it('un upsert nunca sincronizado seguido de delete deja el outbox vacío', async () => {
    await db.exercises.put(exerciseRow('ex-1'));
    await upsert('ex-1');
    await remove('ex-1');

    expect(await outbox.listPending(10)).toEqual([]);
    expect(await outbox.countPending()).toBe(0);
  });

  it('si la fila ya subió, el delete sí viaja', async () => {
    await db.exercises.put(exerciseRow('ex-1', NOW));
    await upsert('ex-1');
    await remove('ex-1');

    const pending = await outbox.listPending(10);
    expect(pending).toHaveLength(1);
    expect(pending[0]).toMatchObject({ op: 'delete', wasSynced: true });
  });

  it('no coalesce contra una operación en vuelo', async () => {
    await db.exercises.put(exerciseRow('ex-1'));
    await upsert('ex-1', { name: 'primera' });
    const [inflight] = await outbox.listPending(10);
    await outbox.markInflight([inflight!.seq]);

    await upsert('ex-1', { name: 'segunda' });

    expect(await outbox.countPending()).toBe(1);
    expect(await db.outbox.count()).toBe(2);
  });

  it('conserva el orden de aplicación en el número de secuencia', async () => {
    await db.exercises.bulkPut([exerciseRow('ex-1'), exerciseRow('ex-2')]);
    await upsert('ex-1');
    await upsert('ex-2');

    const pending = await outbox.listPending(10);
    expect(pending.map((o) => o.entityId)).toEqual(['ex-1', 'ex-2']);
    expect(pending[0]!.seq).toBeLessThan(pending[1]!.seq);
  });
});

describe('makeDexieOutbox', () => {
  it('markPushed borra la operación y marca la fila como sincronizada', async () => {
    await db.exercises.put(exerciseRow('ex-1'));
    await upsert('ex-1');
    const [op] = await outbox.listPending(10);

    await outbox.markPushed([op!.seq]);

    expect(await outbox.countPending()).toBe(0);
    expect((await db.exercises.get('ex-1'))?.syncedAt).toBe(NOW);
    // Y a partir de aquí, borrarla sí genera una operación.
    await remove('ex-1');
    expect(await outbox.countPending()).toBe(1);
  });

  it('markFailed vuelve a pendiente y solo suma intento cuando corresponde', async () => {
    await db.exercises.put(exerciseRow('ex-1'));
    await upsert('ex-1');
    const [op] = await outbox.listPending(10);
    await outbox.markInflight([op!.seq]);

    await outbox.markFailed([op!.seq], 'timeout', false);
    expect(await outbox.listPending(10)).toMatchObject([
      { status: 'pending', attempts: 0, lastError: 'timeout' },
    ]);

    await outbox.markFailed([op!.seq], '400 bad request', true);
    expect((await outbox.listPending(10))[0]!.attempts).toBe(1);
  });

  it('la cuarentena no bloquea la cola', async () => {
    await db.exercises.bulkPut([exerciseRow('ex-1'), exerciseRow('ex-2')]);
    await upsert('ex-1');
    await upsert('ex-2');
    const [first] = await outbox.listPending(10);

    await outbox.quarantine([first!.seq], '403 RLS');

    expect(await outbox.countQuarantined()).toBe(1);
    expect(await outbox.countPending()).toBe(1);
    expect(await outbox.listQuarantined()).toMatchObject([
      { entityId: 'ex-1', status: 'quarantined', lastError: '403 RLS' },
    ]);
  });

  it('reintentar devuelve a pendiente con los intentos en cero', async () => {
    await db.exercises.put(exerciseRow('ex-1'));
    await upsert('ex-1');
    const [op] = await outbox.listPending(10);
    await outbox.markFailed([op!.seq], 'x', true);
    await outbox.quarantine([op!.seq], '400');

    await outbox.retry(op!.seq);

    expect(await outbox.listPending(10)).toMatchObject([{ status: 'pending', attempts: 0 }]);
    expect(await outbox.countQuarantined()).toBe(0);
  });

  it('descartar elimina la operación y conserva el dato local', async () => {
    await db.exercises.put(exerciseRow('ex-1'));
    await upsert('ex-1');
    const [op] = await outbox.listPending(10);

    await outbox.discard(op!.seq);

    expect(await outbox.countPending()).toBe(0);
    expect(await db.exercises.get('ex-1')).toBeDefined();
  });

  it('listPending respeta el límite del lote', async () => {
    for (const id of ['ex-1', 'ex-2', 'ex-3']) {
      await db.exercises.put(exerciseRow(id));
      await upsert(id);
    }

    expect(await outbox.listPending(2)).toHaveLength(2);
  });
});
