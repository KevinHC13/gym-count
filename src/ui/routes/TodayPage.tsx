import { Link } from 'react-router';
import { Settings } from 'lucide-react';
import { useContainer } from '../app/useContainer';
import { useWatch } from '../hooks/useWatch';
import { EmptyState, Screen } from '../components/Screen';

const shortDate = (iso: string): string =>
  new Intl.DateTimeFormat('es-MX', { weekday: 'short', day: 'numeric' }).format(new Date(iso));

const durationOf = (workout: { startedAt: string; endedAt: string | null }): string => {
  if (workout.endedAt === null) return 'en curso';
  const minutes = Math.round(
    (new Date(workout.endedAt).getTime() - new Date(workout.startedAt).getTime()) / 60_000,
  );
  return `${minutes} min`;
};

export const TodayPage = () => {
  const { store } = useContainer();
  const recent = useWatch(() => store.workouts.watchRecent(10), [], [store]);
  const active = useWatch(() => store.workouts.watchActive(), null, [store]);

  return (
    <Screen
      title="Hoy"
      action={
        <Link to="/settings" aria-label="Ajustes" className="icon-link">
          <Settings size={20} aria-hidden="true" />
        </Link>
      }
    >
      {active && (
        <Link to={`/session/${active.header.id}`} className="button button--primary">
          Continuar {active.header.routineName ?? 'sesión libre'}
        </Link>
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
      )}
    </Screen>
  );
};
