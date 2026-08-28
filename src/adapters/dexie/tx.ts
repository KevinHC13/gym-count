import Dexie, { type Table, type Transaction } from 'dexie';
import type { TableName } from '@/ports';
import type { GymDb } from './db';
import type { OutboxRecord } from './records';

/** Fila de datos con la marca local de sincronización. */
export interface SyncableRow {
  syncedAt: string | null;
}

/**
 * De dónde salen las tablas para leer y escribir.
 *
 * Dentro de una transacción **no** se usan las tablas de `db`, sino las que cuelgan del
 * objeto `Transaction`. La razón: Dexie deduce la transacción activa de una "zona" que
 * solo sobrevive un microtask, y la cadena de funciones async de los repos la consume;
 * a la tercera escritura la transacción se cierra sola (PrematureCommitError). Las
 * tablas ligadas a la transacción no dependen de esa zona.
 */
export interface Scope {
  table<T>(name: TableName | 'settings'): Table<T, string>;
  outbox: Table<OutboxRecord, number>;
  dataTable(entity: TableName): Table<SyncableRow, string> | null;
}

/** Firma común de `Dexie.table` y `Transaction.table`. Se declara aquí porque la unión
 * de las dos sobrecargas genéricas de Dexie no es invocable. */
type TableSource = { table: (name: string) => unknown };

const scopeFrom = (source: TableSource): Scope => ({
  table: <T>(name: string) => source.table(name) as Table<T, string>,
  get outbox() {
    return source.table('outbox') as Table<OutboxRecord, number>;
  },
  dataTable: (entity) =>
    // `settings` no lleva marca de sincronización: nunca se borra.
    entity === 'settings' ? null : (source.table(entity) as Table<SyncableRow, string>),
});

export const dbScope = (db: GymDb): Scope => scopeFrom(db);

/**
 * Ejecuta `fn` dentro de una transacción de escritura, reutilizando la abierta si ya
 * hay una. Devuelve además el ámbito de tablas que hay que usar mientras dura.
 */
export function makeTransactor(db: GymDb) {
  let current: Transaction | null = null;

  return {
    /** Ámbito vigente: el de la transacción si hay una, el de la base si no. */
    scope: (): Scope => (current === null ? dbScope(db) : scopeFrom(current)),

    inTransaction: (): boolean => current !== null,

    async run<T>(fn: () => Promise<T>): Promise<T> {
      if (current !== null) return fn();
      return db.transaction('rw', db.tables, async () => {
        // Se lee aquí, en la primera línea del cuerpo, que es donde la zona sigue viva.
        current = Dexie.currentTransaction;
        try {
          return await fn();
        } finally {
          current = null;
        }
      });
    },
  };
}
