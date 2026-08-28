import { describe, it, expect } from 'vitest';
import type { ExerciseId, WorkoutId } from './ids';
import { DomainError, isDomainError } from '../errors';

// Los ids marcados no existen en tiempo de ejecución: lo que se prueba aquí es que
// el compilador los distinga. Las líneas con @ts-expect-error fallan el typecheck
// si el brand deja de funcionar.
describe('ids marcados', () => {
  const takesExercise = (id: ExerciseId): string => id;

  it('no acepta un WorkoutId donde va un ExerciseId', () => {
    const workoutId = 'w1' as WorkoutId;
    // @ts-expect-error un WorkoutId no es un ExerciseId
    takesExercise(workoutId);
    expect(takesExercise('e1' as ExerciseId)).toBe('e1');
  });

  it('no acepta un string suelto donde va un ExerciseId', () => {
    // @ts-expect-error un string sin marcar no es un ExerciseId
    takesExercise('e1');
  });
});

describe('DomainError', () => {
  it('conserva el código y lo reconoce el type guard', () => {
    const error: unknown = new DomainError('SESION_ACTIVA_EXISTENTE', { id: 'w1' });
    expect(isDomainError(error)).toBe(true);
    if (!isDomainError(error)) throw new Error('inalcanzable');
    expect(error.code).toBe('SESION_ACTIVA_EXISTENTE');
    expect(error.meta).toEqual({ id: 'w1' });
  });
});
