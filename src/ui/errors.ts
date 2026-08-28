import { isDomainError, type DomainErrorCode } from '@/domain/errors';

/** El código del error de dominio es el contrato; el texto en español vive aquí y solo
 * aquí. Nunca se muestra el `message` crudo. Ver documento 02 §6.1. */
const MESSAGES: Record<DomainErrorCode, string> = {
  SESION_ACTIVA_EXISTENTE: 'Ya tienes una sesión en curso. Termínala o abandónala primero',
  RUTINA_NO_ENCONTRADA: 'Esa rutina ya no existe',
  EJERCICIO_CON_HISTORIAL: 'Este ejercicio tiene historial. Archívalo en vez de borrarlo',
  GRUPO_CON_EJERCICIOS: 'El grupo todavía tiene ejercicios. Muévelos o archívalos primero',
  NOMBRE_DUPLICADO: 'Ya existe algo con ese nombre',
  OUTBOX_PENDIENTE: 'Hay cambios sin sincronizar. Sincroniza antes de continuar',
};

/** Un ejercicio bloqueado por una rutina no es lo mismo que uno con historial, aunque
 * compartan código. Ver `deleteExercise`. */
const isRoutineReason = (meta: unknown): boolean =>
  typeof meta === 'object' && meta !== null && 'reason' in meta && meta.reason === 'rutina';

export function messageForError(error: unknown): string {
  if (!isDomainError(error)) return 'No se pudo completar la acción. Reintenta';
  if (error.code === 'EJERCICIO_CON_HISTORIAL' && isRoutineReason(error.meta)) {
    return 'Este ejercicio está en una rutina. Quítalo de ahí o archívalo';
  }
  return MESSAGES[error.code];
}
