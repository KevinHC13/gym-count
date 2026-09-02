/**
 * Duraciones ofrecidas en la hoja de descanso. Cubren el rango real de una sesión de
 * fuerza: 30-45 s para un accesorio, 1-2 min para trabajo medio, 3-5 min para un
 * básico pesado. Son siete a propósito —caben en dos filas de botones de 48 px y se
 * eligen de un vistazo—; con una lista más larga, elegir entre series cuesta más
 * atención que el descanso mismo.
 */
export const REST_PRESETS_SECONDS = [30, 45, 60, 90, 120, 180, 300] as const;

/** Salto de los botones de ajuste en vivo. */
export const REST_STEP_MS = 15_000;
