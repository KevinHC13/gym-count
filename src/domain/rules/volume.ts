import type { ExerciseId } from '../models/ids';
import type { LoggedSet } from '../models/set';

/** Una serie planeada que el usuario no ejecutó no es un dato, es un hueco.
 * Ver documento 04 §1.1. */
export const isEffective = (s: LoggedSet): boolean =>
  s.isCompleted && s.setType !== 'warmup' && s.reps !== null && s.reps > 0;

/** El factor 2 de los unilaterales se aplica aquí, nunca al guardar.
 * Ver documento 01 §4.2. */
export const setTonnage = (s: LoggedSet, isUnilateral: boolean): number =>
  isEffective(s) ? (s.weightKg ?? 0) * (s.reps ?? 0) * (isUnilateral ? 2 : 1) : 0;

export const sessionTonnage = (sets: LoggedSet[], unilateralBy: Map<ExerciseId, boolean>): number =>
  sets.reduce((sum, s) => sum + setTonnage(s, unilateralBy.get(s.exerciseId) ?? false), 0);

/** Los dropsets no cuentan para PR: su peso reducido tras el fallo no es comparable
 * con una serie fresca. */
export const countsForPr = (s: LoggedSet): boolean => isEffective(s) && s.setType !== 'dropset';
