import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Settings } from 'lucide-react';
import { weekKey } from '@/domain/rules/week';
import { useContainer, useUseCases } from '../app/useContainer';
import { useLoad } from '../hooks/useLoad';
import { useWatch } from '../hooks/useWatch';
import { ErrorText } from '../components/ErrorText';
import { EmptyState, Screen } from '../components/Screen';
import { Sheet } from '../components/Sheet';

const shortDate = (iso: string): string =>
  new Intl.DateTimeFormat('es-MX', { weekday: 'short', day: 'numeric' }).format(new Date(iso));

const longDate = (iso: string): string =>
  new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }).format(
    new Date(iso),
  );

const durationOf = (workout: { startedAt: string; endedAt: string | null }): string => {
  if (workout.endedAt === null) return 'en curso';
  const minutes = Math.round(
    (new Date(workout.endedAt).getTime() - new Date(workout.startedAt).getTime()) / 60_000,
  );
  return `${minutes} min`;
};

/**
 * Elegir con qué entrenar. Vive en Hoy porque empezar es la acción del día: llegar a
 * ella pasando por Rutinas, abrir la rutina y buscar el botón eran tres pantallas para
 * la única cosa que se hace al entrar al gimnasio.
 */
const StartSheet = ({ onClose }: { onClose: () => void }) => {
  const { store } = useContainer();
  const { startWorkout } = useUseCases();
  const navigate = useNavigate();
  const routines = useWatch(() => store.routines.watchAll(), [], [store]);
  const [error, setError] = useState<unknown>(null);

  const start = async (routineId: Parameters<typeof startWorkout>[0]) => {
    setError(null);
    try {
      const id = await startWorkout(routineId);
      onClose();
      await navigate(`/session/${id}`);
    } catch (caught) {
      setError(caught);
    }
  };

  return (
    <Sheet title="Empezar entrenamiento" onClose={onClose}>
      <ErrorText error={error} />
      {routines.length === 0 ? (
        <EmptyState
          text="Todavía no tienes rutinas"
          action={
            <Link to="/routines" className="button" onClick={onClose}>
              Crear una rutina
            </Link>
          }
        />
      ) : (
        <ul className="row-list">
          {routines.map((routine) => (
            <li key={routine.id}>
              <button
                type="button"
                className="row row--button"
                onClick={() => void start(routine.id)}
              >
                {routine.name}
              </button>
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="button" onClick={() => void start(null)}>
        Sesión libre
      </button>
    </Sheet>
  );
};

export const TodayPage = () => {
  const { store, clock } = useContainer();
  const { getWeeklyVolume } = useUseCases();
  const recent = useWatch(() => store.workouts.watchRecent(10), [], [store]);
  const active = useWatch(() => store.workouts.watchActive(), null, [store]);
  const settings = useWatch(() => store.settings.watch(), null, [store]);
  const [starting, setStarting] = useState(false);

  // Fija al montar: ver la nota de la pantalla de Progreso.
  const [today] = useState(() => clock.now());
  const from = new Date(new Date(today).getTime() - 7 * 86_400_000).toISOString();
  const volume = useLoad(() => getWeeklyVolume(from, today), [from, today]);

  // Series efectivas de la semana en curso, que es el dato con el que se decide si hoy
  // toca entrenar. Ver documento 05 §4.1.
  const thisWeek = settings
    ? (volume.value?.find((week) => week.week === weekKey(today, settings.timezone))?.total ?? 0)
    : 0;

  return (
    <Screen
      title="Hoy"
      subtitle={longDate(today)}
      action={
        <Link to="/settings" aria-label="Ajustes" className="icon-link">
          <Settings size={20} aria-hidden="true" />
        </Link>
      }
    >
      <div className="today-hero">
        <p className="today-hero__number num">{thisWeek}</p>
        <p className="today-hero__caption">series esta semana</p>
      </div>

      {active ? (
        <Link to={`/session/${active.header.id}`} className="button button--primary">
          Continuar {active.header.routineName ?? 'sesión libre'}
        </Link>
      ) : (
        <button type="button" className="button button--primary" onClick={() => setStarting(true)}>
          Empezar entrenamiento
        </button>
      )}

      {recent.length === 0 ? (
        <EmptyState
          text="Todavía no hay entrenamientos. Crea una rutina para empezar"
          action={
            <Link to="/routines" className="button">
              Ir a rutinas
            </Link>
          }
        />
      ) : (
        <section>
          <h2 className="eyebrow">Últimas sesiones</h2>
          <ul className="row-list">
            {recent.map((workout) => (
              <li key={workout.id}>
                <Link
                  to={
                    workout.status === 'in_progress'
                      ? `/session/${workout.id}`
                      : `/workouts/${workout.id}`
                  }
                  className="row"
                >
                  <span>
                    <span className="unit">{shortDate(workout.startedAt)}</span>{' '}
                    {workout.routineName ?? 'Sesión libre'}
                  </span>
                  <span className="unit">
                    {workout.effectiveSetCount} series · {durationOf(workout)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {starting && <StartSheet onClose={() => setStarting(false)} />}
    </Screen>
  );
};
