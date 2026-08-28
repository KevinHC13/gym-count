import type { Watchable } from '@/ports';

/**
 * Emisor mínimo detrás de `Watchable`. Cada suscriptor recibe el valor al suscribirse
 * y luego una vez por cada confirmación de escritura, no por cada `put`: así una
 * transacción de 20 series notifica una sola vez.
 */
export function makeEmitter() {
  const listeners = new Set<() => void>();

  return {
    /** Notifica a todos. Se llama al confirmar una transacción. */
    emit(): void {
      for (const listener of [...listeners]) listener();
    },

    watchable<T>(compute: () => T): Watchable<T> {
      return {
        subscribe(next) {
          const push = () => next(compute());
          listeners.add(push);
          push();
          return () => {
            listeners.delete(push);
          };
        },
      };
    },
  };
}
