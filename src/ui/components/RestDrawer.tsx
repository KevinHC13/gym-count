import { Minus, Pause, Play, Plus, SkipForward } from 'lucide-react';
import type { Timer, TimerState } from '@/ports';
import { formatRemaining } from './formatRemaining';
import { REST_PRESETS_SECONDS, REST_STEP_MS } from './restPresets';
import { Button } from './ui/button';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from './ui/drawer';
import { Progress } from './ui/progress';
import { ToggleGroup, ToggleGroupItem } from './ui/toggle-group';

export interface RestDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  timer: Timer;
  /** Lo suscribe `RestTimer`: una sola suscripción al puerto para los dos. */
  state: TimerState;
  /** Ejercicio en curso, o null en una sesión sin ejercicios todavía. */
  exerciseName: string | null;
  /** Descanso vigente del ejercicio, en segundos. Es el preset marcado. */
  restSeconds: number;
  onPickRest: (seconds: number) => void;
  /** Lo provee `RestTimer`, que necesita saber que se saltó para no dar el verde. */
  onSkip: () => void;
}

/**
 * Hoja flotante del descanso. Elegir aquí hace dos cosas de un solo toque: arranca el
 * descanso y lo fija para ese ejercicio, porque pedir "elige" y luego "inicia" con las
 * manos ocupadas es un toque de más por serie.
 *
 * La hoja no se cierra al elegir: el número grande es la vista para dejar el teléfono
 * en el suelo (documento 05 §3.4) y además confirma que arrancó. Se sale arrastrando,
 * tocando fuera o con Escape.
 */
export const RestDrawer = ({
  open,
  onOpenChange,
  timer,
  state,
  exerciseName,
  restSeconds,
  onPickRest,
  onSkip,
}: RestDrawerProps) => {
  const isIdle = !state.running && state.remainingMs === 0;
  // En reposo el número muestra la duración elegida, no un 0:00 muerto: es una vista
  // previa de lo que va a arrancar.
  const shownMs = isIdle ? restSeconds * 1000 : state.remainingMs;
  const progress = state.totalMs > 0 ? (state.remainingMs / state.totalMs) * 100 : 100;

  const pick = (seconds: number) => {
    timer.start(seconds * 1000);
    onPickRest(seconds);
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      {/* 560 px centrado es la columna de contenido del resto de la app en pantallas
          anchas (ver `base.css`, .sheet y .bottom-nav): sin el tope, los presets se
          quedaban pegados a la izquierda de un monitor y los botones se estiraban. */}
      <DrawerContent className="mx-auto w-full max-w-[560px] border-border bg-surface-raised text-foreground">
        <DrawerHeader>
          <DrawerTitle className="font-display text-base font-medium">
            {exerciseName === null ? 'Descanso' : `Descanso · ${exerciseName}`}
          </DrawerTitle>
          <DrawerDescription className="text-muted-foreground text-[13px]">
            {exerciseName === null
              ? 'Elige cuánto quieres descansar'
              : 'La duración que elijas queda guardada para este ejercicio'}
          </DrawerDescription>
        </DrawerHeader>

        <div className="flex flex-col gap-6 px-gutter pb-gutter">
          <div className="flex flex-col gap-3">
            <p
              className="text-center font-mono text-7xl leading-none tabular-nums"
              // El número de la hoja no vuelve a anunciar: lo hace la barra inferior,
              // y dos regiones vivas leyendo el mismo segundo se pisan.
              aria-hidden="true"
            >
              {formatRemaining(shownMs)}
            </p>
            <Progress
              value={progress}
              aria-hidden="true"
              className="h-2 bg-hairline [&>[data-slot=progress-indicator]]:bg-timer"
            />
          </div>

          <ToggleGroup
            type="single"
            value={String(restSeconds)}
            aria-label="Duración del descanso"
            // `w-full` no es decorativo: el ToggleGroup de shadcn viene con `w-fit`, así
            // que sin esto la rejilla se encoge al contenido y los presets quedaban
            // apelmazados en la mitad izquierda de la hoja.
            className="grid w-full grid-cols-4 gap-2"
            onValueChange={(value) => {
              // El grupo emite '' al volver a tocar el activo. Reiniciar el mismo
              // descanso es una petición legítima —te distrajiste—, así que se respeta.
              pick(value === '' ? restSeconds : Number(value));
            }}
          >
            {REST_PRESETS_SECONDS.map((seconds) => (
              <ToggleGroupItem
                key={seconds}
                value={String(seconds)}
                // `w-full` vence al `w-auto`/`shrink-0` del componente generado: cada
                // preset ocupa su celda entera y los ocho quedan del mismo tamaño.
                className="min-h-touch w-full rounded-lg border border-input bg-surface font-mono text-base tabular-nums data-[state=on]:border-timer data-[state=on]:bg-timer data-[state=on]:text-chalk"
              >
                {formatRemaining(seconds * 1000)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>

          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="outline"
              className="min-h-touch"
              disabled={isIdle}
              onClick={() => timer.add(-REST_STEP_MS)}
            >
              <Minus aria-hidden="true" /> 15s
            </Button>
            <Button
              variant="outline"
              className="min-h-touch"
              disabled={isIdle}
              onClick={() => timer.add(REST_STEP_MS)}
            >
              <Plus aria-hidden="true" /> 15s
            </Button>
            <Button
              variant="outline"
              className="min-h-touch"
              disabled={isIdle}
              onClick={() => (state.running ? timer.pause() : timer.resume())}
            >
              {state.running ? (
                <>
                  <Pause aria-hidden="true" /> Pausar
                </>
              ) : (
                <>
                  <Play aria-hidden="true" /> Reanudar
                </>
              )}
            </Button>
            <Button
              variant="outline"
              className="min-h-touch"
              disabled={isIdle}
              onClick={() => {
                onSkip();
                onOpenChange(false);
              }}
            >
              <SkipForward aria-hidden="true" /> Saltar
            </Button>
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
};
