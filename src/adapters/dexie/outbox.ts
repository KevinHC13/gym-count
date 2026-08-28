import type { Clock, OutboxOp, OutboxPort, TableName, Watchable } from '@/ports';
import type { GymDb } from './db';
import type { OutboxRecord } from './records';
import { dbScope, type Scope } from './tx';
import { fromLiveQuery } from './watch';

/** Versión del formato de `payload`. Sube cuando cambia la forma de la fila remota; los
 * upcasters del gateway leen versiones viejas. Ver documento 03 y decisión D-12. */
export const PAYLOAD_VERSION = 1;

export interface EnqueueInput {
  entity: TableName;
  entityId: string;
  op: 'upsert' | 'delete';
  payload: Record<string, unknown>;
  createdAt: string;
}

const toOp = (record: OutboxRecord): OutboxOp => ({
  seq: record.seq!,
  entity: record.entity,
  entityId: record.entityId,
  op: record.op,
  payload: record.payload,
  payloadVersion: record.payloadVersion,
  createdAt: record.createdAt,
  attempts: record.attempts,
  status: record.status,
  wasSynced: record.wasSynced,
  ...(record.lastError === undefined ? {} : { lastError: record.lastError }),
});

/** Si la fila ya subió alguna vez. Sin este dato no se puede distinguir "creé esto y lo
 * borré antes de sincronizar" de "esto ya está en el servidor y lo borré". */
const wasEntitySynced = async (
  scope: Scope,
  entity: TableName,
  entityId: string,
): Promise<boolean> => {
  const table = scope.dataTable(entity);
  if (!table) return true;
  const row = await table.get(entityId);
  return row?.syncedAt != null;
};

/**
 * Encola una operación coalesciendo por entidad. Cinco ediciones offline a la misma
 * serie se convierten en un solo push, porque la operación es la fila completa y no un
 * diff. Ver documento 03 §2.2.
 *
 * Debe llamarse **dentro** de la transacción que escribe el dato: si el dato se guarda
 * y la operación no, el cambio nunca sube.
 */
export async function enqueue(scope: Scope, input: EnqueueInput): Promise<void> {
  const existing = await scope.outbox
    .where('[entity+entityId]')
    .equals([input.entity, input.entityId])
    // Las operaciones en vuelo no se coalescen: ya se están subiendo.
    .filter((o) => o.status === 'pending')
    .first();

  const wasSynced = await wasEntitySynced(scope, input.entity, input.entityId);

  if (!existing) {
    // Borrar algo que nunca subió no le interesa al servidor. (El pull tiene que sellar
    // `syncedAt` en lo que llega de remoto; si no, sus borrados no viajarían. Ver C29.)
    if (input.op === 'delete' && !wasSynced) return;

    await scope.outbox.add({
      entity: input.entity,
      entityId: input.entityId,
      op: input.op,
      payload: input.payload,
      payloadVersion: PAYLOAD_VERSION,
      createdAt: input.createdAt,
      attempts: 0,
      status: 'pending',
      wasSynced,
    });
    return;
  }

  // Crear algo y borrarlo antes de sincronizar no le interesa al servidor: se anula.
  if (input.op === 'delete' && existing.op === 'upsert' && !existing.wasSynced) {
    await scope.outbox.delete(existing.seq!);
    return;
  }

  await scope.outbox.update(existing.seq!, {
    op: input.op,
    payload: input.payload,
    payloadVersion: PAYLOAD_VERSION,
    createdAt: input.createdAt,
  });
}

export function makeDexieOutbox(db: GymDb, clock: Clock): OutboxPort {
  const scope = dbScope(db);
  const countByStatus = (status: OutboxRecord['status']) =>
    db.outbox.where('status').equals(status).count();

  return {
    listPending: async (limit) =>
      (await db.outbox.where('status').equals('pending').sortBy('seq')).slice(0, limit).map(toOp),

    listQuarantined: async () =>
      (await db.outbox.where('status').equals('quarantined').sortBy('seq')).map(toOp),

    countPending: () => countByStatus('pending'),
    countQuarantined: () => countByStatus('quarantined'),

    markInflight: async (seqs) => {
      await db.outbox.where('seq').anyOf(seqs).modify({ status: 'inflight' });
    },

    markPushed: async (seqs) => {
      // Subida con éxito: la operación deja de existir y la fila queda marcada como
      // sincronizada, para que un delete posterior sí viaje al servidor.
      const pushed = await db.outbox.where('seq').anyOf(seqs).toArray();
      const now = clock.now();
      await db.outbox.bulkDelete(seqs);
      for (const op of pushed) {
        const table = scope.dataTable(op.entity);
        if (table) await table.update(op.entityId, { syncedAt: now });
        await db.outbox
          .where('[entity+entityId]')
          .equals([op.entity, op.entityId])
          .modify({ wasSynced: true });
      }
    },

    markFailed: async (seqs, error, countsAsAttempt) => {
      await db.outbox
        .where('seq')
        .anyOf(seqs)
        .modify((op) => {
          op.status = 'pending';
          op.lastError = error;
          if (countsAsAttempt) op.attempts += 1;
        });
    },

    quarantine: async (seqs, error) => {
      await db.outbox.where('seq').anyOf(seqs).modify({ status: 'quarantined', lastError: error });
    },

    retry: async (seq) => {
      await db.outbox.update(seq, { status: 'pending', attempts: 0 });
    },

    discard: async (seq) => {
      // Se elimina la operación; el dato local se conserva.
      await db.outbox.delete(seq);
    },

    watchPending: (): Watchable<number> => fromLiveQuery(() => countByStatus('pending')),
  };
}
