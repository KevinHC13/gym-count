import { useState } from 'react';
import { useParams } from 'react-router';
import type { LoggedSet, WorkoutId } from '@/domain/models';
import { roundTonnage, roundWeight, toDisplay } from '@/domain/rules/units';
import { isEffective, setTonnage } from '@/domain/rules/volume';
import { useContainer, useUseCases } from '../app/useContainer';
import { useLoad } from '../hooks/useLoad';
import { useWatch } from '../hooks/useWatch';
import { NumberField } from '../components/NumberField';
import { Screen } from '../components/Screen';
import { Sheet } from '../components/Sheet';

const longDate = (iso: string): string =>
  new Intl.DateTimeFormat('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date(iso));

const durationOf = (startedAt: string, endedAt: string | null): string => {
  if (endedAt === null) return 'en curso';
  const minutes = Math.round(
    (new Date(endedAt).getTime() - new Date(startedAt).getTime()) / 60_000,
  );
  return `${minutes} min`;
};

/** Detalle de una sesión pasada, editable. Corregir el peso de una serie de la semana
 * pasada es de las cosas que más se necesitan y casi ninguna app deja hacer. */
export const WorkoutDetailPage = () => {
  const { id } = useParams();
  const workoutId = id as WorkoutId;
  const { store } = useContainer();
  const { editPastSet } = useUseCases();

  const settings = useWatch(() => store.settings.watch(), null, [store]);
  const loaded = useLoad(() => store.workouts.getFull(workoutId), [store, workoutId]);
  const [editing, setEditing] = useState<LoggedSet | null>(null);

  const back = { to: '/', label: 'Hoy' };

  if (!settings) return <Screen title="Sesión" back={back} />;
  if (!loaded.value)
    return (
      <Screen title="Sesión" back={back}>
        Esa sesión ya no existe
      </Screen>
    );

  const { header, exercises, sets } = loaded.value;
  const unilateralBy = new Map(exercises.map((e) => [e.exerciseId, e.isUnilateral]));
  const effective = sets.filter(isEffective);
  const tonnageKg = sets.reduce(
    (sum, set) => sum + setTonnage(set, unilateralBy.get(set.exerciseId) ?? false),
    0,
  );

  const save = async (patch: { weightKg?: number | null; reps?: number | null }) => {
    if (!editing) return;
    await editPastSet(editing.id, patch);
    setEditing(null);
    loaded.reload();
  };

  return (
    <Screen title={header.routineName ?? 'Sesión libre'} back={back}>
      <p className="unit">
        {longDate(header.startedAt)} · {durationOf(header.startedAt, header.endedAt)} ·{' '}
        {effective.length} series · {roundTonnage(toDisplay(tonnageKg, settings.unit))}{' '}
        {settings.unit}
      </p>

      {exercises.map((exercise) => (
        <section key={exercise.id}>
          <h2 className="section-title">{exercise.exerciseName}</h2>
          <ul className="row-list">
            {sets
              .filter((set) => set.workoutExerciseId === exercise.id)
              .map((set, index) => (
                <li key={set.id}>
                  <button type="button" className="row row--button" onClick={() => setEditing(set)}>
                    <span className="unit">{set.setType === 'warmup' ? 'C' : index + 1}</span>
                    <span className="num">
                      {set.weightKg === null
                        ? '—'
                        : roundWeight(toDisplay(set.weightKg, settings.unit))}{' '}
                      {settings.unit} × {set.reps ?? '—'}
                    </span>
                  </button>
                </li>
              ))}
          </ul>
        </section>
      ))}

      {editing && (
        <Sheet title="Editar serie" onClose={() => setEditing(null)}>
          <div className="form">
            <NumberField
              label="Peso"
              unit={settings.unit}
              value={editing.weightKg}
              step={settings.weightIncrementKg}
              onChange={(weightKg) => setEditing({ ...editing, weightKg })}
            />
            <NumberField
              label="Repeticiones"
              value={editing.reps}
              step={1}
              mode="numeric"
              onChange={(reps) => setEditing({ ...editing, reps })}
            />
            <button
              type="button"
              className="button button--primary"
              onClick={() => void save({ weightKg: editing.weightKg, reps: editing.reps })}
            >
              Guardar serie
            </button>
          </div>
        </Sheet>
      )}
    </Screen>
  );
};
