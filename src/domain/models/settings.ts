export type Unit = 'kg' | 'lb';

/** Configuración del usuario. No se borra: se crea con la identidad y vive con ella.
 * Ver documento 01 §3.1. */
export interface Settings {
  unit: Unit;
  /** Salto de peso de los botones − y + de la captura, en kg. */
  weightIncrementKg: number;
  barWeightKg: number;
  /** Discos disponibles por lado, en kg. */
  availablePlatesKg: number[];
  defaultRestSeconds: number;
  timerSound: boolean;
  /** Zona horaria para agrupar semanas; no la del dispositivo. Ver documento 00 D-13. */
  timezone: string;
  /** Última versión del catálogo semilla aplicada. Ver documento 01 §8. */
  seedVersion: number;
}
