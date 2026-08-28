import type { LoggedSet } from '../models';
import { e1rm, e1rmIsMeaningful } from './e1rm';
import type { ProgressMetric } from './progress';
import { countsForPr } from './volume';

export interface RecordEntry {
  value: number;
  set: LoggedSet;
}

export interface PersonalRecords {
  bestE1rm: RecordEntry | null;
  maxWeight: RecordEntry | null;
  maxReps: RecordEntry | null;
  /** repeticiones → mejor peso levantado a esas repeticiones. */
  byRepRange: Map<number, { weightKg: number; set: LoggedSet }>;
}

export const emptyRecords = (): PersonalRecords => ({
  bestE1rm: null,
  maxWeight: null,
  maxReps: null,
  byRepRange: new Map(),
});

/**
 * Los récords **no se guardan en una tabla**: se derivan del historial cada vez. Una
 * tabla de récords es caché, y con LWW y series que llegan tarde de otro dispositivo
 * el caché queda mal sin nada que lo recalcule. Ver documento 04 §7.
 */
export function computePersonalRecords(history: LoggedSet[]): PersonalRecords {
  const records = emptyRecords();

  for (const set of history) {
    if (!countsForPr(set)) continue;
    const weightKg = set.weightKg ?? 0;
    const reps = set.reps ?? 0;

    if (e1rmIsMeaningful(reps)) {
      const value = e1rm(weightKg, reps);
      if (records.bestE1rm === null || value > records.bestE1rm.value) {
        records.bestE1rm = { value, set };
      }
    }
    if (records.maxWeight === null || weightKg > records.maxWeight.value) {
      records.maxWeight = { value: weightKg, set };
    }
    if (records.maxReps === null || reps > records.maxReps.value) {
      records.maxReps = { value: reps, set };
    }
    const atReps = records.byRepRange.get(reps);
    if (atReps === undefined || weightKg > atReps.weightKg) {
      records.byRepRange.set(reps, { weightKg, set });
    }
  }

  return records;
}

/**
 * Solo el e1RM dispara aviso al completar una serie: es la única métrica comparable
 * entre 5 y 12 repeticiones, y si se avisara por todo el aviso dejaría de significar
 * algo. Los demás récords se ven en el detalle del ejercicio, sin notificación.
 */
export function detectPr(
  justLogged: LoggedSet,
  previous: PersonalRecords,
  metric: ProgressMetric,
): 'e1rm' | 'reps' | null {
  if (!countsForPr(justLogged)) return null;

  if (metric === 'reps') {
    // El tope de 15 repeticiones no aplica aquí: es una condición de la estimación de
    // e1RM, y un ejercicio cuya métrica son las repeticiones vive justo arriba de ese
    // rango.
    return (justLogged.reps ?? 0) > (previous.maxReps?.value ?? 0) ? 'reps' : null;
  }

  if (!e1rmIsMeaningful(justLogged.reps ?? 0)) return null;
  const value = e1rm(justLogged.weightKg ?? 0, justLogged.reps ?? 0);
  return value > (previous.bestE1rm?.value ?? 0) ? 'e1rm' : null;
}
