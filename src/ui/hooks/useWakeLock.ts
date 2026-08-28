import { useEffect } from 'react';
import type { WakeLock } from '@/ports';

/** Mantiene la pantalla encendida mientras el componente esté montado. */
export function useWakeLock(wakeLock: WakeLock): void {
  useEffect(() => {
    void wakeLock.acquire();
    return () => wakeLock.release();
  }, [wakeLock]);
}
