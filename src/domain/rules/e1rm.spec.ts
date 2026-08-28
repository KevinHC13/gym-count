import { describe, it, expect } from 'vitest';
import { e1rm, e1rmBodyweight, e1rmIsMeaningful } from './e1rm';

describe('e1rm', () => {
  it('con una repetición o menos devuelve el peso levantado', () => {
    expect(e1rm(100, 1)).toBe(100);
    expect(e1rm(100, 0)).toBe(100);
  });

  it('aplica Epley arriba de una repetición', () => {
    expect(e1rm(100, 5)).toBeCloseTo(116.667, 3);
    expect(e1rm(60, 10)).toBeCloseTo(80, 6);
  });

  it('solo es informativa entre 1 y 15 repeticiones', () => {
    expect(e1rmIsMeaningful(1)).toBe(true);
    expect(e1rmIsMeaningful(15)).toBe(true);
    expect(e1rmIsMeaningful(16)).toBe(false);
    expect(e1rmIsMeaningful(0)).toBe(false);
  });

  it('en peso corporal suma el cuerpo a la carga', () => {
    expect(e1rmBodyweight(20, 5, 75)).toBeCloseTo(e1rm(95, 5), 6);
  });

  it('trata la asistencia como carga negativa', () => {
    expect(e1rmBodyweight(-15, 8, 75)).toBeCloseTo(e1rm(60, 8), 6);
  });
});
