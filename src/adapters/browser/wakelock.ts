import type { WakeLock } from '@/ports';

/**
 * Mantiene la pantalla encendida durante la sesión. No todos los navegadores lo
 * soportan y el permiso puede negarse: fallar aquí no puede tumbar la pantalla de
 * entrenamiento, así que se traga el error y la pantalla se apaga como siempre.
 */
export function makeBrowserWakeLock(): WakeLock {
  let sentinel: WakeLockSentinel | null = null;

  return {
    async acquire() {
      if (!('wakeLock' in navigator)) return;
      try {
        sentinel = await navigator.wakeLock.request('screen');
      } catch {
        sentinel = null;
      }
    },
    release() {
      void sentinel?.release();
      sentinel = null;
    },
  };
}
