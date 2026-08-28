import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { Plus } from 'lucide-react';
import { useContainer, useUseCases } from '../app/useContainer';
import { useWatch } from '../hooks/useWatch';
import { ErrorText } from '../components/ErrorText';
import { EmptyState, Screen } from '../components/Screen';
import { Sheet } from '../components/Sheet';

const NewRoutineSheet = ({ onClose }: { onClose: () => void }) => {
  const { createRoutine } = useUseCases();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [error, setError] = useState<unknown>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    try {
      const id = await createRoutine({ name });
      onClose();
      await navigate(`/routines/${id}`);
    } catch (caught) {
      setError(caught);
    }
  };

  return (
    <Sheet title="Nueva rutina" onClose={onClose}>
      <form className="form" onSubmit={(event) => void submit(event)}>
        <label className="field">
          <span>Nombre</span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoFocus
            required
          />
        </label>
        <ErrorText error={error} />
        <button type="submit" className="button button--primary">
          Crear rutina
        </button>
      </form>
    </Sheet>
  );
};

export const RoutinesPage = () => {
  const { store } = useContainer();
  const routines = useWatch(() => store.routines.watchAll(), [], [store]);
  const [creating, setCreating] = useState(false);

  return (
    <Screen
      title="Rutinas"
      action={
        <button
          type="button"
          aria-label="Nueva rutina"
          className="icon-link"
          onClick={() => setCreating(true)}
        >
          <Plus size={22} aria-hidden="true" />
        </button>
      }
    >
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

      {creating && <NewRoutineSheet onClose={() => setCreating(false)} />}
    </Screen>
  );
};
