import { describe, it, expect } from 'vitest';
import { computePersonalRecords, detectPr, emptyRecords } from './records';
import type { SetId } from '@/domain/models';
import { aLoggedSet } from '@/testing/factories';

describe('computePersonalRecords', () => {
  const history = [
    aLoggedSet({ id: 'a' as SetId, weightKg: 100, reps: 5 }), // e1rm 116.7
    aLoggedSet({ id: 'b' as SetId, weightKg: 110, reps: 3 }), // e1rm 121
    aLoggedSet({ id: 'c' as SetId, weightKg: 60, reps: 20 }),
    aLoggedSet({ id: 'd' as SetId, setType: 'dropset', weightKg: 200, reps: 5 }),
    aLoggedSet({ id: 'e' as SetId, setType: 'warmup', weightKg: 300, reps: 5 }),
  ];

  it('deriva el mejor e1RM, el peso máximo y las repeticiones máximas', () => {
    const records = computePersonalRecords(history);
    expect(records.bestE1rm?.set.id).toBe('b');
    expect(records.maxWeight?.set.id).toBe('b');
    expect(records.maxReps?.set.id).toBe('c');
  });

  it('excluye del e1RM las series de más de 15 repeticiones', () => {
    const records = computePersonalRecords([aLoggedSet({ weightKg: 60, reps: 20 })]);
    expect(records.bestE1rm).toBeNull();
    expect(records.maxReps?.value).toBe(20);
  });

  it('guarda el mejor peso por número de repeticiones', () => {
    const records = computePersonalRecords([
      aLoggedSet({ id: 'x' as SetId, weightKg: 90, reps: 5 }),
      aLoggedSet({ id: 'y' as SetId, weightKg: 100, reps: 5 }),
    ]);
    expect(records.byRepRange.get(5)).toMatchObject({ weightKg: 100 });
    expect(records.byRepRange.get(5)?.set.id).toBe('y');
  });

  it('sin historial devuelve récords vacíos', () => {
    expect(computePersonalRecords([])).toEqual(emptyRecords());
  });
});

describe('detectPr', () => {
  const previous = computePersonalRecords([aLoggedSet({ weightKg: 100, reps: 5 })]);

  it('avisa cuando el e1RM supera el récord', () => {
    expect(detectPr(aLoggedSet({ weightKg: 105, reps: 5 }), previous, 'e1rm')).toBe('e1rm');
  });

  it('no avisa si el e1RM no supera el récord', () => {
    expect(detectPr(aLoggedSet({ weightKg: 100, reps: 5 }), previous, 'e1rm')).toBeNull();
  });

  it('no avisa por un dropset ni por una serie sin completar', () => {
    expect(
      detectPr(aLoggedSet({ weightKg: 200, reps: 5, setType: 'dropset' }), previous, 'e1rm'),
    ).toBeNull();
    expect(
      detectPr(aLoggedSet({ weightKg: 200, reps: 5, isCompleted: false }), previous, 'e1rm'),
    ).toBeNull();
  });

  it('no avisa por un e1RM sacado de 25 repeticiones', () => {
    expect(detectPr(aLoggedSet({ weightKg: 200, reps: 25 }), previous, 'e1rm')).toBeNull();
  });

  it('en métrica de repeticiones compara repeticiones, sin tope de 15', () => {
    const bodyweight = computePersonalRecords([aLoggedSet({ weightKg: null, reps: 14 })]);
    expect(detectPr(aLoggedSet({ weightKg: null, reps: 18 }), bodyweight, 'reps')).toBe('reps');
    expect(detectPr(aLoggedSet({ weightKg: null, reps: 14 }), bodyweight, 'reps')).toBeNull();
  });

  it('el primer registro de un ejercicio ya es récord', () => {
    expect(detectPr(aLoggedSet({ weightKg: 40, reps: 8 }), emptyRecords(), 'e1rm')).toBe('e1rm');
  });
});
