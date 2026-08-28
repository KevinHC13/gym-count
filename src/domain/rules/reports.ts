import type { EffectiveSetRow } from '../models';
import { weekKey } from './week';

/** Etiquetas descriptivas del documento 04 §3. La app muestra el dato y la comparación
 * con las semanas previas del propio usuario; no recomienda un número. */
export type VolumeLabel = 'sin trabajo' | 'mínimo' | 'moderado' | 'alto' | 'muy alto';

export const volumeLabel = (effectiveSets: number): VolumeLabel => {
  if (effectiveSets === 0) return 'sin trabajo';
  if (effectiveSets <= 3) return 'mínimo';
  if (effectiveSets <= 9) return 'moderado';
  if (effectiveSets <= 20) return 'alto';
  return 'muy alto';
};

/**
 * Series efectivas por semana y grupo muscular. Es la métrica de carga por grupo: un
 * conteo de series es comparable entre ejercicios; un tonelaje no. Ver documento 04 §3.
 */
export function weeklyEffectiveSets(
  rows: EffectiveSetRow[],
  timezone: string,
): Map<string, Map<string, number>> {
  const byWeek = new Map<string, Map<string, number>>();

  for (const row of rows) {
    const week = weekKey(row.performedAt, timezone);
    const byGroup = byWeek.get(week) ?? new Map<string, number>();
    byGroup.set(row.groupName, (byGroup.get(row.groupName) ?? 0) + 1);
    byWeek.set(week, byGroup);
  }

  return byWeek;
}
