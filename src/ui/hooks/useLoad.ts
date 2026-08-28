import { useCallback, useEffect, useState } from 'react';

export interface Loaded<T> {
  value: T | null;
  loading: boolean;
  /** Vuelve a leer. Se llama después de escribir, porque no todo el almacén es
   * observable: `getFull` es una consulta puntual, no un `Watchable`. */
  reload: () => void;
}

/**
 * Carga puntual con recarga explícita. Para lo observable está `useWatch`.
 *
 * Mientras se relee se conserva el valor anterior en pantalla: parpadear a vacío entre
 * dos lecturas de una base local, que responde en microsegundos, solo se ve como un
 * defecto.
 */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[]): Loaded<T> {
  const [state, setState] = useState<{ value: T | null; loading: boolean }>({
    value: null,
    loading: true,
  });
  const [nonce, setNonce] = useState(0);

  const reload = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    void load().then((result) => {
      if (!cancelled) setState({ value: result, loading: false });
    });
    return () => {
      cancelled = true;
    };
    // El llamador declara de qué depende la consulta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce]);

  return { value: state.value, loading: state.loading, reload };
}
