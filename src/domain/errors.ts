/** Códigos en español a propósito: son parte del contrato con la interfaz, que los
 * mapea a un mensaje. Nunca se muestra el `message` crudo. Ver documento 02 §6.1. */
export type DomainErrorCode =
  | 'SESION_ACTIVA_EXISTENTE'
  | 'RUTINA_NO_ENCONTRADA'
  | 'EJERCICIO_CON_HISTORIAL'
  | 'GRUPO_CON_EJERCICIOS'
  | 'NOMBRE_DUPLICADO'
  | 'OUTBOX_PENDIENTE';

export class DomainError extends Error {
  constructor(
    public readonly code: DomainErrorCode,
    public readonly meta?: unknown,
  ) {
    super(code);
    this.name = 'DomainError';
  }
}

export const isDomainError = (e: unknown): e is DomainError => e instanceof DomainError;
