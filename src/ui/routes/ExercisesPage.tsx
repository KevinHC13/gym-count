import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import type { Exercise } from '@/domain/models';
import { normalizeName } from '@/domain/rules/names';
import { useContainer } from '../app/useContainer';
import { useWatch } from '../hooks/useWatch';
import { EmptyState, Screen } from '../components/Screen';
import { ExerciseSheet } from './ExerciseSheet';

type SheetState = { open: false } | { open: true; exercise?: Exercise };

export const ExercisesPage = () => {
  const { store } = useContainer();
  const exercises = useWatch(() => store.exercises.watchAll(), [], [store]);
  const groups = useWatch(() => store.groups.watchAll(), [], [store]);
  const [query, setQuery] = useState('');
  const [sheet, setSheet] = useState<SheetState>({ open: false });

  /** Agrupados por grupo muscular, en el orden del catálogo. Ver documento 05 §4.6. */
  const sections = useMemo(() => {
    const needle = normalizeName(query);
    const matching = exercises.filter((e) => normalizeName(e.name).includes(needle));
    return groups
      .map((group) => ({ group, items: matching.filter((e) => e.groupId === group.id) }))
      .filter((section) => section.items.length > 0);
  }, [exercises, groups, query]);

  return (
    <Screen
      title="Ejercicios"
      action={
        <button
          type="button"
          aria-label="Nuevo ejercicio"
          className="icon-link"
          onClick={() => setSheet({ open: true })}
        >
          <Plus size={22} aria-hidden="true" />
        </button>
      }
    >
      <input
        type="search"
        className="search"
        placeholder="Buscar"
        aria-label="Buscar ejercicio"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />

      {sections.length === 0 ? (
        <EmptyState
          text={
            exercises.length === 0
              ? 'Agrega un ejercicio para armar tus rutinas'
              : 'Ningún ejercicio coincide con la búsqueda'
          }
        />
      ) : (
        sections.map(({ group, items }) => (
          <section key={group.id}>
            <h2 className="section-title unit">{group.name}</h2>
            <ul className="row-list">
              {items.map((exercise) => (
                <li key={exercise.id}>
                  <button
                    type="button"
                    className="row row--button"
                    onClick={() => setSheet({ open: true, exercise })}
                  >
                    <span>{exercise.name}</span>
                    {exercise.isUnilateral && <span className="unit">unilateral</span>}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}

      {sheet.open && (
        <ExerciseSheet
          groups={groups}
          exercise={sheet.exercise}
          onClose={() => setSheet({ open: false })}
        />
      )}
    </Screen>
  );
};
