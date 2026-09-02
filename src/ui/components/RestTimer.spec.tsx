import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { makeBrowserTimer } from '@/adapters/browser/timer';
import { RestTimer } from './RestTimer';

const setup = () => {
  let nowMs = 1_000_000;
  const timer = makeBrowserTimer({ now: () => nowMs });
  const onPickRest = vi.fn();
  render(
    <RestTimer
      timer={timer}
      exerciseName="Press de banca"
      restSeconds={180}
      onPickRest={onPickRest}
    />,
  );
  return { timer, onPickRest, advance: (ms: number) => (nowMs += ms) };
};

beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
afterEach(() => vi.useRealTimers());

describe('RestTimer', () => {
  /**
   * `RestDrawer` se carga con `lazy`, así que la primera espera tras abrirla paga la
   * importación del módulo y el segundo por omisión de `findBy*` no alcanza bajo carga.
   * El margen es de la carga diferida, no de la app.
   */
  const LAZY = { timeout: 5000 };

  it('en reposo ofrece el descanso del ejercicio', () => {
    setup();
    expect(screen.getByRole('status')).toHaveTextContent('Descanso');
    expect(screen.getByRole('button', { name: /Descansar 3:00/ })).toBeInTheDocument();
  });

  it('abre la hoja con los ocho presets', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    setup();

    await user.click(screen.getByRole('button', { name: /Descansar 3:00/ }));

    expect(
      await screen.findByText('Descanso · Press de banca', undefined, LAZY),
    ).toBeInTheDocument();
    // Ocho, en dos filas de cuatro: con siete quedaba un hueco al final de la segunda.
    for (const label of ['0:30', '0:45', '1:00', '1:30', '2:00', '3:00', '4:00', '5:00']) {
      expect(screen.getByRole('radio', { name: label })).toBeInTheDocument();
    }
  }, 15_000);

  it('elegir un preset arranca la cuenta y lo reporta para guardarlo', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { onPickRest } = setup();

    await user.click(screen.getByRole('button', { name: /Descansar 3:00/ }));
    await user.click(await screen.findByRole('radio', { name: '1:00' }, LAZY));

    expect(onPickRest).toHaveBeenCalledWith(60);
    expect(screen.getByRole('status')).toHaveTextContent('1:00');
  }, 15_000);

  it('al terminar la barra avisa en verde y vuelve a reposo', () => {
    const { timer } = setup();
    const bar = screen.getByRole('status');

    // Dentro de `act` para que el efecto que vigila el flanco corra antes de agotarse:
    // si no, la barra nunca vio el descanso corriendo.
    act(() => {
      timer.start(30_000);
    });
    expect(bar.className).not.toContain('bg-ok');

    // Se agota solo: el reloj del temporizador y los timers falsos avanzan juntos.
    act(() => {
      vi.advanceTimersByTime(30_000);
    });

    expect(bar.className).toContain('bg-ok');
    expect(bar).toHaveTextContent('Descanso');

    // Y el verde se va a los tres segundos, no se queda.
    act(() => {
      vi.advanceTimersByTime(3_000);
    });
    expect(bar.className).not.toContain('bg-ok');
  });

  it('saltar no da el verde: no terminó, se abandonó', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { timer } = setup();
    act(() => {
      timer.start(30_000);
    });

    await user.click(await screen.findByRole('button', { name: 'Saltar el descanso' }));

    expect(screen.getByRole('status').className).not.toContain('bg-ok');
  });

  it('saltar devuelve la barra a reposo', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { timer } = setup();
    act(() => {
      timer.start(60_000);
    });

    await user.click(await screen.findByRole('button', { name: 'Saltar el descanso' }));

    expect(screen.getByRole('status')).toHaveTextContent('Descanso');
  });
});
