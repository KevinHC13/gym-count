import { describe, it, expect } from 'vitest';
import { civilDateIn, weekKey } from './week';

const MTY = 'America/Monterrey';

describe('weekKey', () => {
  it('agrupa de lunes a domingo', () => {
    // 2026-08-24 es lunes.
    expect(weekKey('2026-08-24T12:00:00.000Z', MTY)).toBe('2026-08-24');
    expect(weekKey('2026-08-30T12:00:00.000Z', MTY)).toBe('2026-08-24');
    expect(weekKey('2026-08-31T12:00:00.000Z', MTY)).toBe('2026-08-31');
  });

  it('usa la zona de la configuración, no la del instante UTC', () => {
    // Lunes 00:30 UTC es todavía domingo en Monterrey (UTC-6).
    const iso = '2026-08-31T00:30:00.000Z';
    expect(civilDateIn(iso, MTY)).toEqual({ year: 2026, month: 8, day: 30 });
    expect(weekKey(iso, MTY)).toBe('2026-08-24');
    expect(weekKey(iso, 'UTC')).toBe('2026-08-31');
  });

  it('no se corre en el cambio de horario de verano', () => {
    // Madrid pasa de UTC+2 a UTC+1 el domingo 2026-10-25 a las 03:00 local.
    // Toda esa semana debe caer en el lunes 2026-10-19.
    const madrid = 'Europe/Madrid';
    expect(weekKey('2026-10-24T20:00:00.000Z', madrid)).toBe('2026-10-19');
    expect(weekKey('2026-10-25T00:30:00.000Z', madrid)).toBe('2026-10-19'); // antes del salto
    expect(weekKey('2026-10-25T02:30:00.000Z', madrid)).toBe('2026-10-19'); // después
    expect(weekKey('2026-10-25T22:30:00.000Z', madrid)).toBe('2026-10-19'); // domingo noche
    // 00:30 UTC del lunes ya es 01:30 local: semana nueva, con el offset ya cambiado.
    expect(weekKey('2026-10-26T00:30:00.000Z', madrid)).toBe('2026-10-26');
  });

  it('cruza el fin de mes y de año', () => {
    // 2027-01-01 es viernes: su semana empieza el lunes 2026-12-28.
    expect(weekKey('2027-01-01T18:00:00.000Z', MTY)).toBe('2026-12-28');
  });
});
