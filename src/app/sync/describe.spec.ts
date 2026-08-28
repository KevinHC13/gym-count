import { describe, it, expect } from 'vitest';
import type { OutboxOp } from '@/ports';
import { describeOp } from './describe';

const anOp = (over: Partial<OutboxOp>): OutboxOp => ({
  seq: 1,
  entity: 'workoutSets',
  entityId: 'set-1',
  op: 'upsert',
  payload: {},
  payloadVersion: 1,
  createdAt: '2026-08-24T18:00:00.000Z',
  attempts: 0,
  status: 'quarantined',
  wasSynced: false,
  ...over,
});

describe('describeOp', () => {
  it('describe una serie con su ejercicio y su fecha', () => {
    const text = describeOp(
      anOp({
        payload: { exercise_name: 'Curl de bíceps', performed_at: '2026-08-12T18:00:00.000Z' },
      }),
    );
    expect(text).toBe('Serie de Curl de bíceps, 12 de agosto');
  });

  it('describe una sesión por su rutina y su inicio', () => {
    const text = describeOp(
      anOp({
        entity: 'workouts',
        payload: { routine_name: 'Torso A', started_at: '2026-08-12T18:00:00.000Z' },
      }),
    );
    expect(text).toBe('Sesión de Torso A, 12 de agosto');
  });

  it('nombra un ejercicio del catálogo', () => {
    expect(describeOp(anOp({ entity: 'exercises', payload: { name: 'Sentadilla' } }))).toBe(
      'Ejercicio de Sentadilla',
    );
  });

  it('distingue un borrado', () => {
    const text = describeOp(
      anOp({ entity: 'routines', op: 'delete', payload: { name: 'Pierna' } }),
    );
    expect(text).toBe('Borrado de rutina de Pierna');
  });

  it('no muestra el uuid cuando no hay nada que decir', () => {
    expect(describeOp(anOp({ entity: 'settings' }))).toBe('Configuración');
  });
});
