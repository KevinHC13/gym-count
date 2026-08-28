import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { makeFixedClock, makeMemoryStore, makeSeqIds } from '@/adapters/memory';
import { makeUseCases, type Container } from '@/app/container';
import type { RoutineId, WorkoutId } from '@/domain/models';
import { aRoutine } from '@/testing/factories';
import { ContainerProvider } from '../app/ContainerProvider';
import { routes } from './index';

const NOW = '2026-08-24T18:00:00.000Z';

/**
 * La interfaz se monta sobre el almacén en memoria. Es la otra mitad de la apuesta de la
 * arquitectura: los componentes reciben casos de uso, no una base de datos, así que un
 * test de navegación no necesita IndexedDB.
 */
const renderAt = (path: string, seed: Parameters<typeof makeMemoryStore>[0] = {}) => {
  const store = makeMemoryStore(seed);
  const clock = makeFixedClock(NOW);
  const ids = makeSeqIds();
  const container: Container = {
    identity: { userId: 'u-test', email: 'yo@dispositivo' },
    store,
    clock,
    ids,
    usecases: makeUseCases(store, ids, clock),
    close: () => {},
  };
  const router = createMemoryRouter(routes, { initialEntries: [path] });

  render(
    <ContainerProvider container={container}>
      <RouterProvider router={router} />
    </ContainerProvider>,
  );

  return { container, router };
};

describe('navegación', () => {
  it('las siete rutas del documento 05 renderizan', async () => {
    const cases: [string, string][] = [
      ['/', 'Hoy'],
      ['/routines', 'Rutinas'],
      ['/routines/rt-1', 'Rutina'],
      ['/progress', 'Progreso'],
      ['/exercises', 'Ejercicios'],
      ['/settings', 'Ajustes'],
      ['/session/w-1', 'Sesión libre'],
    ];

    for (const [path, heading] of cases) {
      const { router } = renderAt(path);
      expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument();
      expect(router.state.location.pathname).toBe(path);
      screen.getByRole('heading', { name: heading }).remove();
    }
  });

  it('la navegación inferior lleva a cada pestaña', async () => {
    const user = userEvent.setup();
    const { router } = renderAt('/');

    await user.click(screen.getByRole('link', { name: 'Rutinas' }));
    expect(router.state.location.pathname).toBe('/routines');

    await user.click(screen.getByRole('link', { name: 'Progreso' }));
    expect(router.state.location.pathname).toBe('/progress');

    await user.click(screen.getByRole('link', { name: 'Ejercicios' }));
    expect(router.state.location.pathname).toBe('/exercises');

    await user.click(screen.getByRole('link', { name: 'Hoy' }));
    expect(router.state.location.pathname).toBe('/');
  });

  it('la sesión no muestra la navegación inferior', () => {
    renderAt('/session/w-1');
    expect(screen.queryByRole('navigation', { name: 'Secciones' })).not.toBeInTheDocument();
  });

  it('las pantallas con navegación sí la muestran', () => {
    renderAt('/');
    expect(screen.getByRole('navigation', { name: 'Secciones' })).toBeInTheDocument();
  });

  it('Hoy lista lo que hay en el almacén, por el puerto Watchable', async () => {
    renderAt('/', {
      workouts: [
        {
          id: 'w-1' as WorkoutId,
          routineId: 'rt-1' as RoutineId,
          routineName: 'Torso A',
          status: 'completed',
          startedAt: '2026-08-17T18:00:00.000Z',
          endedAt: '2026-08-17T19:00:00.000Z',
          notes: null,
        },
      ],
    });

    expect(await screen.findByText('Torso A')).toBeInTheDocument();
    expect(screen.queryByText(/Todavía no hay entrenamientos/)).not.toBeInTheDocument();
  });

  it('Hoy ofrece continuar cuando hay una sesión en curso', async () => {
    renderAt('/', {
      workouts: [
        {
          id: 'w-1' as WorkoutId,
          routineId: null,
          routineName: 'Empuje A',
          status: 'in_progress',
          startedAt: NOW,
          endedAt: null,
          notes: null,
        },
      ],
    });

    const link = await screen.findByRole('link', { name: /Continuar Empuje A/ });
    expect(link).toHaveAttribute('href', '/session/w-1');
  });

  it('Hoy invita a crear una rutina cuando no hay nada', async () => {
    renderAt('/');
    expect(
      await screen.findByText('Todavía no hay entrenamientos. Crea una rutina para empezar'),
    ).toBeInTheDocument();
  });

  it('Rutinas lista lo que hay', async () => {
    renderAt('/routines', { routines: [aRoutine({ name: 'Pierna B' })] });
    expect(await screen.findByRole('link', { name: 'Pierna B' })).toBeInTheDocument();
  });
});
