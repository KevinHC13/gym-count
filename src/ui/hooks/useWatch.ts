import { useEffect, useState } from 'react';
import type { Watchable } from '@/ports';

/**
 * Suscribe un `Watchable` y devuelve su último valor. Es la única vía por la que la
 * reactividad de la base llega a los componentes: nada de `liveQuery` suelto.
 */
export function useWatch<T>(make: () => Watchable<T>, initial: T, deps: unknown[]): T {
  const [value, setValue] = useState<T>(initial);

  useEffect(() => {
    const unsubscribe = make().subscribe(setValue);
    return unsubscribe;
    // El llamador declara de qué depende la consulta; `make` se recrea en cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return value;
}
