import { useState } from 'react';
import { Link } from 'react-router';
import { volumeLabel } from '@/domain/rules/reports';
import { roundE1rm, toDisplay } from '@/domain/rules/units';
import { useContainer, useUseCases } from '../app/useContainer';
import { useLoad } from '../hooks/useLoad';
import { useWatch } from '../hooks/useWatch';
import { EmptyState, Screen } from '../components/Screen';

/** Últimas cuatro semanas: es la ventana con la que se compara el volumen. */
const WEEKS_BACK = 4;

/**
 * Color del grupo muscular, tomado de su orden en el catálogo sobre la paleta de discos.
 * Ver documento 05 §4.5. Es la misma familia de color que la barra de la sesión, así que
 * un grupo se reconoce sin leer su nombre.
 */
const GROUP_COLORS = [
  'var(--plate-25)',
  'var(--plate-20)',
  'var(--plate-15)',
  'var(--plate-10)',
  'var(--plate-1-25)',
];

const colorFor = (groupName: string): string => {
  // Hash estable del nombre: el color no debe cambiar entre semanas porque el orden de
  // las barras cambie.
  let hash = 0;
  for (const char of groupName) hash = (hash * 31 + char.charCodeAt(0)) % 9973;
  return GROUP_COLORS[hash % GROUP_COLORS.length]!;
};

const weekLabel = (mondayIso: string): string =>
  new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' }).format(
    new Date(`${mondayIso}T12:00:00.000Z`),
  );

const deltaLabel = (percent: number): string =>
  `${percent > 0 ? '+' : ''}${percent.toFixed(percent >= 10 || percent <= -10 ? 0 : 1)} %`;

export const ProgressPage = () => {
  const { clock, store } = useContainer();
  const { getWeeklyVolume, getExerciseSummaries } = useUseCases();
  const settings = useWatch(() => store.settings.watch(), null, [store]);

  // La ventana se fija al montar. Leer `clock.now()` en cada render daba una dependencia
  // nueva cada vez: el efecto de `useLoad` se cancelaba a sí mismo antes de resolver y la
  // pantalla se quedaba recargando para siempre.
  const [to] = useState(() => clock.now());
  const from = new Date(new Date(to).getTime() - WEEKS_BACK * 7 * 86_400_000).toISOString();
  const volume = useLoad(() => getWeeklyVolume(from, to), [from, to]);
  const summaries = useLoad(() => getExerciseSummaries(), [to]);

  const unit = settings?.unit ?? 'kg';
  const weeks = volume.value ?? [];
  const trained = summaries.value ?? [];
  const max = Math.max(1, ...weeks.flatMap((w) => w.byGroup.map((g) => g.effectiveSets)));

  return (
    <Screen title="Progreso">
      {weeks.length === 0 ? (
        <EmptyState text="Entrena para ver tu volumen por grupo muscular" />
      ) : (
        weeks.map((week) => (
          <section key={week.week}>
            <h2 className="eyebrow">
              semana del {weekLabel(week.week)} · {week.total} series
            </h2>
            <ul className="row-list">
              {week.byGroup.map((group) => (
                <li key={group.groupName} className="volume-row">
                  <span className="volume-row__name">{group.groupName}</span>
                  <span className="unit volume-row__count">
                    {group.effectiveSets} · {volumeLabel(group.effectiveSets)}
                  </span>
                  <span className="volume-row__track" aria-hidden="true">
                    <span
                      className="volume-row__bar"
                      style={{
                        width: `${(group.effectiveSets / max) * 100}%`,
                        background: colorFor(group.groupName),
                      }}
                    />
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}

      {/* Solo lo que se entrena. El catálogo entero vive en su propia pestaña. */}
      {trained.length > 0 && (
        <section>
          <h2 className="eyebrow">Ejercicios</h2>
          <ul className="row-list">
            {trained.map((summary) => (
              <li key={summary.exerciseId}>
                <Link to={`/progress/${summary.exerciseId}`} className="row">
                  <span>{summary.name}</span>
                  <span className="unit">
                    {summary.metric === 'e1rm'
                      ? `${roundE1rm(toDisplay(summary.current, unit))} ${unit} e1RM`
                      : `${summary.current} reps`}
                    {summary.deltaPercent !== null && ` · ${deltaLabel(summary.deltaPercent)}`}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Screen>
  );
};
