import { describe, it, expect } from 'vitest';
import { KG_PER_LB, fromInput, roundE1rm, roundTonnage, roundWeight, toDisplay } from './units';

describe('units', () => {
  it('no toca nada en kg', () => {
    expect(toDisplay(100, 'kg')).toBe(100);
    expect(fromInput(100, 'kg')).toBe(100);
  });

  it('convierte a libras para presentar', () => {
    expect(toDisplay(100, 'lb')).toBeCloseTo(220.462, 3);
  });

  it('vuelve al mismo kg al capturar en libras', () => {
    expect(fromInput(toDisplay(102.5, 'lb'), 'lb')).toBeCloseTo(102.5, 9);
  });

  it('usa la libra internacional exacta', () => {
    expect(KG_PER_LB).toBe(0.45359237);
  });

  it('redondea peso y e1RM a un decimal, tonelaje a entero', () => {
    expect(roundWeight(102.46)).toBe(102.5);
    expect(roundE1rm(116.6666)).toBe(116.7);
    expect(roundTonnage(3450.6)).toBe(3451);
  });
});
