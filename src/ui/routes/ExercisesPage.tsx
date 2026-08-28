import { useContainer } from '../app/useContainer';
import { useWatch } from '../hooks/useWatch';
import { EmptyState, Screen } from '../components/Screen';

export const ExercisesPage = () => {
  const { store } = useContainer();
  const exercises = useWatch(() => store.exercises.watchAll(), [], [store]);

  return (
    <Screen title="Ejercicios">
      {exercises.length === 0 ? (
        <EmptyState text="Agrega un ejercicio para armar tus rutinas" />
      ) : (
        <ul className="row-list">
          {exercises.map((exercise) => (
            <li key={exercise.id} className="row">
              {exercise.name}
            </li>
          ))}
        </ul>
      )}
    </Screen>
  );
};
