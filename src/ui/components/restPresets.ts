/**
 * Duraciones ofrecidas en la hoja de descanso. Cubren el rango real de una sesión de
 * fuerza: 30-45 s para un accesorio, 1-2 min para trabajo medio, 3-5 min para un
 * básico pesado. Con una lista más larga, elegir entre series cuesta más atención que
 * el descanso mismo.
 *
 * Son ocho y no siete porque la rejilla es de cuatro columnas: con siete, la segunda
 * fila dejaba un hueco al final que se leía como algo a medio dibujar. El octavo cae en
 * el salto más grande que quedaba, entre 3 y 5 minutos.
 */
export const REST_PRESETS_SECONDS = [30, 45, 60, 90, 120, 180, 240, 300] as const;

/** Salto de los botones de ajuste en vivo. */
export const REST_STEP_MS = 15_000;
