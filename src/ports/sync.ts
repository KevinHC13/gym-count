import type { Watchable } from './watchable';

export type TableName =
  | 'settings'
  | 'exerciseGroups'
  | 'exercises'
  | 'routines'
  | 'routineExercises'
  | 'routineSets'
  | 'workouts'
  | 'workoutExercises'
  | 'workoutSets'
  | 'bodyWeights';

export type OutboxStatus = 'pending' | 'inflight' | 'quarantined';

/**
 * La operación es la **fila completa**, no un diff: es coherente con LWW por fila
 * (decisión D-10). `op: 'delete'` viaja como upsert con `deletedAt` puesto; se
 * distingue para poder anular create+delete al coalescer. Ver documento 03 §2.1.
 */
export interface OutboxOp {
  /** Autoincremental: es el orden de aplicación. */
  seq: number;
  entity: TableName;
  entityId: string;
  op: 'upsert' | 'delete';
  payload: Record<string, unknown>;
  payloadVersion: number;
  createdAt: string;
  attempts: number;
  status: OutboxStatus;
  /** Si la entidad ya subió alguna vez. Un upsert nunca sincronizado seguido de
   * delete se anula entero. Ver documento 03 §2.2. */
  wasSynced: boolean;
  lastError?: string;
}

export type NewOutboxOp = Omit<OutboxOp, 'seq' | 'attempts' | 'status'>;

/** Cursor compuesto: uno de solo `updatedAt` pierde filas que comparten timestamp. */
export interface Cursor {
  updatedAt: string;
  id: string;
}
export type Cursors = Partial<Record<TableName, Cursor>>;

export type PushOutcome =
  | { kind: 'ok' }
  | { kind: 'retry'; afterMs: number }
  | { kind: 'reauth' }
  | { kind: 'permanent'; message: string };

export interface PullBatch {
  rows: Partial<Record<TableName, unknown[]>>;
  cursors: Cursors;
  hasMore: boolean;
}

/** Puerto remoto: latente, autenticado y puede rechazarte. */
export interface SyncGateway {
  push(ops: OutboxOp[]): Promise<PushOutcome>;
  pull(cursors: Cursors, limit: number): Promise<PullBatch>;
}

/** Cola de salida. La escribe el adaptador local dentro de la misma transacción que
 * el dato; el motor de sync solo la consume. Ver documento 02 §8.1. */
export interface OutboxPort {
  listPending(limit: number): Promise<OutboxOp[]>;
  listQuarantined(): Promise<OutboxOp[]>;
  countPending(): Promise<number>;
  countQuarantined(): Promise<number>;
  markInflight(seqs: number[]): Promise<void>;
  /** Subidas con éxito: la operación deja de existir. */
  markPushed(seqs: number[]): Promise<void>;
  /** Vuelve a `pending`; `countsAsAttempt` distingue un 400 de un timeout. */
  markFailed(seqs: number[], error: string, countsAsAttempt: boolean): Promise<void>;
  quarantine(seqs: number[], error: string): Promise<void>;
  /** Vuelve a `pending` con `attempts = 0`. */
  retry(seq: number): Promise<void>;
  /** Elimina la operación; el dato local se conserva. */
  discard(seq: number): Promise<void>;
  watchPending(): Watchable<number>;
}

/** Cursores de pull y marca del último sync, guardados en `syncMeta`. */
export interface SyncMetaPort {
  readCursors(): Promise<Cursors>;
  writeCursors(cursors: Cursors): Promise<void>;
  readLastPullAt(): Promise<string | null>;
  writeLastPullAt(iso: string): Promise<void>;
}
