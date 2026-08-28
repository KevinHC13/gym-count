import { describe, it, expect } from 'vitest';
import { progressMetricFor, representativeSet } from './progress';
import type { SetId } from '@/domain/models';
import { aLoggedSet, anExercise } from '@/testing/factories';

describe('progressMetricFor', () => {
  it('usa e1RM en carga externa', () => {
    expect(progressMetricFor(anExercise(), [])).toBe('e1rm');
  });

  it('usa repeticiones en peso corporal sin carga', () => {
    const pullup = anExercise({ loadType: 'bodyweight' });
    const history = [
      aLoggedSet({ weightKg: null, reps: 10 }),
      aLoggedSet({ weightKg: 0, reps: 8 }),
    ];
    expect(progressMetricFor(pullup, history)).toBe('reps');
  });

  it('cambia a e1RM en peso corporal con lastre o asistencia', () => {
    const pullup = anExercise({ loadType: 'bodyweight' });
    expect(progressMetricFor(pullup, [aLoggedSet({ weightKg: 10 })])).toBe('e1rm');
    expect(progressMetricFor(pullup, [aLoggedSet({ weightKg: -15 })])).toBe('e1rm');
  });
});

describe('representativeSet', () => {
  it('elige la mejor por e1RM, no la última', () => {
    const best = aLoggedSet({ id: 'best' as SetId, weightKg: 100, reps: 5 });
    const last = aLoggedSet({ id: 'last' as SetId, weightKg: 90, reps: 5 });
    expect(representativeSet([last, best, last], 'e1rm')).toBe(best);
  });

  it('elige la de más repeticiones cuando la métrica son repeticiones', () => {
    const best = aLoggedSet({ id: 'best' as SetId, weightKg: null, reps: 12 });
    const other = aLoggedSet({ weightKg: null, reps: 10 });
    expect(representativeSet([other, best], 'reps')).toBe(best);
  });

  it('descarta calentamientos y dropsets', () => {
    const sets = [
      aLoggedSet({ setType: 'warmup', weightKg: 200, reps: 5 }),
      aLoggedSet({ setType: 'dropset', weightKg: 150, reps: 5 }),
      aLoggedSet({ id: 'real' as SetId, weightKg: 100, reps: 5 }),
    ];
    expect(representativeSet(sets, 'e1rm')?.id).toBe('real');
  });

  it('devuelve null si no hay ninguna serie válida', () => {
    expect(representativeSet([], 'e1rm')).toBeNull();
    expect(representativeSet([aLoggedSet({ isCompleted: false })], 'e1rm')).toBeNull();
  });
});
