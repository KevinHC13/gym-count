import { Link, useParams } from 'react-router';
import type { ExerciseId } from '@/domain/models';
import { roundE1rm, roundWeight, toDisplay } from '@/domain/rules/units';
import { useContainer, useUseCases } from '../app/useContainer';
import { useLoad } from '../hooks/useLoad';
import { useWatch } from '../hooks/useWatch';
import { ProgressChart } from '../components/ProgressChart';
import { EmptyState, Screen } from '../components/Screen';

const longDate = (iso: string): string =>
  new Intl.DateTimeFormat('es-MX', { weekday: 'short', day: 'numeric', month: 'short' }).format(
    new Date(iso),
  );

export const ExerciseProgressPage = () => {
  const { exerciseId } = useParams();
  const id = exerciseId as ExerciseId;
  const { store } = useContainer();
  const { getExerciseProgress } = useUseCases();

  const settings = useWatch(() => store.settings.watch(), null, [store]);
  const exercise = useLoad(() => store.exercises.get(id), [store, id]);
  const progress = useLoad(() => getExerciseProgress(id), [id]);

  if (!settings || !progress.value) return <Screen title="Progreso" />;

  const { metric, points, records } = progress.value;
  const unit = settings.unit;

  return (
    <Screen title={exercise.value?.name ?? 'Ejercicio'}>
      {points.length === 0 ? (
        <EmptyState text="Todavía no hay series registradas de este ejercicio" />
      ) : (
        <>
          <p className="unit">{metric === 'e1rm' ? 'e1RM estimado' : 'repeticiones'}</p>
          <ProgressChart points={points} metric={metric} />

          <section>
            <h2 className="section-title unit">Récords</h2>
            <ul className="row-list">
              {records.bestE1rm && (
                <li className="row">
                  <span>Mejor e1RM</span>
                  <span className="num">
                    {roundE1rm(toDisplay(records.bestE1rm.value, unit))} {unit}
                  </span>
                </li>
              )}
              {records.maxWeight && (
                <li className="row">
                  <span>Peso máximo</span>
                  <span className="num">
                    {roundWeight(toDisplay(records.maxWeight.value, unit))} {unit}
                  </span>
                </li>
              )}
              {records.maxReps && (
                <li className="row">
                  <span>Repeticiones máximas</span>
                  <span className="num">{records.maxReps.value}</span>
                </li>
              )}
            </ul>
          </section>

          <section>
            <h2 className="section-title unit">Sesiones</h2>
            <ul className="row-list">
              {[...points].reverse().map((point) => (
                <li key={point.performedAt} className="row">
                  <span>{longDate(point.performedAt)}</span>
                  <span className="num">
                    {point.weightKg === null
                      ? `${point.reps ?? 0} reps`
                      : `${roundWeight(toDisplay(point.weightKg, unit))} ${unit} × ${point.reps ?? 0}`}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      <Link to="/progress" className="button">
        Volver a progreso
      </Link>
    </Screen>
  );
};
