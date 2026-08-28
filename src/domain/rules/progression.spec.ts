import { describe, it, expect } from 'vitest';
import { suggestNext } from './progression';
import { aLoggedSet, aTarget } from '@/testing/factories';

const target = aTarget({ repsMin: 6, repsMax: 8, weightKg: 40 });
const set = (reps: number, weightKg = 40) => aLoggedSet({ reps, weightKg });

describe('suggestNext', () => {
  it('sube el peso si todas las series llegaron al tope del rango', () => {
    expect(suggestNext([set(8), set(8), set(9)], target, 2.5)).toEqual({
      weightKg: 42.5,
      reps: 6,
      reason: 'subir',
    });
  });

  it('mantiene el peso si alguna serie quedó bajo el mínimo', () => {
    expect(suggestNext([set(8), set(5)], target, 2.5)).toEqual({
      weightKg: 40,
      reps: 6,
      reason: 'mantener',
    });
  });

  it('pide una repetición más si el rango quedó a medias', () => {
    expect(suggestNext([set(7), set(6)], target, 2.5)).toEqual({
      weightKg: 40,
      reps: 8,
      reason: 'mantener',
    });
  });

  describe('con solo el tope de repeticiones, que es lo que pide la rutina', () => {
    const soloTope = aTarget({ repsMax: 8 });

    it('sube el peso cuando todas las series llegaron al tope', () => {
      expect(suggestNext([set(8), set(8)], soloTope, 2.5)).toEqual({
        weightKg: 42.5,
        reps: 8,
        reason: 'subir',
      });
    });

    it('pide una repetición más mientras no se llegue al tope', () => {
      expect(suggestNext([set(6), set(7)], soloTope, 2.5)).toEqual({
        weightKg: 40,
        reps: 7,
        reason: 'mantener',
      });
    });
  });

  it('no sugiere nada sin tope de repeticiones', () => {
    expect(suggestNext([set(8)], aTarget({ repsMin: 6 }), 2.5)).toBeNull();
    expect(suggestNext([set(8)], aTarget(), 2.5)).toBeNull();
  });

  it('no sugiere nada sin historial efectivo', () => {
    expect(suggestNext([], target, 2.5)).toBeNull();
    expect(suggestNext([aLoggedSet({ setType: 'warmup', reps: 8 })], target, 2.5)).toBeNull();
  });

  it('ignora calentamientos al leer la referencia', () => {
    const previous = [aLoggedSet({ setType: 'warmup', reps: 10, weightKg: 20 }), set(8), set(8)];
    expect(suggestNext(previous, target, 2.5)).toEqual({
      weightKg: 42.5,
      reps: 6,
      reason: 'subir',
    });
  });
});
