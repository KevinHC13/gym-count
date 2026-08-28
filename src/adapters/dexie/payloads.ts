/** Campos cuyo nombre en Postgres no es la conversión directa a snake_case: el sufijo
 * de unidad es una convención del dominio, no del esquema remoto. */
const RENAMES: Record<string, string> = {
  weightKg: 'weight',
  targetWeightKg: 'target_weight',
  barWeightKg: 'bar_weight',
  weightIncrementKg: 'weight_increment',
  availablePlatesKg: 'available_plates',
};

/** Marca local: no existe en Postgres y no debe viajar. */
const LOCAL_ONLY = new Set(['syncedAt']);

const toSnake = (key: string): string => key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

/**
 * Convierte un registro de Dexie en la fila remota que viaja en el outbox. La operación
 * es la fila completa, no un diff (decisión D-10), así que basta con renombrar.
 */
export function toPayload(record: object): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    if (LOCAL_ONLY.has(key)) continue;
    payload[RENAMES[key] ?? toSnake(key)] = value;
  }
  return payload;
}
