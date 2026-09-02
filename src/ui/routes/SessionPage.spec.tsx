import { describe, it, expect } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { SeedData } from '@/adapters/memory';
import type {
  ExerciseId,
  GroupId,
  RoutineId,
  SetId,
  WorkoutExerciseId,
  WorkoutId,
} from '@/domain/models';
import type { LocalStore } from '@/ports';
import { aGroup, aLoggedSet, anExercise } from '@/testing/factories';
import { renderApp } from '@/testing/renderApp';

const CHEST = 'g-chest' as GroupId;
const BENCH = 'ex-bench' as ExerciseId;
const ROW = 'ex-row' as ExerciseId;

const we = (
  id: string,
  exerciseId: ExerciseId,
  position: number,
  name: string,
  workoutId = 'w-1',
) => ({
  id: id as WorkoutExerciseId,
  workoutId: workoutId as WorkoutId,
  exerciseId,
  exerciseName: name,
  groupName: 'Pecho',
  loadType: 'external' as const,
  isUnilateral: false,
  position,
  supersetGroup: null,
  restSeconds: 180,
  notes: null,
});

const planned = (id: string, parent: string, position: number) =>
  aLoggedSet({
    id: id as SetId,
    workoutExerciseId: parent as WorkoutExerciseId,
    exerciseId: BENCH,
    position,
    performedAt: '2026-08-24T18:00:00.000Z',
    weightKg: 80,
    reps: null,
    isCompleted: false,
    target: { repsMin: 6, repsMax: 8, weightKg: 80 },
  });

/** Sesión en curso de 2 ejercicios, más una sesión pasada del mismo press. */
const seed = (): SeedData => ({
  groups: [aGroup({ id: CHEST, name: 'Pecho' })],
  exercises: [
    anExercise({ id: BENCH, groupId: CHEST, name: 'Press de banca' }),
    anExercise({ id: ROW, groupId: CHEST, name: 'Remo con barra' }),
    anExercise({ id: 'ex-dip' as ExerciseId, groupId: CHEST, name: 'Fondos' }),
  ],
  workouts: [
    {
      id: 'w-0' as WorkoutId,
      routineId: null,
      routineName: 'Torso A',
      status: 'completed',
      startedAt: '2026-08-17T18:00:00.000Z',
      endedAt: '2026-08-17T19:00:00.000Z',
      notes: null,
    },
    {
      id: 'w-1' as WorkoutId,
      routineId: 'rt-1' as RoutineId,
      routineName: 'Torso A',
      status: 'in_progress',
      startedAt: '2026-08-24T18:00:00.000Z',
      endedAt: null,
      notes: null,
    },
  ],
  workoutExercises: [
    we('we-0', BENCH, 1, 'Press de banca', 'w-0'),
    we('we-1', BENCH, 1, 'Press de banca'),
    we('we-2', ROW, 2, 'Remo con barra'),
  ],
  workoutSets: [
    // La vez pasada: 3 series de 75 × 8.
    ...[1, 2, 3].map((position) =>
      aLoggedSet({
        id: `s-prev-${position}` as SetId,
        workoutExerciseId: 'we-0' as WorkoutExerciseId,
        exerciseId: BENCH,
        position,
        performedAt: `2026-08-17T18:1${position}:00.000Z`,
        weightKg: 75,
        reps: 8,
        isCompleted: true,
      }),
    ),
    planned('s-1', 'we-1', 1),
    planned('s-2', 'we-1', 2),
    planned('s-3', 'we-2', 1),
  ],
});

const openSession = (store?: LocalStore) =>
  store ? renderApp('/session/w-1', {}, { store }) : renderApp('/session/w-1', seed());

describe('pantalla de sesión', () => {
  it('expande el ejercicio en curso y colapsa los demás con su progreso', async () => {
    openSession();

    expect(await screen.findByRole('heading', { name: 'Press de banca' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Remo con barra/ })).toHaveTextContent('0/1');
  });

  it('muestra la referencia de la vez pasada, serie por serie y por posición', async () => {
    openSession();

    await screen.findByRole('heading', { name: 'Press de banca' });
    const rows = screen.getAllByRole('listitem');
    // La abierta la lleva bajo los campos; las pendientes, a la derecha con la flecha.
    expect(rows[0]).toHaveTextContent('la vez pasada 75 × 8');
    expect(rows[1]).toHaveTextContent('← 75 × 8');
  });

  it('muestra el mejor registro histórico', async () => {
    openSession();
    expect(await screen.findByText(/mejor 75 kg × 8/)).toBeInTheDocument();
  });

  it('sugiere subir peso cuando la vez pasada se completó el rango', async () => {
    openSession();
    expect(await screen.findByText('Completaste el rango. Prueba 77.5 kg')).toBeInTheDocument();
  });

  it('captura una serie y la deja completada', async () => {
    const user = userEvent.setup();
    const { store } = openSession();
    await screen.findByRole('heading', { name: 'Press de banca' });
    // La fila llega rellena: 80 del objetivo y 8 de la vez pasada. No hay que teclear
    // nada para confirmar una serie igual a la anterior, que es el caso común.
    await screen.findByDisplayValue('8');

    await user.click(screen.getByRole('button', { name: 'Completar serie 1' }));

    const active = await store.workouts.getActive();
    expect(active?.sets.find((s) => s.id === 's-1')).toMatchObject({
      isCompleted: true,
      weightKg: 80,
      reps: 8,
      performedAt: '2026-08-24T18:00:00.000Z',
    });
  });

  it('cada serie se rellena con la suya de la vez pasada, no con la anterior de hoy', async () => {
    const user = userEvent.setup();
    const { store } = openSession();
    await screen.findByRole('heading', { name: 'Press de banca' });
    await screen.findByDisplayValue('8');

    await user.clear(screen.getByLabelText('Repeticiones'));
    await user.type(screen.getByLabelText('Repeticiones'), '10');
    await user.click(screen.getByRole('button', { name: 'Completar serie 1' }));

    // La segunda serie mantiene las 8 de la segunda serie de la vez pasada: se compara
    // por posición, igual que la referencia que la fila enseña.
    const active = await store.workouts.getActive();
    expect(active?.sets.find((s) => s.id === 's-2')).toMatchObject({ weightKg: 80, reps: 8 });
  });

  it('una serie más allá de las de la vez pasada copia la última que hiciste hoy', async () => {
    const user = userEvent.setup();
    const { store } = openSession();
    await screen.findByRole('heading', { name: 'Press de banca' });
    await screen.findByDisplayValue('8');

    await user.clear(screen.getByLabelText('Repeticiones'));
    await user.type(screen.getByLabelText('Repeticiones'), '11');
    await user.click(screen.getByRole('button', { name: 'Completar serie 1' }));

    // La vez pasada hubo 3 series, así que hacen falta dos extra para que la cuarta se
    // quede sin pareja por posición.
    await user.click(screen.getByRole('button', { name: 'Agregar serie' }));
    await user.click(screen.getByRole('button', { name: 'Agregar serie' }));

    await waitFor(async () => {
      const active = await store.workouts.getActive();
      const own = active!.sets
        .filter((s) => s.workoutExerciseId === 'we-1')
        .sort((a, b) => a.position - b.position);
      // La tercera sí tiene pareja: las 8 de la tercera de la vez pasada.
      expect(own[2]).toMatchObject({ reps: 8 });
      // La cuarta no, y copia lo último de hoy.
      expect(own[3]).toMatchObject({ reps: 11 });
    });
  });

  it('los campos llegan con el valor de verdad, no con un fantasma en gris', async () => {
    const { store } = openSession();
    await screen.findByRole('heading', { name: 'Press de banca' });

    // Las repeticiones salen de la vez pasada (3 × 75 × 8) y se escriben en el almacén:
    // lo que la fila enseña es lo que se va a guardar.
    expect(await screen.findByDisplayValue('8')).toHaveAttribute('aria-label', 'Repeticiones');
    expect(screen.getByLabelText('Peso')).toHaveValue('80');

    const active = await store.workouts.getActive();
    expect(active?.sets.find((s) => s.id === 's-1')).toMatchObject({ reps: 8, weightKg: 80 });
  });

  it('vaciar un campo a propósito no lo repone: una serie puede ir sin peso', async () => {
    const user = userEvent.setup();
    const { store } = openSession();
    await screen.findByRole('heading', { name: 'Press de banca' });
    await screen.findByDisplayValue('8');

    // Dominadas y fondos se registran sin peso. Si el prellenado lo repusiera, la app
    // estaría peleando contra el usuario.
    await user.clear(screen.getByLabelText('Peso'));
    await user.click(screen.getByRole('button', { name: 'Completar serie 1' }));

    const active = await store.workouts.getActive();
    expect(active?.sets.find((s) => s.id === 's-1')).toMatchObject({
      isCompleted: true,
      weightKg: null,
      reps: 8,
    });
  });

  it('sin repeticiones no deja completar: una serie vacía no cuenta para nada', async () => {
    const user = userEvent.setup();
    openSession();
    await screen.findByRole('heading', { name: 'Press de banca' });
    await screen.findByDisplayValue('8');

    await user.clear(screen.getByLabelText('Repeticiones'));

    expect(screen.getByRole('button', { name: 'Completar serie 1' })).toBeDisabled();
  });

  it('avisa del récord al superar el e1RM', async () => {
    const user = userEvent.setup();
    openSession();
    await screen.findByRole('heading', { name: 'Press de banca' });
    await screen.findByDisplayValue('8');

    await user.click(screen.getByRole('button', { name: 'Completar serie 1' }));

    // 80 × 8 supera el e1RM de 75 × 8 de la sesión anterior.
    expect(await screen.findByText('↑ récord')).toBeInTheDocument();
  });

  it('agrega una serie extra copiando el objetivo del día', async () => {
    const user = userEvent.setup();
    const { store } = openSession();
    await screen.findByRole('heading', { name: 'Press de banca' });

    await user.click(screen.getByRole('button', { name: 'Agregar serie' }));

    const active = await store.workouts.getActive();
    const own = active!.sets.filter((s) => s.workoutExerciseId === 'we-1');
    expect(own).toHaveLength(3);
    expect(own[2]).toMatchObject({
      position: 3,
      isCompleted: false,
      target: { repsMin: 6, repsMax: 8, weightKg: 80 },
    });
  });

  it('cerrar la app a media serie y volver continúa en el mismo lugar', async () => {
    const user = userEvent.setup();
    const { store, view } = openSession();
    await screen.findByRole('heading', { name: 'Press de banca' });

    await user.type(screen.getByLabelText('Repeticiones'), '8');
    await user.click(screen.getByRole('button', { name: 'Completar serie 1' }));

    // "Cerrar la app": se desmonta todo. El estado vivía en el almacén, no en React.
    view.unmount();
    openSession(store);

    await screen.findByRole('heading', { name: 'Press de banca' });
    const rows = screen.getAllByRole('listitem');
    expect(rows[0]).toHaveAttribute('data-state', 'completada');
    expect(rows[0]).toHaveTextContent('8');
    // Al volver, la siguiente pendiente ya está abierta: no hay que buscar dónde tocar.
    expect(rows[1]).toHaveAttribute('data-state', 'activa');
  });

  it('mantiene la pantalla encendida mientras dura la sesión', async () => {
    const { view, wakeLock } = openSession();
    await screen.findByRole('heading', { name: 'Press de banca' });
    expect(wakeLock.acquired).toBeGreaterThan(0);

    view.unmount();
    expect(wakeLock.released).toBeGreaterThan(0);
  });

  it('el menú de acciones agrega un ejercicio no planeado', async () => {
    const user = userEvent.setup();
    const { store } = openSession();
    await screen.findByRole('heading', { name: 'Press de banca' });

    await user.click(screen.getByRole('button', { name: 'Acciones de la sesión' }));
    await user.click(screen.getByRole('button', { name: 'Agregar ejercicio' }));
    const sheet = await screen.findByRole('dialog', { name: 'Agregar ejercicio' });
    await user.click(within(sheet).getByRole('button', { name: 'Fondos' }));

    const active = await store.workouts.getActive();
    expect(active?.exercises.map((e) => e.exerciseName)).toEqual([
      'Press de banca',
      'Remo con barra',
      'Fondos',
    ]);
  });

  it('sustituir conserva lo completado del ejercicio saliente', async () => {
    const user = userEvent.setup();
    const { store } = openSession();
    await screen.findByRole('heading', { name: 'Press de banca' });

    await user.type(screen.getByLabelText('Repeticiones'), '8');
    await user.click(screen.getByRole('button', { name: 'Completar serie 1' }));

    await user.click(screen.getByRole('button', { name: 'Acciones de la sesión' }));
    await user.click(screen.getByRole('button', { name: 'Sustituir ejercicio' }));
    const sheet = await screen.findByRole('dialog', { name: 'Sustituir por' });
    await user.click(within(sheet).getByRole('button', { name: 'Fondos' }));

    const active = await store.workouts.getActive();
    const names = active!.exercises.map((e) => e.exerciseName);
    expect(names).toContain('Press de banca');
    expect(names).toContain('Fondos');
    expect(active!.sets.filter((s) => s.workoutExerciseId === 'we-1')).toHaveLength(1);
  });

  it('terminar cierra la sesión y abre el resumen', async () => {
    const user = userEvent.setup();
    const { store } = openSession();
    await screen.findByRole('heading', { name: 'Press de banca' });

    await user.click(screen.getByRole('button', { name: 'Acciones de la sesión' }));
    await user.click(screen.getByRole('button', { name: 'Terminar entrenamiento' }));

    // Terminar lleva al resumen, no al feed: el trabajo del día se ve una vez.
    expect(await screen.findByRole('heading', { name: 'Sesión terminada' })).toBeInTheDocument();
    expect(await store.workouts.getActive()).toBeNull();
  });

  it('salir de la pantalla no termina la sesión', async () => {
    const user = userEvent.setup();
    const { store } = openSession();
    await screen.findByRole('heading', { name: 'Press de banca' });

    await user.click(screen.getByRole('link', { name: 'Volver a Hoy' }));

    expect(await screen.findByRole('heading', { name: 'Hoy' })).toBeInTheDocument();
    expect(await store.workouts.getActive()).not.toBeNull();
    expect(screen.getByRole('link', { name: /Continuar Torso A/ })).toBeInTheDocument();
  });

  it('sin sesión en curso lo dice', async () => {
    renderApp('/session/w-1');
    expect(await screen.findByText('No hay ninguna sesión en curso')).toBeInTheDocument();
  });
});

describe('temporizador de descanso', () => {
  /**
   * La hoja del descanso se carga con `lazy`, así que la primera prueba que la abre paga
   * la importación del módulo. El segundo por omisión de `findBy*` no alcanza bajo carga
   * y el fallo era "no encuentro el grupo" en lugar de un tiempo agotado, que es peor de
   * leer. Estos márgenes son de la carga diferida, no de la app.
   */
  const LAZY = { timeout: 5000 };

  /** Deja la primera serie lista y la completa, que es lo que arranca el descanso. */
  const completeFirstSet = async (user: ReturnType<typeof userEvent.setup>) => {
    await screen.findByRole('heading', { name: 'Press de banca' });
    await user.type(screen.getByLabelText('Repeticiones'), '8');
    await user.click(screen.getByRole('button', { name: 'Completar serie 1' }));
  };

  it('arranca solo al completar una serie, con el descanso del ejercicio', async () => {
    const user = userEvent.setup();
    openSession();
    await screen.findByRole('heading', { name: 'Press de banca' });

    // La barra existe desde el principio, en reposo: el botón de descanso no depende
    // de haber completado nada.
    expect(await screen.findByRole('status')).toHaveTextContent('Descanso');

    await completeFirstSet(user);

    // 180 s es el descanso congelado en el ejercicio de la sesión.
    expect(await screen.findByRole('status')).toHaveTextContent('3:00');
  });

  it('sumar y restar mueven el objetivo, y saltar lo apaga', async () => {
    const user = userEvent.setup();
    openSession();
    await completeFirstSet(user);
    await screen.findByRole('status');

    await user.click(screen.getByRole('button', { name: 'Agregar 15 segundos' }));
    expect(screen.getByRole('status')).toHaveTextContent('3:15');

    await user.click(screen.getByRole('button', { name: 'Quitar 15 segundos' }));
    expect(screen.getByRole('status')).toHaveTextContent('3:00');

    await user.click(screen.getByRole('button', { name: 'Saltar el descanso' }));
    expect(screen.getByRole('status')).toHaveTextContent('Descanso');
  });

  it('el botón de descanso abre la hoja con los presets sin haber completado nada', async () => {
    const user = userEvent.setup();
    openSession();
    await screen.findByRole('heading', { name: 'Press de banca' });

    await user.click(await screen.findByRole('button', { name: /Descansar 3:00/ }));

    const presets = await screen.findByRole('radiogroup', { name: 'Duración del descanso' }, LAZY);
    expect(presets).toBeInTheDocument();
    // Los siete presets, y el del ejercicio marcado.
    expect(screen.getByRole('radio', { name: '3:00' })).toHaveAttribute('data-state', 'on');
    expect(screen.getByRole('radio', { name: '0:30' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: '5:00' })).toBeInTheDocument();
  }, 15_000);

  it('elegir un preset arranca el descanso y lo deja fijado en el ejercicio', async () => {
    const user = userEvent.setup();
    openSession();
    await screen.findByRole('heading', { name: 'Press de banca' });

    await user.click(await screen.findByRole('button', { name: /Descansar 3:00/ }));
    await user.click(await screen.findByRole('radio', { name: '1:00' }, LAZY));

    // Arranca de inmediato, sin un segundo toque de "iniciar".
    expect(screen.getByRole('status')).toHaveTextContent('1:00');

    // Y quedó guardado: al saltar desde la hoja —la barra de atrás queda inerte
    // mientras el cajón está abierto—, vuelve a reposo ofreciendo 1:00 y no los 180 s
    // que traía la rutina.
    await user.click(screen.getByRole('button', { name: 'Saltar' }));
    expect(await screen.findByRole('button', { name: /Descansar 1:00/ })).toBeInTheDocument();
  }, 15_000);
});
