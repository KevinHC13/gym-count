import { Link } from 'react-router';
import { volumeLabel } from '@/domain/rules/reports';
import { useContainer, useUseCases } from '../app/useContainer';
import { useLoad } from '../hooks/useLoad';
import { useWatch } from '../hooks/useWatch';
import { EmptyState, Screen } from '../components/Screen';

/** Últimas cuatro semanas: es la ventana con la que se compara el volumen. */
const WEEKS_BACK = 4;

export const ProgressPage = () => {
  const { store, clock } = useContainer();
  const { getWeeklyVolume } = useUseCases();
  const exercises = useWatch(() => store.exercises.watchAll(), [], [store]);

  const to = clock.now();
  const from = new Date(new Date(to).getTime() - WEEKS_BACK * 7 * 86_400_000).toISOString();
  const volume = useLoad(() => getWeeklyVolume(from, to), [from, to]);

  const weeks = volume.value ?? [];
  const max = Math.max(1, ...weeks.flatMap((w) => w.byGroup.map((g) => g.effectiveSets)));

  return (
    <Screen title="Progreso">
      {weeks.length === 0 ? (
        <EmptyState text="Entrena para ver tu volumen por grupo muscular" />
      ) : (
        weeks.map((week) => (
          <section key={week.week}>
            <h2 className="section-title unit">
              semana del {week.week} · {week.total} series
            </h2>
            <ul className="row-list">
              {week.byGroup.map((group) => (
                <li key={group.groupName} className="volume-row">
                  <span className="volume-row__name">{group.groupName}</span>
                  <span
                    className="volume-row__bar"
                    style={{ width: `${(group.effectiveSets / max) * 100}%` }}
                    aria-hidden="true"
                  />
                  <span className="unit">
                    {group.effectiveSets} · {volumeLabel(group.effectiveSets)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}

      <section>
        <h2 className="section-title unit">Ejercicios</h2>
        <ul className="row-list">
          {exercises.map((exercise) => (
            <li key={exercise.id}>
              <Link to={`/progress/${exercise.id}`} className="row">
                {exercise.name}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </Screen>
  );
};
