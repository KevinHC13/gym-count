import { render, type RenderResult } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { makeFixedClock, makeMemoryStore, makeSeqIds, type SeedData } from '@/adapters/memory';
import { makeUseCases, type Container } from '@/app/container';
import type { LocalStore } from '@/ports';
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

export interface AppHarness {
  store: LocalStore;
  container: Container;
  view: RenderResult;
  wakeLock: ReturnType<typeof makeFakeWakeLock>['calls'];
}

/**
 * Monta la app completa sobre el almacén en memoria, en la ruta pedida. Es la forma en
 * que se prueba la interfaz: componentes reales, casos de uso reales, sin IndexedDB.
 */
export function renderApp(
  path: string,
  seed: SeedData = {},
  options: { store?: LocalStore; now?: string } = {},
): AppHarness {
  const store = options.store ?? makeMemoryStore(seed);
  const clock = makeFixedClock(options.now ?? TEST_NOW);
  const ids = makeSeqIds('nuevo');
  const wakeLock = makeFakeWakeLock();

  const container: Container = {
    identity: { userId: 'u-test', email: 'yo@dispositivo' },
    store,
    clock,
    ids,
    wakeLock: wakeLock.port,
    usecases: makeUseCases(store, ids, clock),
    close: () => {},
  };

  const view = render(
    <ContainerProvider container={container}>
      <RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />
    </ContainerProvider>,
  );

  return { store, container, view, wakeLock: wakeLock.calls };
}
