import { describe, it, expect } from 'vitest';
import { plateBreakdown } from './plates';

const STANDARD = [25, 20, 15, 10, 5, 2.5, 1.25];

describe('plateBreakdown', () => {
  // El documento 06 (C21) dice 25+15+2.5, pero eso suma 105 kg. Por lado van 41.25.
  it('arma 102.5 kg con barra de 20 como 25+15+1.25 por lado', () => {
    const result = plateBreakdown(102.5, 20, STANDARD);
    expect(result.perSide).toEqual([25, 15, 1.25]);
    expect(result.achievedKg).toBeCloseTo(102.5, 9);
    expect(result.remainderKg).toBeCloseTo(0, 9);
  });

  it('no pone discos si el objetivo es la barra sola', () => {
    const result = plateBreakdown(20, 20, STANDARD);
    expect(result.perSide).toEqual([]);
    expect(result.achievedKg).toBe(20);
    expect(result.remainderKg).toBe(0);
  });

  it('reporta residuo cuando el peso no se puede armar', () => {
    const result = plateBreakdown(101, 20, STANDARD);
    expect(result.perSide).toEqual([25, 15]);
    expect(result.achievedKg).toBeCloseTo(100, 9);
    expect(result.remainderKg).toBeCloseTo(1, 9);
  });

  it('todo es residuo si el objetivo es menor que la barra', () => {
    const result = plateBreakdown(15, 20, STANDARD);
    expect(result.perSide).toEqual([]);
    expect(result.achievedKg).toBe(20);
    expect(result.remainderKg).toBe(-5);
  });

  it('repite el mismo disco cuando hace falta', () => {
    expect(plateBreakdown(120, 20, [25, 20]).perSide).toEqual([25, 25]);
  });

  it('respeta un juego de discos limitado', () => {
    const result = plateBreakdown(60, 20, [10, 5]);
    expect(result.perSide).toEqual([10, 10]);
    expect(result.remainderKg).toBeCloseTo(0, 9);
  });

  it('no se pierde en la coma flotante con discos de 1.25', () => {
    const result = plateBreakdown(22.5, 20, STANDARD);
    expect(result.perSide).toEqual([1.25]);
    expect(result.remainderKg).toBeCloseTo(0, 9);
  });
});
