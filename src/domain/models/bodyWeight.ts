import type { BodyWeightId } from './ids';

/** Medición diaria de peso corporal. `measuredOn` es una fecha `YYYY-MM-DD`, sin
 * hora: la hora no aporta nada y sí genera problemas de zona horaria. */
export interface BodyWeight {
  id: BodyWeightId;
  measuredOn: string;
  weightKg: number;
}
