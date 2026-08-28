import { describe, it, expect } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { makeMemoryStore } from '@/adapters/memory';
import type { ExerciseId, GroupId, RoutineId } from '@/domain/models';
import type { LocalStore } from '@/ports';
import { aGroup, aRoutine, anExercise } from '@/testing/factories';
import { renderApp } from '@/testing/renderApp';

const CHEST = 'g-chest' as GroupId;
const CATALOG = ['Press de banca', 'Aperturas', 'Fondos', 'Extensión con cuerda', 'Remo'];

const makeStore = () =>
  makeMemoryStore({
    groups: [aGroup({ id: CHEST, name: 'Pecho' })],
    exercises: CATALOG.map((name, index) =>
      anExercise({ id: `ex-${index}` as ExerciseId, groupId: CHEST, name }),
    ),
    routines: [aRoutine({ id: 'rt-1' as RoutineId, name: 'Torso A' })],
  });

/** Monta la app en la ruta dada. Se puede volver a montar con el mismo almacén, que es
 * lo que hace un "recargar la página". */
const mount = (store: LocalStore, path: string) => renderApp(path, {}, { store }).view;

const addExercise = async (user: ReturnType<typeof userEvent.setup>, name: string) => {
  await user.click(screen.getByRole('button', { name: 'Agregar ejercicio' }));
  const sheet = await screen.findByRole('dialog', { name: 'Agregar ejercicio' });
  await user.click(within(sheet).getByRole('button', { name }));
};

describe('detalle de rutina', () => {
  it('arma una rutina de 4 ejercicios con series y objetivos, reordena y sobrevive a la recarga', async () => {
    const user = userEvent.setup();
    const store = makeStore();
    const view = mount(store, '/routines/rt-1');

    await screen.findByRole('heading', { name: 'Torso A' });

    for (const name of CATALOG.slice(0, 4)) await addExercise(user, name);
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(
      CATALOG.slice(0, 4),
    );

    // Dos series más en el primer ejercicio, con objetivos.
    const benchSection = screen
      .getByRole('heading', { name: 'Press de banca' })
      .closest('section')!;
    await user.click(within(benchSection).getByRole('button', { name: 'Agregar serie' }));
    await user.click(within(benchSection).getByRole('button', { name: 'Agregar serie' }));

    const reps = screen.getByLabelText('Serie 1 de Press de banca: repeticiones');
    await user.clear(reps);
    await user.type(reps, '8');

    // Reordenar: Aperturas sube al primer lugar.
    await user.click(screen.getByRole('button', { name: 'Subir Aperturas' }));

    await user.click(screen.getByRole('button', { name: 'Guardar rutina' }));
    expect(await screen.findByText('Rutina guardada')).toBeInTheDocument();

    // "Recargar la página": se desmonta todo y se vuelve a montar sobre el mismo almacén.
    view.unmount();
    mount(store, '/routines/rt-1');

    await screen.findByRole('heading', { name: 'Torso A' });
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Aperturas',
      'Press de banca',
      'Fondos',
      'Extensión con cuerda',
    ]);
    expect(screen.getByLabelText('Serie 1 de Press de banca: repeticiones')).toHaveValue('8');
    expect(screen.getByLabelText('Serie 3 de Press de banca: repeticiones')).toBeInTheDocument();
    // Interacción larga: se le da margen para no depender de la carga de la máquina.
  }, 20_000);

  it('la rutina solo pide repeticiones: ni peso ni mínimo', async () => {
    const user = userEvent.setup();
    const store = makeStore();
    mount(store, '/routines/rt-1');
    await screen.findByRole('heading', { name: 'Torso A' });
    await addExercise(user, 'Press de banca');

    expect(screen.getByLabelText('Serie 1 de Press de banca: repeticiones')).toBeInTheDocument();
    expect(screen.queryByLabelText(/repeticiones mínimas/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/: peso/)).not.toBeInTheDocument();

    const reps = screen.getByLabelText('Serie 1 de Press de banca: repeticiones');
    await user.clear(reps);
    await user.type(reps, '8');
    await user.click(screen.getByRole('button', { name: 'Guardar rutina' }));
    await screen.findByText('Rutina guardada');

    const saved = await store.routines.getFull('rt-1' as RoutineId);
    expect(saved?.sets[0]?.target).toEqual({ repsMin: null, repsMax: 8, weightKg: null });
  });

  it('quitar un ejercicio se lleva sus series', async () => {
    const user = userEvent.setup();
    const store = makeStore();
    mount(store, '/routines/rt-1');
    await screen.findByRole('heading', { name: 'Torso A' });

    await addExercise(user, 'Press de banca');
    await addExercise(user, 'Fondos');
    await user.click(screen.getByRole('button', { name: 'Quitar Press de banca' }));
    await user.click(screen.getByRole('button', { name: 'Guardar rutina' }));
    await screen.findByText('Rutina guardada');

    const saved = await store.routines.getFull('rt-1' as RoutineId);
    expect(saved?.exercises).toHaveLength(1);
    expect(saved?.sets).toHaveLength(1);
  });

  it('duplicar deja una copia independiente', async () => {
    const user = userEvent.setup();
    const store = makeStore();
    mount(store, '/routines/rt-1');
    await screen.findByRole('heading', { name: 'Torso A' });

    await addExercise(user, 'Press de banca');
    await user.click(screen.getByRole('button', { name: 'Guardar rutina' }));
    await screen.findByText('Rutina guardada');
    await user.click(screen.getByRole('button', { name: /Duplicar/ }));

    expect(await screen.findByRole('heading', { name: 'Torso A (copia)' })).toBeInTheDocument();
    expect(await store.routines.list()).toHaveLength(2);
  });

  it('archivar la saca de la lista', async () => {
    const user = userEvent.setup();
    const store = makeStore();
    mount(store, '/routines/rt-1');
    await screen.findByRole('heading', { name: 'Torso A' });

    await user.click(screen.getByRole('button', { name: 'Archivar' }));
    // Archivar no tiene deshacer: pregunta antes.
    const confirm = await screen.findByRole('dialog', { name: 'Archivar la rutina' });
    await user.click(within(confirm).getByRole('button', { name: 'Archivar' }));

    expect(await screen.findByRole('heading', { name: 'Rutinas' })).toBeInTheDocument();
    expect(screen.getByText('Crea una rutina para empezar')).toBeInTheDocument();
  });

  it('Empezar congela la rutina y abre la sesión', async () => {
    const user = userEvent.setup();
    const store = makeStore();
    mount(store, '/routines/rt-1');
    await screen.findByRole('heading', { name: 'Torso A' });

    await addExercise(user, 'Press de banca');
    await user.click(screen.getByRole('button', { name: 'Guardar rutina' }));
    await screen.findByText('Rutina guardada');
    await user.click(screen.getByRole('button', { name: 'Empezar' }));

    // La sesión es pantalla completa: se reconoce por su salida, no por el título, que
    // comparte con el detalle de la rutina.
    expect(await screen.findByRole('link', { name: 'Volver a Hoy' })).toBeInTheDocument();
    const active = await store.workouts.getActive();
    expect(active?.exercises.map((e) => e.exerciseName)).toEqual(['Press de banca']);
    expect(active?.sets).toHaveLength(1);
  });

  it('avisa en español si ya hay una sesión en curso', async () => {
    const user = userEvent.setup();
    const store = makeStore();
    mount(store, '/routines/rt-1');
    await screen.findByRole('heading', { name: 'Torso A' });

    // Una rutina vacía no se puede empezar: primero tiene que tener algo que capturar.
    await addExercise(user, 'Press de banca');
    await user.click(screen.getByRole('button', { name: 'Empezar' }));
    await screen.findByRole('link', { name: 'Volver a Hoy' });

    // Segunda vez, ya con sesión activa: el caso de uso lanza y la pantalla lo traduce.
    mount(store, '/routines/rt-1');
    const [detail] = await screen.findAllByRole('button', { name: 'Empezar' });
    await user.click(detail!);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Ya tienes una sesión en curso. Termínala o abandónala primero',
    );
  });
});

describe('lista de rutinas', () => {
  it('crea una rutina y entra a su detalle', async () => {
    const user = userEvent.setup();
    const store = makeMemoryStore();
    mount(store, '/routines');

    await user.click(await screen.findByRole('button', { name: 'Nueva rutina' }));
    const sheet = screen.getByRole('dialog', { name: 'Nueva rutina' });
    await user.type(within(sheet).getByLabelText('Nombre'), 'Pierna B');
    await user.click(within(sheet).getByRole('button', { name: 'Crear rutina' }));

    expect(await screen.findByRole('heading', { name: 'Pierna B' })).toBeInTheDocument();
    expect(await store.routines.list()).toHaveLength(1);
  });
});

describe('valores por omisión al planear', () => {
  it('una serie nueva nace con 12 repeticiones', async () => {
    const user = userEvent.setup();
    const store = makeStore();
    mount(store, '/routines/rt-1');
    await screen.findByRole('heading', { name: 'Torso A' });

    await addExercise(user, 'Press de banca');
    expect(screen.getByLabelText('Serie 1 de Press de banca: repeticiones')).toHaveValue('12');

    // Y la siguiente hereda lo que tenga la anterior, no el valor por omisión.
    const section = screen.getByRole('heading', { name: 'Press de banca' }).closest('section')!;
    const reps = screen.getByLabelText('Serie 1 de Press de banca: repeticiones');
    await user.clear(reps);
    await user.type(reps, '5');
    await user.click(within(section).getByRole('button', { name: 'Agregar serie' }));

    expect(screen.getByLabelText('Serie 2 de Press de banca: repeticiones')).toHaveValue('5');
  });
});

describe('cambios sin guardar', () => {
  it('salir con cambios pendientes ofrece guardarlos antes', async () => {
    const user = userEvent.setup();
    const store = makeStore();
    mount(store, '/routines/rt-1');
    await screen.findByRole('heading', { name: 'Torso A' });

    await addExercise(user, 'Press de banca');
    await user.click(screen.getByRole('link', { name: 'Volver a rutinas' }));

    const guard = await screen.findByRole('dialog', { name: 'Cambios sin guardar' });
    await user.click(within(guard).getByRole('button', { name: 'Guardar y salir' }));

    expect(await screen.findByRole('heading', { name: 'Rutinas' })).toBeInTheDocument();
    expect((await store.routines.getFull('rt-1' as RoutineId))?.exercises).toHaveLength(1);
  });

  it('sin cambios no estorba al salir', async () => {
    const user = userEvent.setup();
    const store = makeStore();
    mount(store, '/routines/rt-1');
    await screen.findByRole('heading', { name: 'Torso A' });

    await user.click(screen.getByRole('link', { name: 'Volver a rutinas' }));

    expect(await screen.findByRole('heading', { name: 'Rutinas' })).toBeInTheDocument();
  });

  it('una rutina vacía no se puede empezar: primero pide ejercicios', async () => {
    const store = makeStore();
    mount(store, '/routines/rt-1');
    await screen.findByRole('heading', { name: 'Torso A' });

    expect(screen.queryByRole('button', { name: 'Empezar' })).not.toBeInTheDocument();
    expect(screen.getByText('Esta rutina todavía no tiene ejercicios')).toBeInTheDocument();
  });
});

describe('jerarquía de acciones', () => {
  it('Empezar va antes que las series; duplicar y archivar, al final', async () => {
    const user = userEvent.setup();
    const store = makeStore();
    mount(store, '/routines/rt-1');
    await screen.findByRole('heading', { name: 'Torso A' });
    await addExercise(user, 'Press de banca');

    const buttons = screen.getAllByRole('button').map((b) => b.textContent);
    const orden = (texto: string) => buttons.findIndex((t) => t?.includes(texto));

    expect(orden('Empezar')).toBeLessThan(orden('Agregar serie'));
    expect(orden('Guardar rutina')).toBeLessThan(orden('Duplicar'));
    expect(orden('Duplicar')).toBeLessThan(orden('Archivar'));
  });

  it('Empezar guarda lo que esté sin guardar antes de congelar la sesión', async () => {
    const user = userEvent.setup();
    const store = makeStore();
    mount(store, '/routines/rt-1');
    await screen.findByRole('heading', { name: 'Torso A' });

    // Se agrega un ejercicio y se arranca sin pasar por "Guardar rutina".
    await addExercise(user, 'Press de banca');
    await user.click(screen.getByRole('button', { name: 'Empezar' }));

    await screen.findByRole('link', { name: 'Volver a Hoy' });
    const active = await store.workouts.getActive();
    expect(active?.exercises.map((e) => e.exerciseName)).toEqual(['Press de banca']);
    expect((await store.routines.getFull('rt-1' as RoutineId))?.exercises).toHaveLength(1);
  });
});
