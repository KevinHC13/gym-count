import type { Unit } from '../models/settings';

export const KG_PER_LB = 0.45359237;

/** kg almacenados → número que se pinta en la unidad activa. */
export const toDisplay = (kg: number, unit: Unit): number => (unit === 'kg' ? kg : kg / KG_PER_LB);

/** número capturado en la unidad activa → kg para guardar. */
export const fromInput = (value: number, unit: Unit): number =>
  unit === 'kg' ? value : value * KG_PER_LB;

/** Redondeos de presentación del documento 04 §1.3. */
export const roundWeight = (value: number): number => Math.round(value * 10) / 10;
export const roundTonnage = (value: number): number => Math.round(value);
export const roundE1rm = (value: number): number => Math.round(value * 10) / 10;
export const roundPercent = (value: number): number => Math.round(value);
