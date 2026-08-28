import { describe, it, expect } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { SeedData } from '@/adapters/memory';
import type { ExerciseId, GroupId, SetId, WorkoutExerciseId, WorkoutId } from '@/domain/models';
import { e1rm } from '@/domain/rules/e1rm';
import { roundE1rm } from '@/domain/rules/units';
import { aGroup, aLoggedSet, anExercise } from '@/testing/factories';
import { renderApp } from '@/testing/renderApp';

const CHEST = 'g-chest' as GroupId;
const BENCH = 'ex-bench' as ExerciseId;

/** Cuatro sesiones del mismo ejercicio, una por semana, subiendo de peso. */
const SESSIONS = [
  { week: 0, date: '2026-08-03T18:00:00.000Z', weightKg: 70, reps: 8 },
  { week: 1, date: '2026-08-10T18:00:00.000Z', weightKg: 75, reps: 8 },
  { week: 2, date: '2026-08-17T18:00:00.000Z', weightKg: 80, reps: 7 },
  { week: 3, date: '2026-08-24T18:00:00.000Z', weightKg: 82.5, reps: 8 },
];

const seed = (): SeedData => ({
  groups: [aGroup({ id: CHEST, name: 'Pecho' })],
  exercises: [anExercise({ id: BENCH, groupId: CHEST, name: 'Press de banca' })],
  workouts: SESSIONS.map((session) => ({
    id: `w-${session.week}` as WorkoutId,
    routineId: null,
    routineName: 'Torso A',
    status: 'completed' as const,
    startedAt: session.date,
    endedAt: session.date,
    notes: null,
  })),
  workoutExercises: SESSIONS.map((session) => ({
    id: `we-${session.week}` as WorkoutExerciseId,
    workoutId: `w-${session.week}` as WorkoutId,
    exerciseId: BENCH,
    exerciseName: 'Press de banca',
    groupName: 'Pecho',
    loadType: 'external' as const,
    isUnilateral: false,
    position: 1,
    supersetGroup: null,
    restSeconds: 180,
    notes: null,
  })),
  workoutSets: SESSIONS.flatMap((session) =>
    [1, 2].map((position) =>
      aLoggedSet({
        id: `s-${session.week}-${position}` as SetId,
        workoutExerciseId: `we-${session.week}` as WorkoutExerciseId,
        exerciseId: BENCH,
        position,
        performedAt: session.date,
        // La segunda serie es más floja: la gráfica debe tomar la mejor del día.
        weightKg: position === 1 ? session.weightKg : session.weightKg - 5,
        reps: session.reps,
        isCompleted: true,
      }),
    ),
  ),
});

describe('progreso de un ejercicio', () => {
  it('con 4 sesiones muestra 4 puntos, con los e1RM calculados a mano', async () => {
    const { container } = renderApp('/progress/ex-bench', seed()).view;

    expect(await screen.findByRole('heading', { name: 'Press de banca' })).toBeInTheDocument();
    // Un punto por sesión, con la mejor serie del día.
    expect(container.querySelector('.progress-chart')).toHaveAttribute('data-points', '4');

    // Los mismos números que salen de la fórmula de Epley, sin redondeos intermedios.
    expect(roundE1rm(e1rm(70, 8))).toBe(88.7);
    expect(roundE1rm(e1rm(82.5, 8))).toBe(104.5);

    // El mejor e1RM del historial es el de la última sesión.
    const records = screen.getByRole('heading', { name: 'Récords' }).closest('section')!;
    expect(within(records).getByText('104.5 kg')).toBeInTheDocument();
    expect(within(records).getByText('82.5 kg')).toBeInTheDocument();
  });

  it('lista las sesiones de la más reciente a la más vieja', async () => {
    renderApp('/progress/ex-bench', seed());

    await screen.findByRole('heading', { name: 'Press de banca' });
    const sessions = screen.getByRole('heading', { name: 'Sesiones' }).closest('section')!;
    const rows = within(sessions).getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('82.5 kg × 8');
    expect(rows[3]).toHaveTextContent('70 kg × 8');
  });

  it('editar el peso de una serie pasada actualiza la gráfica', async () => {
    const user = userEvent.setup();
    const { store } = renderApp('/workouts/w-3', seed());

    await screen.findByRole('heading', { name: 'Press de banca' });
    // La mejor serie de esa sesión: 82.5 × 8.
    await user.click(screen.getByRole('button', { name: /82.5 kg × 8/ }));
    const sheet = await screen.findByRole('dialog', { name: 'Editar serie' });
    await user.click(within(sheet).getByRole('button', { name: 'Subir Peso' }));
    await user.click(within(sheet).getByRole('button', { name: 'Guardar serie' }));

    // Se guardó en el almacén…
    const updated = await store.workouts.getFull('w-3' as WorkoutId);
    expect(updated?.sets.find((s) => s.id === 's-3-1')?.weightKg).toBe(85);

    // …y la gráfica, que se deriva del historial, ya muestra el récord nuevo.
    const { view } = renderApp('/progress/ex-bench', {}, { store });
    await within(view.container).findByRole('heading', { name: 'Press de banca' });
    const records = within(view.container)
      .getByRole('heading', { name: 'Récords' })
      .closest('section')!;
    expect(within(records).getByText(`${roundE1rm(e1rm(85, 8))} kg`)).toBeInTheDocument();
  });

  it('sin historial invita a entrenar', async () => {
    renderApp('/progress/ex-bench', {
      groups: [aGroup({ id: CHEST, name: 'Pecho' })],
      exercises: [anExercise({ id: BENCH, groupId: CHEST, name: 'Press de banca' })],
    });

    expect(
      await screen.findByText('Todavía no hay series registradas de este ejercicio'),
    ).toBeInTheDocument();
  });
});

describe('volumen semanal', () => {
  it('cuenta series efectivas por grupo y semana', async () => {
    renderApp('/progress', seed(), { now: '2026-08-26T18:00:00.000Z' });

    await screen.findByRole('heading', { name: 'Progreso' });
    // Dos series por sesión; en la semana del 24 hay una sesión.
    // La etiqueta es una fecha legible, no la clave ISO de la semana.
    const week = (await screen.findByText(/semana del 24 ago\.? · 2 series/)).closest('section')!;
    expect(within(week).getByText('Pecho')).toBeInTheDocument();
    expect(within(week).getByText('2 · mínimo')).toBeInTheDocument();

    // Cuatro semanas seguidas de trabajo de pecho, la más reciente primero.
    const weeks = screen.getAllByRole('heading', { level: 2 });
    expect(weeks[0]).toHaveTextContent(/semana del 24 ago/);
  });
});

describe('lista de ejercicios en Progreso', () => {
  it('solo lista lo entrenado, con su métrica actual', async () => {
    renderApp('/progress', seed(), { now: '2026-08-26T18:00:00.000Z' });

    await screen.findByRole('heading', { name: 'Progreso' });
    const section = (await screen.findByRole('heading', { name: 'Ejercicios' })).closest(
      'section',
    )!;

    // El catálogo trae más ejercicios; aquí solo aparece el que tiene historial.
    const rows = within(section).getAllByRole('link');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveTextContent('Press de banca');
    expect(rows[0]).toHaveTextContent(/e1RM/);
  });
});

describe('historial en Hoy', () => {
  it('lista las sesiones con su duración y lleva al detalle', async () => {
    const user = userEvent.setup();
    renderApp('/', seed());

    const row = await screen.findAllByRole('link', { name: /Torso A/ });
    await user.click(row[0]!);

    expect(await screen.findByRole('heading', { name: 'Torso A' })).toBeInTheDocument();
    expect(screen.getByText(/series/)).toBeInTheDocument();
  });
});

describe('peso corporal', () => {
  it('se registra desde Ajustes y queda una medición por día', async () => {
    const user = userEvent.setup();
    const { store } = renderApp('/settings');

    await user.type(await screen.findByLabelText('Peso de hoy (kg)'), '78.4');
    await user.click(screen.getByRole('button', { name: 'Guardar peso' }));

    expect(await screen.findByText(/último: 78.4 kg/)).toBeInTheDocument();

    await user.type(screen.getByLabelText('Peso de hoy (kg)'), '79');
    await user.click(screen.getByRole('button', { name: 'Guardar peso' }));

    expect(await store.bodyWeights.list()).toHaveLength(1);
    expect((await store.bodyWeights.list())[0]).toMatchObject({ weightKg: 79 });
  });
});
