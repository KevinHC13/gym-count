import type { Watchable } from './watchable';

/** Inyectados y no `new Date()` / `randomUUID()` sueltos: los tests tienen que ser
 * deterministas y `updatedAt` decide el ganador en LWW, así que no puede generarse en
 * un lugar impredecible. Ver documento 02 §5.5. */
export interface Clock {
  /** Instante actual en ISO 8601 con zona UTC. */
  now(): string;
}

export interface Ids {
  /** UUID v7 generado en el cliente. Ver documento 01 §2.
   * Es una propiedad y no un método porque se pasa suelta a las reglas de dominio
   * (`buildWorkoutFromRoutine`), y un método desligado de su objeto es un error. */
  newId: <T extends string>() => T;
}

export interface TimerState {
  /** Timestamp objetivo en epoch ms. Es la fuente de verdad del descanso: un
   * `setInterval` se estrangula en segundo plano. */
  endsAt: number | null;
  remainingMs: number;
  running: boolean;
  /** Duración con la que arrancó el descanso, 0 en reposo. Vive aquí y no en la
   * interfaz porque es el denominador del progreso: cuando lo guardaba un `useState`,
   * un remontaje a media cuenta dejaba el anillo vacío con el número corriendo. */
  totalMs: number;
}

export interface Timer {
  start(durationMs: number): void;
  add(deltaMs: number): void;
  pause(): void;
  resume(): void;
  cancel(): void;
  watch(): Watchable<TimerState>;
}

export interface Notifier {
  requestPermission(): Promise<boolean>;
  restFinished(): Promise<void>;
}

export interface NetworkPort {
  isOnline(): boolean;
  watch(): Watchable<boolean>;
}

export interface WakeLock {
  acquire(): Promise<void>;
  release(): void;
}
