import type { OutboxOp, TableName } from '@/ports';

const ENTITY_LABELS: Record<TableName, string> = {
  settings: 'Configuración',
  exerciseGroups: 'Grupo muscular',
  exercises: 'Ejercicio',
  routines: 'Rutina',
  routineExercises: 'Ejercicio de rutina',
  routineSets: 'Serie de rutina',
  workouts: 'Sesión',
  workoutExercises: 'Ejercicio de sesión',
  workoutSets: 'Serie',
  bodyWeights: 'Peso corporal',
};

const readString = (payload: Record<string, unknown>, key: string): string | null => {
  const value = payload[key];
  return typeof value === 'string' && value.length > 0 ? value : null;
};

/** Fecha corta en español a partir de un ISO; sin librerías de fechas. */
const shortDate = (iso: string): string | null => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long' }).format(date);
};

/**
 * Descripción humana de una operación en cuarentena. La pantalla de sincronización dice
 * "Serie de Curl de bíceps, 12 de agosto" y no un UUID: el usuario tiene que poder
 * decidir si reintenta o descarta. Ver documento 03 §2.5.
 */
export function describeOp(op: OutboxOp): string {
  const label = ENTITY_LABELS[op.entity];
  const action = op.op === 'delete' ? 'Borrado de' : '';
  const name =
    readString(op.payload, 'exercise_name') ??
    readString(op.payload, 'name') ??
    readString(op.payload, 'routine_name');
  const when =
    readString(op.payload, 'performed_at') ??
    readString(op.payload, 'started_at') ??
    readString(op.payload, 'measured_on');

  const parts = [action, label.toLowerCase(), name && `de ${name}`, when && shortDate(when)].filter(
    (part): part is string => Boolean(part),
  );
  const text = parts.join(action ? ' ' : ', ').replace(', de ', ' de ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}
