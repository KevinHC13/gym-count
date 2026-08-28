import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { makeFixedClock, makeMemoryStore, makeSeqIds } from '@/adapters/memory';
import { makeUseCases, type Container } from '@/app/container';
import type { ExerciseId, GroupId } from '@/domain/models';
import { aGroup, anExercise } from '@/testing/factories';
import { ContainerProvider } from '../app/ContainerProvider';
import { routes } from './index';

const CHEST = 'g-chest' as GroupId;
const BACK = 'g-back' as GroupId;

const renderCatalog = () => {
  const store = makeMemoryStore({
    groups: [
      aGroup({ id: CHEST, name: 'Pecho', sortOrder: 10 }),
      aGroup({ id: BACK, name: 'Espalda', sortOrder: 20 }),
    ],
    exercises: [
      anExercise({ id: 'ex-bench' as ExerciseId, groupId: CHEST, name: 'Press de banca' }),
      anExercise({ id: 'ex-fly' as ExerciseId, groupId: CHEST, name: 'Aperturas' }),
      anExercise({
        id: 'ex-row' as ExerciseId,
        groupId: BACK,
        name: 'Remo con mancuerna',
        isUnilateral: true,
      }),
    ],
  });
  const clock = makeFixedClock('2026-08-24T18:00:00.000Z');
  const ids = makeSeqIds('nuevo');
  const container: Container = {
    identity: { userId: 'u-test', email: 'yo@dispositivo' },
    store,
    clock,
    ids,
    usecases: makeUseCases(store, ids, clock),
    close: () => {},
  };

  render(
    <ContainerProvider container={container}>
      <RouterProvider router={createMemoryRouter(routes, { initialEntries: ['/exercises'] })} />
    </ContainerProvider>,
  );

  return { store };
};

describe('pantalla de ejercicios', () => {
  it('agrupa por grupo muscular en el orden del catálogo', async () => {
    renderCatalog();

    const headings = await screen.findAllByRole('heading', { level: 2 });
    expect(headings.map((h) => h.textContent)).toEqual(['Pecho', 'Espalda']);
  });

  it('filtra por búsqueda sin distinguir mayúsculas', async () => {
    const user = userEvent.setup();
    renderCatalog();
    await screen.findByText('Press de banca');

    await user.type(screen.getByRole('searchbox', { name: 'Buscar ejercicio' }), 'REMO');

    expect(screen.getByText('Remo con mancuerna')).toBeInTheDocument();
    expect(screen.queryByText('Press de banca')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Pecho' })).not.toBeInTheDocument();
  });

  it('dice cuando la búsqueda no encuentra nada', async () => {
    const user = userEvent.setup();
    renderCatalog();
    await screen.findByText('Press de banca');

    await user.type(screen.getByRole('searchbox', { name: 'Buscar ejercicio' }), 'zancada');

    expect(screen.getByText('Ningún ejercicio coincide con la búsqueda')).toBeInTheDocument();
  });

  it('crea un ejercicio desde la hoja y aparece en su grupo', async () => {
    const user = userEvent.setup();
    const { store } = renderCatalog();
    await screen.findByText('Press de banca');

    await user.click(screen.getByRole('button', { name: 'Nuevo ejercicio' }));
    const sheet = screen.getByRole('dialog', { name: 'Nuevo ejercicio' });
    await user.type(within(sheet).getByLabelText('Nombre'), 'Fondos');
    await user.selectOptions(within(sheet).getByLabelText('Grupo'), 'g-back');
    await user.selectOptions(within(sheet).getByLabelText('Tipo de carga'), 'bodyweight');
    await user.type(within(sheet).getByLabelText('Descanso sugerido'), '120');
    await user.click(within(sheet).getByRole('button', { name: 'Crear ejercicio' }));

    expect(await screen.findByText('Fondos')).toBeInTheDocument();
    const created = (await store.exercises.list()).find((e) => e.name === 'Fondos');
    expect(created).toMatchObject({
      groupId: BACK,
      loadType: 'bodyweight',
      defaultRestSeconds: 120,
      isUnilateral: false,
    });
  });

  it('muestra el error de dominio en español y no cierra la hoja', async () => {
    const user = userEvent.setup();
    renderCatalog();
    await screen.findByText('Press de banca');

    await user.click(screen.getByRole('button', { name: 'Nuevo ejercicio' }));
    const sheet = screen.getByRole('dialog', { name: 'Nuevo ejercicio' });
    await user.type(within(sheet).getByLabelText('Nombre'), 'press de banca');
    await user.click(within(sheet).getByRole('button', { name: 'Crear ejercicio' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Ya existe algo con ese nombre');
    expect(screen.getByRole('dialog', { name: 'Nuevo ejercicio' })).toBeInTheDocument();
  });

  it('edita un ejercicio existente', async () => {
    const user = userEvent.setup();
    const { store } = renderCatalog();

    await user.click(await screen.findByRole('button', { name: /Press de banca/ }));
    const sheet = screen.getByRole('dialog', { name: 'Editar ejercicio' });
    const nameField = within(sheet).getByLabelText('Nombre');
    await user.clear(nameField);
    await user.type(nameField, 'Press plano');
    await user.click(within(sheet).getByRole('button', { name: 'Guardar ejercicio' }));

    expect(await screen.findByText('Press plano')).toBeInTheDocument();
    expect((await store.exercises.get('ex-bench' as ExerciseId))?.name).toBe('Press plano');
  });

  it('archivar lo saca de la lista sin borrarlo', async () => {
    const user = userEvent.setup();
    const { store } = renderCatalog();

    await user.click(await screen.findByRole('button', { name: /Aperturas/ }));
    await user.click(
      within(screen.getByRole('dialog', { name: 'Editar ejercicio' })).getByRole('button', {
        name: 'Archivar',
      }),
    );

    expect(await screen.findByRole('heading', { name: 'Pecho' })).toBeInTheDocument();
    expect(screen.queryByText('Aperturas')).not.toBeInTheDocument();
    expect(await store.exercises.get('ex-fly' as ExerciseId)).toMatchObject({ isArchived: true });
  });
});
