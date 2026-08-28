export interface PlateResult {
  /** Discos de un lado, de mayor a menor. */
  perSide: number[];
  achievedKg: number;
  /** Lo que no se pudo armar con los discos disponibles. */
  remainderKg: number;
}

// Tolerancia para comparar sumas de discos fraccionarios (1.25 kg) en coma flotante.
const EPSILON = 1e-9;

/**
 * Reparto codicioso, que es correcto con juegos de discos estándar.
 * Si `remainderKg > 0` la interfaz lo indica en lugar de mentir. Ver documento 04 §10.
 */
export function plateBreakdown(totalKg: number, barKg: number, available: number[]): PlateResult {
  const perSideTarget = (totalKg - barKg) / 2;
  if (perSideTarget < 0) {
    return { perSide: [], achievedKg: barKg, remainderKg: totalKg - barKg };
  }

  const plates = [...available].filter((p) => p > 0).sort((a, b) => b - a);
  const perSide: number[] = [];
  let left = perSideTarget;

  for (const plate of plates) {
    while (left >= plate - EPSILON) {
      perSide.push(plate);
      left -= plate;
    }
  }

  return {
    perSide,
    achievedKg: barKg + (perSideTarget - left) * 2,
    remainderKg: left * 2,
  };
}
