import { describe, it, expect } from 'vitest';
import { countsForPr, isEffective, sessionTonnage, setTonnage } from './volume';
import { aLoggedSet } from '@/testing/factories';
import type { ExerciseId } from '@/domain/models';

describe('isEffective', () => {
  it('excluye calentamientos', () => {
    expect(isEffective(aLoggedSet({ setType: 'warmup' }))).toBe(false);
  });

  it('excluye series no completadas', () => {
    expect(isEffective(aLoggedSet({ isCompleted: false }))).toBe(false);
  });

  it('excluye series sin repeticiones', () => {
    expect(isEffective(aLoggedSet({ reps: null }))).toBe(false);
    expect(isEffective(aLoggedSet({ reps: 0 }))).toBe(false);
  });

  it('incluye dropset, failure y backoff', () => {
    for (const setType of ['normal', 'dropset', 'failure', 'backoff'] as const) {
      expect(isEffective(aLoggedSet({ setType }))).toBe(true);
    }
  });
});

describe('setTonnage', () => {
  it('multiplica peso por repeticiones', () => {
    expect(setTonnage(aLoggedSet({ weightKg: 100, reps: 5 }), false)).toBe(500);
  });

  it('duplica el unilateral, porque la fila es por lado', () => {
    expect(setTonnage(aLoggedSet({ weightKg: 30, reps: 10 }), true)).toBe(600);
  });

  it('es cero si la serie no es efectiva', () => {
    expect(setTonnage(aLoggedSet({ setType: 'warmup' }), false)).toBe(0);
  });

  it('es cero en peso corporal sin carga', () => {
    expect(setTonnage(aLoggedSet({ weightKg: null, reps: 12 }), false)).toBe(0);
  });
});

describe('sessionTonnage', () => {
  it('suma cada serie con el unilateral de su ejercicio', () => {
    const bilateral = 'ex-bi' as ExerciseId;
    const unilateral = 'ex-uni' as ExerciseId;
    const sets = [
      aLoggedSet({ exerciseId: bilateral, weightKg: 100, reps: 5 }),
      aLoggedSet({ exerciseId: unilateral, weightKg: 30, reps: 10 }),
      aLoggedSet({ exerciseId: bilateral, weightKg: 60, reps: 8, setType: 'warmup' }),
    ];
    const unilateralBy = new Map([
      [bilateral, false],
      [unilateral, true],
    ]);
    expect(sessionTonnage(sets, unilateralBy)).toBe(500 + 600);
  });
});

describe('countsForPr', () => {
  it('deja fuera los dropsets', () => {
    expect(countsForPr(aLoggedSet({ setType: 'dropset' }))).toBe(false);
    expect(countsForPr(aLoggedSet({ setType: 'normal' }))).toBe(true);
  });
});
