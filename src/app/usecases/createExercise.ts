import type { Exercise, ExerciseId, GroupId, LoadType } from '@/domain/models';
import { DomainError } from '@/domain/errors';
import { sameName } from '@/domain/rules/names';
import type { Ids, LocalStore } from '@/ports';

export interface CreateExerciseInput {
  name: string;
  groupId: GroupId;
  loadType?: LoadType;
  isUnilateral?: boolean;
  defaultRestSeconds?: number | null;
  notes?: string | null;
}

export function makeCreateExercise(store: LocalStore, ids: Ids) {
  return async function createExercise(input: CreateExerciseInput): Promise<ExerciseId> {
    return store.transact(async (r) => {
      const existing = await r.exercises.list({ includeArchived: true });
      if (existing.some((e) => sameName(e.name, input.name))) {
        throw new DomainError('NOMBRE_DUPLICADO', { name: input.name });
      }

      const exercise: Exercise = {
        id: ids.newId<ExerciseId>(),
        groupId: input.groupId,
        name: input.name.trim(),
        loadType: input.loadType ?? 'external',
        isUnilateral: input.isUnilateral ?? false,
        defaultRestSeconds: input.defaultRestSeconds ?? null,
        notes: input.notes ?? null,
        isArchived: false,
      };
      await r.exercises.put(exercise);
      return exercise.id;
    });
  };
}
