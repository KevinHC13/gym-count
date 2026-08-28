import { describe, it, expect } from 'vitest';
import type { EffectiveSetRow, ExerciseId } from '@/domain/models';
import { volumeLabel, weeklyEffectiveSets } from './reports';

const row = (groupName: string, performedAt: string): EffectiveSetRow => ({
  exerciseId: 'ex-1' as ExerciseId,
  groupName,
  performedAt,
});

describe('weeklyEffectiveSets', () => {
  it('cuenta por semana y grupo', () => {
    const result = weeklyEffectiveSets(
      [
        row('Pecho', '2026-08-24T18:00:00.000Z'),
        row('Pecho', '2026-08-26T18:00:00.000Z'),
        row('Espalda', '2026-08-26T18:00:00.000Z'),
        row('Pecho', '2026-09-01T18:00:00.000Z'),
      ],
      'America/Monterrey',
    );

    expect(result.get('2026-08-24')?.get('Pecho')).toBe(2);
    expect(result.get('2026-08-24')?.get('Espalda')).toBe(1);
    expect(result.get('2026-08-31')?.get('Pecho')).toBe(1);
  });

  it('agrupa en la zona de la configuración', () => {
    // Lunes 00:30 UTC es domingo en Monterrey: cuenta en la semana anterior.
    const result = weeklyEffectiveSets(
      [row('Pecho', '2026-08-31T00:30:00.000Z')],
      'America/Monterrey',
    );
    expect([...result.keys()]).toEqual(['2026-08-24']);
  });
});

describe('volumeLabel', () => {
  it('usa las referencias de lectura del documento 04', () => {
    expect(volumeLabel(0)).toBe('sin trabajo');
    expect(volumeLabel(3)).toBe('mínimo');
    expect(volumeLabel(4)).toBe('moderado');
    expect(volumeLabel(9)).toBe('moderado');
    expect(volumeLabel(10)).toBe('alto');
    expect(volumeLabel(20)).toBe('alto');
    expect(volumeLabel(21)).toBe('muy alto');
  });
});
