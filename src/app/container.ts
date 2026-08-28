import { makeSystemClock, makeUuidIds } from '@/adapters/browser';
import { makeDexieStore, openGymDb, type GymDb } from '@/adapters/dexie';
import type { Clock, Identity, Ids, LocalStore } from '@/ports';
import { makeArchiveExercise } from './usecases/archiveExercise';
import { makeAddExtraSet, makeRemoveSet } from './usecases/addExtraSet';
import { makeCreateExercise } from './usecases/createExercise';
import { makeCreateGroup } from './usecases/createGroup';
import { makeCreateRoutine } from './usecases/createRoutine';
import { makeDeleteExercise } from './usecases/deleteExercise';
import { makeDuplicateRoutine } from './usecases/duplicateRoutine';
import { makeAbandonWorkout, makeFinishWorkout } from './usecases/finishWorkout';
import { makeLogSet, makeUncompleteSet } from './usecases/logSet';
import {
  makeAddExerciseToWorkout,
  makeReorderWorkoutExercises,
  makeReplaceExerciseInWorkout,
  makeSkipExerciseInWorkout,
} from './usecases/modifyWorkout';
import { makeResumeWorkout } from './usecases/resumeWorkout';
import { makeStartWorkout } from './usecases/startWorkout';
import { makeUpdateRoutine } from './usecases/updateRoutine';

/** Único archivo que importa de `adapters/`. Todo lo demás recibe puertos. */
export interface Container {
  identity: Identity;
  store: LocalStore;
  clock: Clock;
  ids: Ids;
  usecases: UseCases;
  /** Cierra la base; la usa el cambio de usuario. */
  close: () => void;
}

export interface UseCases {
  createGroup: ReturnType<typeof makeCreateGroup>;
  createExercise: ReturnType<typeof makeCreateExercise>;
  archiveExercise: ReturnType<typeof makeArchiveExercise>;
  deleteExercise: ReturnType<typeof makeDeleteExercise>;
  createRoutine: ReturnType<typeof makeCreateRoutine>;
  updateRoutine: ReturnType<typeof makeUpdateRoutine>;
  duplicateRoutine: ReturnType<typeof makeDuplicateRoutine>;
  startWorkout: ReturnType<typeof makeStartWorkout>;
  resumeWorkout: ReturnType<typeof makeResumeWorkout>;
  finishWorkout: ReturnType<typeof makeFinishWorkout>;
  abandonWorkout: ReturnType<typeof makeAbandonWorkout>;
  logSet: ReturnType<typeof makeLogSet>;
  uncompleteSet: ReturnType<typeof makeUncompleteSet>;
  addExtraSet: ReturnType<typeof makeAddExtraSet>;
  removeSet: ReturnType<typeof makeRemoveSet>;
  addExerciseToWorkout: ReturnType<typeof makeAddExerciseToWorkout>;
  replaceExerciseInWorkout: ReturnType<typeof makeReplaceExerciseInWorkout>;
  skipExerciseInWorkout: ReturnType<typeof makeSkipExerciseInWorkout>;
  reorderWorkoutExercises: ReturnType<typeof makeReorderWorkoutExercises>;
}

/** Arma los casos de uso sobre un almacén cualquiera. Separado de `createContainer`
 * para poder montar la interfaz sobre el almacén en memoria en los tests. */
export function makeUseCases(store: LocalStore, ids: Ids, clock: Clock): UseCases {
  return {
    createGroup: makeCreateGroup(store, ids),
    createExercise: makeCreateExercise(store, ids),
    archiveExercise: makeArchiveExercise(store),
    deleteExercise: makeDeleteExercise(store),
    createRoutine: makeCreateRoutine(store, ids),
    updateRoutine: makeUpdateRoutine(store),
    duplicateRoutine: makeDuplicateRoutine(store, ids),
    startWorkout: makeStartWorkout(store, ids, clock),
    resumeWorkout: makeResumeWorkout(store),
    finishWorkout: makeFinishWorkout(store, clock),
    abandonWorkout: makeAbandonWorkout(store),
    logSet: makeLogSet(store, clock),
    uncompleteSet: makeUncompleteSet(store),
    addExtraSet: makeAddExtraSet(store, ids, clock),
    removeSet: makeRemoveSet(store),
    addExerciseToWorkout: makeAddExerciseToWorkout(store, ids, clock),
    replaceExerciseInWorkout: makeReplaceExerciseInWorkout(store, ids, clock),
    skipExerciseInWorkout: makeSkipExerciseInWorkout(store),
    reorderWorkoutExercises: makeReorderWorkoutExercises(store),
  };
}

export async function createContainer(identity: Identity): Promise<Container> {
  const clock = makeSystemClock();
  const ids = makeUuidIds();
  const db: GymDb = await openGymDb(identity.userId);
  const store = makeDexieStore(db, identity.userId, clock);

  return {
    identity,
    store,
    clock,
    ids,
    usecases: makeUseCases(store, ids, clock),
    close: () => db.close(),
  };
}
