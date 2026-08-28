import { Link } from 'react-router';
import { Settings } from 'lucide-react';
import { useContainer } from '../app/useContainer';
import { useWatch } from '../hooks/useWatch';
import { EmptyState, Screen } from '../components/Screen';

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
              <Link to={`/session/${workout.id}`} className="row">
                <span>{workout.routineName ?? 'Sesión libre'}</span>
                <span className="unit">{workout.effectiveSetCount} series</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Screen>
  );
};
