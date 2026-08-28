import type { ExerciseId, GroupId } from './ids';

/**
 * `external`: `weightKg` es la carga levantada (por lado si es unilateral).
 * `bodyweight`: `weightKg` es la carga adicional — positiva lastre, negativa
 * asistencia, nula peso libre. Ver documento 01 §3.2.
 */
export type LoadType = 'external' | 'bodyweight';

export interface ExerciseGroup {
  id: GroupId;
  name: string;
  sortOrder: number;
  isArchived: boolean;
}

export interface Exercise {
  id: ExerciseId;
  groupId: GroupId;
  name: string;
  loadType: LoadType;
  isUnilateral: boolean;
  defaultRestSeconds: number | null;
  notes: string | null;
  isArchived: boolean;
}
