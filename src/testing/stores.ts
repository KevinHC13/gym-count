import { makeMemoryStore, type SeedData } from '@/adapters/memory';

export type { SeedData };
import type { LocalStore } from '@/ports';

export interface StoreCase {
  name: string;
  /** Crea un almacén vacío o sembrado. La suite de casos de uso corre contra cada
   * implementación **sin cambios**: si un test necesita ramificar, el puerto está mal
   * diseñado. Ver documento 02 §9. */
  make: (seed?: SeedData) => Promise<LocalStore> | LocalStore;
  /** Se llama al terminar cada test (cerrar la base, en Dexie). */
  dispose?: (store: LocalStore) => Promise<void> | void;
}

/** Implementaciones del puerto `LocalStore` contra las que corre la suite.
 * El adaptador Dexie se agrega aquí en C16. */
export const storeCases: StoreCase[] = [{ name: 'memory', make: (seed) => makeMemoryStore(seed) }];
