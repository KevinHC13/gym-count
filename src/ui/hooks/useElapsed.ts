import { useEffect, useState } from 'react';
import type { Clock } from '@/ports';

const MINUTE_MS = 60_000;

/**
 * Minutos transcurridos desde `startedAt`. El efecto solo mantiene un latido cada medio
 * minuto; el valor se calcula al renderizar, que es lo que lo hace un dato derivado y no
 * un estado que haya que sincronizar.
 *
 * Se refresca cada medio minuto porque el dato que se lee entre series es "llevo 40
 * min", nunca los segundos, y un tic por segundo despertaría el render de la pantalla
 * más cara de la app sin que cambie nada.
 *
 * La hora sale del puerto `Clock`, no de `Date.now()`, para que los tests sean
 * deterministas. Ver documento 02 §4.
 */
export function useElapsedMinutes(clock: Clock, startedAt: string | null): number | null {
  const [, setTick] = useState(0);

  useEffect(() => {
    if (startedAt === null) return;
    const id = window.setInterval(() => setTick((n) => n + 1), MINUTE_MS / 2);
    return () => window.clearInterval(id);
  }, [startedAt]);

  if (startedAt === null) return null;
  const elapsedMs = new Date(clock.now()).getTime() - new Date(startedAt).getTime();
  return Math.max(0, Math.floor(elapsedMs / MINUTE_MS));
}
