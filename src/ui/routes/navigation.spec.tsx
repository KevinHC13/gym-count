import { describe, it, expect } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { RoutineId, WorkoutId } from '@/domain/models';
import type { SeedData } from '@/adapters/memory';
import { renderApp } from '@/testing/renderApp';
import { aRoutine } from '@/testing/factories';

const NOW = '2026-08-24T18:00:00.000Z';

/** La interfaz se monta sobre el almacén en memoria: componentes reales, casos de uso
 * reales, sin IndexedDB. */
const renderAt = (path: string, seed: SeedData = {}) => {
  const { view } = renderApp(path, seed);
  return { view };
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
      const { view } = renderAt(path);
      expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument();
      view.unmount();
    }
  });

  it('la navegación inferior lleva a cada pestaña', async () => {
    const user = userEvent.setup();
    renderAt('/');

    await user.click(screen.getByRole('link', { name: 'Rutinas' }));
    expect(await screen.findByRole('heading', { name: 'Rutinas' })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Progreso' }));
    expect(await screen.findByRole('heading', { name: 'Progreso' })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Ejercicios' }));
    expect(await screen.findByRole('heading', { name: 'Ejercicios' })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Hoy' }));
    expect(await screen.findByRole('heading', { name: 'Hoy' })).toBeInTheDocument();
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

describe('flecha de atrás', () => {
  it('está en las pantallas a las que no se llega por una pestaña', async () => {
    const cases: [string, string][] = [
      ['/routines/rt-1', 'Volver a rutinas'],
      ['/progress/ex-1', 'Volver a progreso'],
      ['/workouts/w-1', 'Volver a Hoy'],
      ['/settings', 'Volver a Hoy'],
    ];

    for (const [path, label] of cases) {
      const { view } = renderAt(path);
      expect(await screen.findByRole('link', { name: label })).toBeInTheDocument();
      view.unmount();
    }
  });

  it('no está en las pestañas, que ya son la raíz', async () => {
    for (const path of ['/', '/routines', '/progress', '/exercises']) {
      const { view } = renderAt(path);
      await screen.findByRole('navigation', { name: 'Secciones' });
      expect(screen.queryByRole('link', { name: /^Volver a/ })).not.toBeInTheDocument();
      view.unmount();
    }
  });

  it('la flecha regresa a su pantalla', async () => {
    const user = userEvent.setup();
    renderAt('/settings');

    await user.click(await screen.findByRole('link', { name: 'Volver a Hoy' }));

    expect(await screen.findByRole('heading', { name: 'Hoy' })).toBeInTheDocument();
  });
});
