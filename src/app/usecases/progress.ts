import type { BodyWeight, BodyWeightId, ExerciseId, LoggedSet, SetId } from '@/domain/models';
import { e1rm } from '@/domain/rules/e1rm';
import { progressMetricFor, representativeSet, type ProgressMetric } from '@/domain/rules/progress';
import { computePersonalRecords, type PersonalRecords } from '@/domain/rules/records';
import { weeklyEffectiveSets } from '@/domain/rules/reports';
import { setTonnage } from '@/domain/rules/volume';
import type { Clock, Ids, LocalStore } from '@/ports';

export interface ProgressPoint {
  performedAt: string;
  /** e1RM en kg, o repeticiones, según la métrica del ejercicio. */
  value: number;
  weightKg: number | null;
  reps: number | null;
  tonnageKg: number;
}

export interface ExerciseProgress {
  metric: ProgressMetric;
  points: ProgressPoint[];
  records: PersonalRecords;
}

const EPOCH = '1970-01-01T00:00:00.000Z';

/**
 * Un punto por sesión, con la mejor serie del día. Los récords se derivan del historial
 * cada vez y no de una tabla: en un sistema offline con LWW, una tabla de récords es un
 * caché que se desincroniza. Ver documento 04 §6 y §7.
 */
export function makeGetExerciseProgress(store: LocalStore) {
  return async function getExerciseProgress(exerciseId: ExerciseId): Promise<ExerciseProgress> {
    const exercise = await store.exercises.get(exerciseId);
    const history = await store.history.setsSince(exerciseId, EPOCH);
    const metric = exercise ? progressMetricFor(exercise, history) : 'e1rm';
    const isUnilateral = exercise?.isUnilateral ?? false;

    // Una sesión es un grupo de series del mismo padre: es lo que separa los días.
    const bySession = new Map<string, LoggedSet[]>();
    for (const set of history) {
      const bucket = bySession.get(set.workoutExerciseId) ?? [];
      bucket.push(set);
      bySession.set(set.workoutExerciseId, bucket);
    }

    const points: ProgressPoint[] = [];
    for (const sets of bySession.values()) {
      const best = representativeSet(sets, metric);
      if (!best) continue;
      points.push({
        performedAt: best.performedAt,
        value: metric === 'e1rm' ? e1rm(best.weightKg ?? 0, best.reps ?? 0) : (best.reps ?? 0),
        weightKg: best.weightKg,
        reps: best.reps,
        tonnageKg: sets.reduce((sum, set) => sum + setTonnage(set, isUnilateral), 0),
      });
    }

    return {
      metric,
      points: points.sort((a, b) => a.performedAt.localeCompare(b.performedAt)),
      records: computePersonalRecords(history),
    };
  };
}

export interface WeeklyVolume {
  week: string;
  byGroup: { groupName: string; effectiveSets: number }[];
  total: number;
}

/** Volumen semanal por grupo muscular, en la zona horaria de la configuración. */
export function makeGetWeeklyVolume(store: LocalStore) {
  return async function getWeeklyVolume(fromIso: string, toIso: string): Promise<WeeklyVolume[]> {
    const settings = await store.settings.get();
    const rows = await store.history.effectiveSetsBetween(fromIso, toIso);
    const byWeek = weeklyEffectiveSets(rows, settings.timezone);

    return [...byWeek.entries()]
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([week, groups]) => {
        const byGroup = [...groups.entries()]
          .map(([groupName, effectiveSets]) => ({ groupName, effectiveSets }))
          .sort((a, b) => b.effectiveSets - a.effectiveSets);
        return {
          week,
          byGroup,
          total: byGroup.reduce((sum, group) => sum + group.effectiveSets, 0),
        };
      });
  };
}

export interface ExerciseSummary {
  exerciseId: ExerciseId;
  name: string;
  metric: ProgressMetric;
  /** e1RM en kg, o repeticiones, de la última sesión. */
  current: number;
  /** Cambio contra la sesión más reciente anterior a la ventana de comparación. */
  deltaPercent: number | null;
  lastPerformedAt: string;
}

const DAY_MS = 86_400_000;

/**
 * Los ejercicios que el usuario realmente entrena, con su métrica actual y la variación
 * contra hace unas semanas. Es lo que la pantalla de Progreso debe listar: el catálogo
 * completo, con diecinueve nombres sin un solo dato, no dice nada. Ver documento 05 §4.5.
 *
 * `windowDays` es la ventana de comparación; el punto anterior es la última sesión que
 * cae fuera de ella, porque comparar contra la sesión inmediata anterior mide ruido.
 */
export function makeGetExerciseSummaries(store: LocalStore, clock: Clock) {
  return async function getExerciseSummaries(windowDays = 28): Promise<ExerciseSummary[]> {
    const exercises = await store.exercises.list();
    const now = new Date(clock.now()).getTime();
    const cutoffIso = new Date(now - windowDays * DAY_MS).toISOString();
    const summaries: ExerciseSummary[] = [];

    for (const exercise of exercises) {
      const history = await store.history.setsSince(exercise.id, EPOCH);
      if (history.length === 0) continue;

      const metric = progressMetricFor(exercise, history);
      const valueOf = (sets: LoggedSet[]): number | null => {
        const best = representativeSet(sets, metric);
        if (!best) return null;
        return metric === 'e1rm' ? e1rm(best.weightKg ?? 0, best.reps ?? 0) : (best.reps ?? 0);
      };

      const bySession = new Map<string, LoggedSet[]>();
      for (const set of history) {
        const bucket = bySession.get(set.workoutExerciseId) ?? [];
        bucket.push(set);
        bySession.set(set.workoutExerciseId, bucket);
      }

      const sessions = [...bySession.values()]
        .map((sets) => ({ at: sets[0]!.performedAt, value: valueOf(sets) }))
        .filter((session): session is { at: string; value: number } => session.value !== null)
        .sort((a, b) => a.at.localeCompare(b.at));

      const latest = sessions.at(-1);
      if (!latest) continue;

      const baseline = sessions.filter((session) => session.at < cutoffIso).at(-1);
      summaries.push({
        exerciseId: exercise.id,
        name: exercise.name,
        metric,
        current: latest.value,
        deltaPercent:
          baseline && baseline.value > 0
            ? ((latest.value - baseline.value) / baseline.value) * 100
            : null,
        lastPerformedAt: latest.at,
      });
    }

    return summaries.sort((a, b) => b.lastPerformedAt.localeCompare(a.lastPerformedAt));
  };
}

export function makeGetPersonalRecords(store: LocalStore) {
  return async function getPersonalRecords(exerciseId: ExerciseId): Promise<PersonalRecords> {
    return computePersonalRecords(await store.history.setsSince(exerciseId, EPOCH));
  };
}

/**
 * Edita una serie de una sesión pasada. Es la misma escritura que en vivo, pero sin
 * tocar `performedAt`: la serie se hizo cuando se hizo, aunque el peso se corrija hoy.
 */
export function makeEditPastSet(store: LocalStore) {
  return async function editPastSet(
    setId: SetId,
    patch: { weightKg?: number | null; reps?: number | null; isCompleted?: boolean },
  ): Promise<void> {
    return store.transact(async (r) => {
      const workouts = await r.workouts.listRecent(200);
      for (const summary of workouts) {
        const full = await r.workouts.getFull(summary.id);
        const set = full?.sets.find((s) => s.id === setId);
        if (!set) continue;
        await r.workouts.putSets([{ ...set, ...patch }]);
        return;
      }
    });
  };
}

/** Una medición por día: capturar dos veces el mismo día corrige la anterior. */
export function makeLogBodyWeight(store: LocalStore, ids: Ids, clock: Clock) {
  return async function logBodyWeight(weightKg: number, measuredOn?: string): Promise<void> {
    return store.transact(async (r) => {
      const date = measuredOn ?? clock.now().slice(0, 10);
      const existing = (await r.bodyWeights.list()).find((entry) => entry.measuredOn === date);
      const entry: BodyWeight = {
        id: existing?.id ?? ids.newId<BodyWeightId>(),
        measuredOn: date,
        weightKg,
      };
      await r.bodyWeights.put(entry);
    });
  };
}
