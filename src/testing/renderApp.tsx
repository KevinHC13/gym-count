import { render, type RenderResult } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { makeFixedClock, makeMemoryStore, makeSeqIds, type SeedData } from '@/adapters/memory';
import { makeUseCases, type Container } from '@/app/container';
import { makeBrowserTimer } from '@/adapters/browser';
import type { LocalStore, Notifier, Timer } from '@/ports';
import { ContainerProvider } from '@/ui/app/ContainerProvider';
import { routes } from '@/ui/routes';

export const TEST_NOW = '2026-08-24T18:00:00.000Z';

/** Wake Lock de mentira: en jsdom no existe la API y el test no debe depender de ella. */
export const makeFakeWakeLock = () => {
  const calls = { acquired: 0, released: 0 };
  return {
    calls,
    port: {
      acquire: () => {
        calls.acquired += 1;
        return Promise.resolve();
      },
      release: () => {
        calls.released += 1;
      },
    },
  };
};

/** Notificador de mentira: cuenta avisos en vez de pedir permiso al navegador. */
export const makeFakeNotifier = () => {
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

export interface AppHarness {
  store: LocalStore;
  container: Container;
  view: RenderResult;
  wakeLock: ReturnType<typeof makeFakeWakeLock>['calls'];
  timer: Timer;
  notifier: ReturnType<typeof makeFakeNotifier>;
}

/**
 * Monta la app completa sobre el almacén en memoria, en la ruta pedida. Es la forma en
 * que se prueba la interfaz: componentes reales, casos de uso reales, sin IndexedDB.
 */
export function renderApp(
  path: string,
  seed: SeedData = {},
  options: { store?: LocalStore; now?: string; nowMs?: () => number } = {},
): AppHarness {
  const store = options.store ?? makeMemoryStore(seed);
  const clock = makeFixedClock(options.now ?? TEST_NOW);
  const ids = makeSeqIds('nuevo');
  const wakeLock = makeFakeWakeLock();
  const notifier = makeFakeNotifier();
  const timer = makeBrowserTimer({
    notifier,
    ...(options.nowMs ? { now: options.nowMs } : {}),
  });

  const container: Container = {
    identity: { userId: 'u-test', email: 'yo@dispositivo' },
    store,
    clock,
    ids,
    wakeLock: wakeLock.port,
    timer,
    notifier,
    usecases: makeUseCases(store, ids, clock),
    close: () => {},
  };

  const view = render(
    <ContainerProvider container={container}>
      <RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />
    </ContainerProvider>,
  );

  return { store, container, view, wakeLock: wakeLock.calls, timer, notifier };
}
