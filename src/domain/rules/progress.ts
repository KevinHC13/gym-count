import type { Exercise, LoggedSet } from '../models';
import { e1rm } from './e1rm';
import { countsForPr } from './volume';

export type ProgressMetric = 'e1rm' | 'reps';

/**
 * Un ejercicio de peso corporal cambia de métrica en cuanto el usuario empieza a usar
 * lastre o asistencia. La gráfica lo marca en el eje en lugar de mezclar dos escalas.
 * Ver documento 04 §5.
 */
export function progressMetricFor(exercise: Exercise, history: LoggedSet[]): ProgressMetric {
  if (exercise.loadType === 'external') return 'e1rm';
  const hasLoad = history.some((s) => (s.weightKg ?? 0) !== 0);
  return hasLoad ? 'e1rm' : 'reps';
}

const maxBy = <T>(items: T[], score: (item: T) => number): T | null =>
  items.reduce<T | null>(
    (best, item) => (best === null || score(item) > score(best) ? item : best),
    null,
  );

/**
 * Un punto por sesión: la **mejor** serie del día, no la última. La serie tope se
 * rompe en cuanto el usuario cambia el orden de sus series. Ver documento 04 §6.
 */
export function representativeSet(sets: LoggedSet[], metric: ProgressMetric): LoggedSet | null {
  const eff = sets.filter(countsForPr);
  if (eff.length === 0) return null;
  return metric === 'e1rm'
    ? maxBy(eff, (s) => e1rm(s.weightKg ?? 0, s.reps ?? 0))
    : maxBy(eff, (s) => s.reps ?? 0);
}
