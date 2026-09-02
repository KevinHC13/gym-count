import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Minus, Plus, SkipForward, Timer as TimerIcon } from 'lucide-react';
import type { Timer, TimerState } from '@/ports';
import { useWatch } from '../hooks/useWatch';
import { formatRemaining } from './formatRemaining';
/**
 * La hoja se carga cuando se abre, no al entrar en la sesión. Arrastra vaul y las
 * primitivas de Radix, y eso es peso que no tiene por qué estar en el arranque de la
 * pantalla que se usa entre series: aquí lo que importa es que la primera serie se
 * pinte ya. Verificado en la suite: montarla de entrada le costaba a los tests de la
 * sesión un 50 % más de tiempo.
 */
const RestDrawer = lazy(() =>
  import('./RestDrawer').then((module) => ({ default: module.RestDrawer })),
);
import { REST_STEP_MS } from './restPresets';

const IDLE: TimerState = { endsAt: null, remainingMs: 0, running: false, totalMs: 0 };

/** Cuánto se queda la barra en verde al terminar. Ver documento 05 §3.4. */
const DONE_FLASH_MS = 3000;

const Ring = ({ progress }: { progress: number }) => {
  const radius = 14;
  const circumference = 2 * Math.PI * radius;
  return (
    <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true" className="-rotate-90">
      <circle
        cx="16"
        cy="16"
        r={radius}
        fill="none"
        stroke="var(--hairline-firm)"
        strokeWidth="3"
      />
      <circle
        cx="16"
        cy="16"
        r={radius}
        fill="none"
        stroke="var(--timer)"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={circumference * (1 - progress)}
      />
    </svg>
  );
};

export interface RestTimerProps {
  timer: Timer;
  /** Ejercicio en curso: la hoja dice a qué ejercicio afecta la elección. */
  exerciseName: string | null;
  /** Descanso vigente del ejercicio, en segundos. */
  restSeconds: number;
  onPickRest: (seconds: number) => void;
}

/**
 * Barra inferior fija durante la sesión. Existe siempre, también en reposo: el botón de
 * descanso tiene que estar disponible sin haber completado una serie —te pasas de tiempo
 * calentando, o quieres descansar entre ejercicios— y una barra que aparece y desaparece
 * mueve la lista de series bajo el pulgar.
 *
 * Tocarla abre la hoja con los presets. Ver documento 05 §3.4.
 */
export const RestTimer = ({ timer, exerciseName, restSeconds, onPickRest }: RestTimerProps) => {
  const state = useWatch(() => timer.watch(), IDLE, [timer]);
  const [open, setOpen] = useState(false);
  /** Se queda montado tras la primera apertura para no perder la animación de salida. */
  const [hasOpened, setHasOpened] = useState(false);
  const [justFinished, setJustFinished] = useState(false);
  const wasRunning = useRef(false);
  /** `cancel()` deja el mismo estado que terminar —parado en 0—, así que desde
   * `TimerState` no se distinguen. Quien sabe la diferencia es quien pulsa saltar. */
  const skipping = useRef(false);

  const openDrawer = () => {
    setHasOpened(true);
    setOpen(true);
  };

  const skip = () => {
    skipping.current = true;
    timer.cancel();
  };

  // El verde al terminar es la única señal visual de que el descanso acabó si el
  // teléfono estaba en silencio y la notificación no se vio. Se dispara en el flanco
  // corriendo → parado en 0; pausar deja resto y no cuenta.
  useEffect(() => {
    const ranOut = wasRunning.current && !state.running && state.remainingMs === 0;
    wasRunning.current = state.running;
    if (!ranOut) return undefined;
    if (skipping.current) {
      skipping.current = false;
      return undefined;
    }
    setJustFinished(true);
    const clear = setTimeout(() => setJustFinished(false), DONE_FLASH_MS);
    return () => clearTimeout(clear);
  }, [state.running, state.remainingMs]);

  const isIdle = !state.running && state.remainingMs === 0;
  const progress = state.totalMs > 0 ? Math.min(1, state.remainingMs / state.totalMs) : 0;
  const text = formatRemaining(state.remainingMs);

  return (
    <>
      <div
        className={[
          'fixed bottom-0 left-1/2 z-10 w-full max-w-[560px] -translate-x-1/2',
          'flex h-16 items-center justify-between gap-2',
          'border-x border-t border-border px-gutter pb-[env(safe-area-inset-bottom)]',
          justFinished ? 'bg-ok text-canvas' : 'bg-surface text-foreground',
        ].join(' ')}
        role="status"
        aria-live="assertive"
      >
        {isIdle ? (
          <button
            type="button"
            className="-mx-gutter flex h-full flex-1 items-center gap-3 px-gutter text-left"
            aria-label={`Descansar ${formatRemaining(restSeconds * 1000)}. Elegir duración`}
            onClick={openDrawer}
          >
            <TimerIcon size={20} aria-hidden="true" />
            <span className="font-display text-base">Descanso</span>
            <span className="font-mono text-base tabular-nums text-muted-foreground">
              {formatRemaining(restSeconds * 1000)}
            </span>
          </button>
        ) : (
          <>
            {/* Ocupa todo el hueco hasta los controles, y el alto entero de la barra:
                apuntar al número con el pulgar entre series es más puntería de la que
                nadie tiene libre. El margen negativo recupera el `padding` de la barra
                para que el borde izquierdo también responda. */}
            <button
              type="button"
              className="-ml-gutter flex h-full flex-1 items-center gap-3 pl-gutter text-left"
              aria-label={`Descanso ${text}. Ajustar`}
              onClick={openDrawer}
            >
              <Ring progress={progress} />
              <span className="font-mono text-2xl tabular-nums">{text}</span>
            </button>
            <div className="flex items-center gap-2 text-muted-foreground">
              <button
                type="button"
                className="min-h-touch px-1 text-sm"
                aria-label="Quitar 15 segundos"
                onClick={() => timer.add(-REST_STEP_MS)}
              >
                <Minus size={18} aria-hidden="true" className="inline" />
                15s
              </button>
              <button
                type="button"
                className="min-h-touch px-1 text-sm"
                aria-label="Agregar 15 segundos"
                onClick={() => timer.add(REST_STEP_MS)}
              >
                <Plus size={18} aria-hidden="true" className="inline" />
                15s
              </button>
              <button
                type="button"
                className="min-h-touch px-1 text-sm"
                aria-label="Saltar el descanso"
                onClick={skip}
              >
                <SkipForward size={18} aria-hidden="true" className="inline" /> saltar
              </button>
            </div>
          </>
        )}
      </div>

      {hasOpened && (
        <Suspense fallback={null}>
          <RestDrawer
            open={open}
            onOpenChange={setOpen}
            timer={timer}
            state={state}
            exerciseName={exerciseName}
            restSeconds={restSeconds}
            onPickRest={onPickRest}
            onSkip={skip}
          />
        </Suspense>
      )}
    </>
  );
};
