import type { Clock, Ids } from '@/ports';

/** Reloj fijo para tests. Avanza solo cuando el test lo pide. */
export function makeFixedClock(
  iso: string,
): Clock & { set(next: string): void; advance(ms: number): void } {
  let current = iso;
  return {
    now: () => current,
    set: (next) => {
      current = next;
    },
    advance: (ms) => {
      current = new Date(new Date(current).getTime() + ms).toISOString();
    },
  };
}

/** Ids deterministas: `id-1`, `id-2`, … Nada de UUID en tests. */
export function makeSeqIds(prefix = 'id'): Ids {
  let n = 0;
  return {
    newId: <T extends string>(): T => `${prefix}-${++n}` as T,
  };
}
