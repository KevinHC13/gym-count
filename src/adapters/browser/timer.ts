import type { Notifier, Timer, TimerState, Watchable } from '@/ports';

export interface TimerDeps {
  /** Epoch en milisegundos. Inyectado para poder testear sin esperar dos minutos. */
  now?: () => number;
  notifier?: Notifier;
  /** Cada cuánto se repinta la cuenta atrás. No es la fuente de verdad. */
  displayIntervalMs?: number;
}

const IDLE: TimerState = { endsAt: null, remainingMs: 0, running: false, totalMs: 0 };

/**
 * Temporizador de descanso.
 *
 * La fuente de verdad es `endsAt`, un timestamp objetivo. **Nunca** un `setInterval`
 * acumulado: en segundo plano los timers se estrangulan y un contador que resta 100 ms
 * cada tick se atrasa minutos. El intervalo existe solo para repintar; si el navegador
 * lo congela, al volver se recalcula contra el reloj y el número sigue siendo correcto.
 * Ver documento 05 §3.4 y documento 02 §5.5.
 */
export function makeBrowserTimer(deps: TimerDeps = {}): Timer {
  const now = deps.now ?? (() => Date.now());
  const displayIntervalMs = deps.displayIntervalMs ?? 250;

  let endsAt: number | null = null;
  /** Al pausar se guarda lo que faltaba; `endsAt` deja de tener sentido. */
  let pausedRemainingMs: number | null = null;
  /** Denominador del progreso. Solo crece: cuatro toques de +15s no deben desbordar
   * el anillo. */
  let totalMs = 0;
  let display: ReturnType<typeof setInterval> | null = null;
  let alarm: ReturnType<typeof setTimeout> | null = null;
  const listeners = new Set<(state: TimerState) => void>();

  const state = (): TimerState => {
    if (pausedRemainingMs !== null) {
      return { endsAt: null, remainingMs: pausedRemainingMs, running: false, totalMs };
    }
    if (endsAt === null) return IDLE;
    return { endsAt, remainingMs: Math.max(0, endsAt - now()), running: true, totalMs };
  };

  const emit = () => {
    const current = state();
    for (const listener of [...listeners]) listener(current);
  };

  const clearTicking = () => {
    if (display !== null) clearInterval(display);
    if (alarm !== null) clearTimeout(alarm);
    display = null;
    alarm = null;
  };

  const finish = () => {
    clearTicking();
    endsAt = null;
    pausedRemainingMs = null;
    totalMs = 0;
    emit();
    void deps.notifier?.restFinished();
  };

  const schedule = () => {
    clearTicking();
    if (endsAt === null) return;
    display = setInterval(emit, displayIntervalMs);
    // Una alarma exacta al instante objetivo, además del repintado.
    alarm = setTimeout(finish, Math.max(0, endsAt - now()));
  };

  return {
    start(durationMs) {
      endsAt = now() + durationMs;
      pausedRemainingMs = null;
      totalMs = durationMs;
      schedule();
      emit();
    },

    add(deltaMs) {
      if (pausedRemainingMs !== null) {
        pausedRemainingMs = Math.max(0, pausedRemainingMs + deltaMs);
        totalMs = Math.max(totalMs, pausedRemainingMs);
      } else if (endsAt !== null) {
        // Se mueve el objetivo, no un contador: sumar 15 s es correr la meta 15 s.
        endsAt = Math.max(now(), endsAt + deltaMs);
        totalMs = Math.max(totalMs, endsAt - now());
        schedule();
      }
      emit();
    },

    pause() {
      if (endsAt === null) return;
      pausedRemainingMs = Math.max(0, endsAt - now());
      endsAt = null;
      clearTicking();
      emit();
    },

    resume() {
      if (pausedRemainingMs === null) return;
      endsAt = now() + pausedRemainingMs;
      pausedRemainingMs = null;
      schedule();
      emit();
    },

    cancel() {
      clearTicking();
      endsAt = null;
      pausedRemainingMs = null;
      totalMs = 0;
      emit();
    },

    watch(): Watchable<TimerState> {
      return {
        subscribe(next) {
          listeners.add(next);
          next(state());
          return () => {
            listeners.delete(next);
          };
        },
      };
    },
  };
}
