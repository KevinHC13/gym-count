import type { ExerciseGroup, GroupId } from '@/domain/models';
import { DomainError } from '@/domain/errors';
import { sameName } from '@/domain/rules/names';
import type { Ids, LocalStore } from '@/ports';

export interface CreateGroupInput {
  name: string;
  sortOrder?: number;
}

export function makeCreateGroup(store: LocalStore, ids: Ids) {
  return async function createGroup(input: CreateGroupInput): Promise<GroupId> {
    return store.transact(async (r) => {
      // Los archivados cuentan para el duplicado: el índice único de Postgres solo
      // excluye los borrados.
      const existing = await r.groups.list({ includeArchived: true });
      if (existing.some((g) => sameName(g.name, input.name))) {
        throw new DomainError('NOMBRE_DUPLICADO', { name: input.name });
      }

      const group: ExerciseGroup = {
        id: ids.newId<GroupId>(),
        name: input.name.trim(),
        sortOrder: input.sortOrder ?? (existing.at(-1)?.sortOrder ?? 0) + 10,
        isArchived: false,
      };
      await r.groups.put(group);
      return group.id;
    });
  };
}
