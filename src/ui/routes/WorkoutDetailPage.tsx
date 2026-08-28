import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import type { LoggedSet, WorkoutId, WorkoutWithChildren } from '@/domain/models';
import { roundE1rm, roundTonnage, roundWeight, toDisplay } from '@/domain/rules/units';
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

interface Achieved {
  exerciseName: string;
  label: string;
}

/**
 * Resumen al terminar (documento 05 §4.4). Los récords se derivan del historial, así que
 * uno es "de hoy" cuando la serie que lo sostiene es de esta sesión: no hace falta
 * guardar nada al cerrar la sesión para saberlo.
 *
 * Es el único momento en que la app celebra algo, y lo hace con un número y un color.
 */
const SummaryBlock = ({
  workout,
  unit,
  tonnageKg,
  effectiveCount,
}: {
  workout: WorkoutWithChildren;
  unit: 'kg' | 'lb';
  tonnageKg: number;
  effectiveCount: number;
}) => {
  const { getPersonalRecords } = useUseCases();

  const records = useLoad(async (): Promise<Achieved[]> => {
    const ownSetIds = new Set(workout.sets.map((set) => set.id));
    const found: Achieved[] = [];
    for (const exercise of workout.exercises) {
      const personal = await getPersonalRecords(exercise.exerciseId);
      if (personal.bestE1rm && ownSetIds.has(personal.bestE1rm.set.id)) {
        found.push({
          exerciseName: exercise.exerciseName,
          label: `${roundE1rm(toDisplay(personal.bestE1rm.value, unit))} ${unit} e1RM`,
        });
      } else if (personal.maxWeight && ownSetIds.has(personal.maxWeight.set.id)) {
        found.push({
          exerciseName: exercise.exerciseName,
          label: `${roundWeight(toDisplay(personal.maxWeight.value, unit))} ${unit}`,
        });
      }
    }
    return found;
  }, [workout.header.id, unit]);

  return (
    <>
      <div className="summary-stats">
        <div className="summary-stat">
          <span className="num summary-stat__value">
            {durationOf(workout.header.startedAt, workout.header.endedAt).replace(' min', '')}
          </span>
          <span className="unit">minutos</span>
        </div>
        <div className="summary-stat">
          <span className="num summary-stat__value">{effectiveCount}</span>
          <span className="unit">series</span>
        </div>
        <div className="summary-stat">
          <span className="num summary-stat__value">
            {roundTonnage(toDisplay(tonnageKg, unit))}
          </span>
          <span className="unit">{unit} de tonelaje</span>
        </div>
      </div>

      {(records.value ?? []).length > 0 && (
        <section>
          <h2 className="eyebrow">Récords de hoy</h2>
          <ul className="row-list">
            {(records.value ?? []).map((record) => (
              <li key={`${record.exerciseName}-${record.label}`} className="row">
                <span>{record.exerciseName}</span>
                <span className="num summary-record">↑ {record.label}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
};

/** Detalle de una sesión pasada, editable. Corregir el peso de una serie de la semana
 * pasada es de las cosas que más se necesitan y casi ninguna app deja hacer. */
export const WorkoutDetailPage = () => {
  const { id } = useParams();
  const workoutId = id as WorkoutId;
  const [params] = useSearchParams();
  const isSummary = params.get('resumen') === '1';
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
    <Screen
      title={isSummary ? 'Sesión terminada' : (header.routineName ?? 'Sesión libre')}
      subtitle={isSummary ? (header.routineName ?? 'Sesión libre') : undefined}
      back={back}
    >
      {isSummary ? (
        <SummaryBlock
          workout={loaded.value}
          unit={settings.unit}
          tonnageKg={tonnageKg}
          effectiveCount={effective.length}
        />
      ) : (
        <p className="unit">
          {longDate(header.startedAt)} · {durationOf(header.startedAt, header.endedAt)} ·{' '}
          {effective.length} series · {roundTonnage(toDisplay(tonnageKg, settings.unit))}{' '}
          {settings.unit}
        </p>
      )}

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

      {/* Documento 05 §4.4: un solo botón, al final de lo que se acaba de hacer. */}
      {isSummary && (
        <Link to="/" className="button button--primary">
          Listo
        </Link>
      )}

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
              unit="reps"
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
