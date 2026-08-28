import { Link } from 'react-router';
import { useContainer } from '../app/useContainer';
import { useWatch } from '../hooks/useWatch';
import { EmptyState, Screen } from '../components/Screen';

export const RoutinesPage = () => {
  const { store } = useContainer();
  const routines = useWatch(() => store.routines.watchAll(), [], [store]);

  return (
    <Screen title="Rutinas">
      {routines.length === 0 ? (
        <EmptyState text="Crea una rutina para empezar" />
      ) : (
        <ul className="row-list">
          {routines.map((routine) => (
            <li key={routine.id}>
              <Link to={`/routines/${routine.id}`} className="row">
                {routine.name}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Screen>
  );
};
