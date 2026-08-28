import { useMemo, useState } from 'react';
import type { Exercise } from '@/domain/models';
import { normalizeName } from '@/domain/rules/names';
import { useContainer } from '../app/useContainer';
import { useWatch } from '../hooks/useWatch';
import { Sheet } from './Sheet';

/**
 * Elegir un ejercicio del catálogo. Es la misma tarea desde la rutina y desde la
 * sesión, así que es el mismo componente: una lista plana en orden alfabético obligaba
 * a recorrer diecinueve nombres para encontrar uno, y en la pantalla de Ejercicios ya
 * se busca y se agrupa por músculo. Ver documento 05 §4.6.
 */
export const ExercisePicker = ({
  title,
  exercises,
  onPick,
  onClose,
}: {
  title: string;
  exercises: Exercise[];
  onPick: (exercise: Exercise) => void;
  onClose: () => void;
}) => {
  const { store } = useContainer();
  const groups = useWatch(() => store.groups.watchAll(), [], [store]);
  const [query, setQuery] = useState('');

  const sections = useMemo(() => {
    const needle = normalizeName(query);
    const matching = exercises.filter((exercise) => normalizeName(exercise.name).includes(needle));
    return groups
      .map((group) => ({ group, items: matching.filter((e) => e.groupId === group.id) }))
      .filter((section) => section.items.length > 0);
  }, [exercises, groups, query]);

  return (
    <Sheet title={title} onClose={onClose}>
      <div>
        <input
          type="search"
          className="search picker__search"
          placeholder="Buscar"
          aria-label="Buscar ejercicio"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          autoFocus
        />

        {sections.length === 0 ? (
          <p className="empty-state">Ningún ejercicio coincide con la búsqueda</p>
        ) : (
          sections.map(({ group, items }) => (
            <section key={group.id} className="picker__group">
              <h3 className="eyebrow">{group.name}</h3>
              <ul className="row-list">
                {items.map((exercise) => (
                  <li key={exercise.id}>
                    <button
                      type="button"
                      className="row row--button"
                      onClick={() => onPick(exercise)}
                    >
                      {exercise.name}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </div>
    </Sheet>
  );
};
