import { liveQuery } from 'dexie';
import type { Watchable } from '@/ports';

/** Envuelve `liveQuery` detrás del puerto `Watchable`, que es lo que evita que Dexie
 * llegue a los componentes. Ver documento 02 §8.4. */
export function fromLiveQuery<T>(query: () => Promise<T>): Watchable<T> {
  return {
    subscribe(next) {
      const subscription = liveQuery(query).subscribe({ next });
      return () => subscription.unsubscribe();
    },
  };
}
