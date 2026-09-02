import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { Notifier, TimerState } from '@/ports';
import { makeBrowserTimer } from './timer';

/** Reloj falso alineado con los timers falsos de vitest. */
const makeClock = () => {
  let current = 1_000_000;
  return {
    now: () => current,
    advance: async (ms: number) => {
      current += ms;
      await vi.advanceTimersByTimeAsync(ms);
    },
  };
};

const makeNotifier = () => {
  const notifier: Notifier & { finished: number } = {
    finished: 0,
    requestPermission: () => Promise.resolve(true),
    restFinished: () => {
      notifier.finished += 1;
      return Promise.resolve();
    },
  };
  return notifier;
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const setup = () => {
  const clock = makeClock();
  const notifier = makeNotifier();
  const timer = makeBrowserTimer({ now: clock.now, notifier, displayIntervalMs: 250 });
  const seen: TimerState[] = [];
  const unsubscribe = timer.watch().subscribe((state) => seen.push(state));
  return { clock, notifier, timer, seen, unsubscribe };
};

describe('makeBrowserTimer', () => {
  it('arranca en reposo', () => {
    const { seen } = setup();
    expect(seen[0]).toEqual({ endsAt: null, remainingMs: 0, running: false, totalMs: 0 });
  });

  it('cuenta hacia atrás contra el reloj, no contra los ticks', async () => {
    const { clock, timer, seen } = setup();

    timer.start(180_000);
    expect(seen.at(-1)).toMatchObject({ remainingMs: 180_000, running: true });

    await clock.advance(60_000);
    expect(seen.at(-1)?.remainingMs).toBe(120_000);
  });

  it('la app en segundo plano tres minutos no atrasa el temporizador', async () => {
    const { clock, timer, notifier, seen } = setup();
    timer.start(180_000);

    // Se simula el estrangulamiento: el reloj avanza tres minutos de golpe, como cuando
    // el navegador congela los intervalos de una pestaña en segundo plano.
    await clock.advance(180_000);

    expect(seen.at(-1)).toEqual({ endsAt: null, remainingMs: 0, running: false, totalMs: 0 });
    expect(notifier.finished).toBe(1);
  });

  it('notifica en el segundo correcto, ni antes ni después', async () => {
    const { clock, timer, notifier } = setup();
    timer.start(120_000);

    await clock.advance(119_000);
    expect(notifier.finished).toBe(0);

    await clock.advance(1_000);
    expect(notifier.finished).toBe(1);
  });

  it('sumar y restar mueven el objetivo', async () => {
    const { clock, timer, notifier, seen } = setup();
    timer.start(60_000);

    timer.add(15_000);
    expect(seen.at(-1)?.remainingMs).toBe(75_000);

    timer.add(-15_000);
    expect(seen.at(-1)?.remainingMs).toBe(60_000);

    // Y la alarma se reprograma junto con el objetivo.
    await clock.advance(60_000);
    expect(notifier.finished).toBe(1);
  });

  it('pausar congela lo que faltaba y reanudar lo continúa', async () => {
    const { clock, timer, seen, notifier } = setup();
    timer.start(120_000);
    await clock.advance(30_000);

    timer.pause();
    expect(seen.at(-1)).toEqual({
      endsAt: null,
      remainingMs: 90_000,
      running: false,
      totalMs: 120_000,
    });

    // El tiempo sigue corriendo afuera, pero el descanso está pausado.
    await clock.advance(600_000);
    expect(seen.at(-1)?.remainingMs).toBe(90_000);
    expect(notifier.finished).toBe(0);

    timer.resume();
    expect(seen.at(-1)).toMatchObject({ remainingMs: 90_000, running: true });
    await clock.advance(90_000);
    expect(notifier.finished).toBe(1);
  });

  it('saltar el descanso no notifica', async () => {
    const { clock, timer, notifier, seen } = setup();
    timer.start(120_000);

    timer.cancel();

    expect(seen.at(-1)).toEqual({ endsAt: null, remainingMs: 0, running: false, totalMs: 0 });
    await clock.advance(300_000);
    expect(notifier.finished).toBe(0);
  });

  it('totalMs es el denominador del progreso y solo crece con +15s', async () => {
    const { clock, timer, seen } = setup();
    timer.start(60_000);
    expect(seen.at(-1)?.totalMs).toBe(60_000);

    // Cuatro toques de +15s: el anillo no puede pasar de lleno, así que el total sube
    // con el objetivo en lugar de quedarse en los 60 s originales.
    for (let i = 0; i < 4; i += 1) timer.add(15_000);
    const stretched = seen.at(-1);
    expect(stretched?.remainingMs).toBe(120_000);
    expect(stretched?.totalMs).toBe(120_000);

    // Y restar no lo encoge: el descanso ya fue de 120 s como máximo.
    timer.add(-30_000);
    expect(seen.at(-1)?.totalMs).toBe(120_000);

    await clock.advance(45_000);
    const draining = seen.at(-1);
    expect(draining!.remainingMs / draining!.totalMs).toBeCloseTo(45_000 / 120_000);
  });

  it('empezar un descanso nuevo reemplaza al anterior', async () => {
    const { clock, timer, notifier, seen } = setup();
    timer.start(180_000);
    await clock.advance(60_000);

    timer.start(90_000);
    expect(seen.at(-1)?.remainingMs).toBe(90_000);

    await clock.advance(90_000);
    expect(notifier.finished).toBe(1);
  });

  it('deja de avisar a quien se dio de baja', async () => {
    const { clock, timer, seen, unsubscribe } = setup();
    timer.start(60_000);
    const count = seen.length;

    unsubscribe();
    await clock.advance(30_000);

    expect(seen).toHaveLength(count);
  });
});
