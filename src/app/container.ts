import {
  makeBrowserNotifier,
  makeBrowserTimer,
  makeBrowserWakeLock,
  makeSystemClock,
  makeUuidIds,
} from '@/adapters/browser';
import { makeDexieStore, openGymDb, type GymDb } from '@/adapters/dexie';
import type { Clock, Identity, Ids, LocalStore, Notifier, Timer, WakeLock } from '@/ports';
import catalogJson from '@/seed/catalog.v1.json';
import { makeApplySeed, parseSeedCatalog, type SeedResult } from './usecases/applySeed';
import { makeArchiveExercise } from './usecases/archiveExercise';
import { makeArchiveRoutine } from './usecases/archiveRoutine';
import { makeAddExtraSet, makeRemoveSet } from './usecases/addExtraSet';
import { makeCreateExercise } from './usecases/createExercise';
import { makeCreateGroup } from './usecases/createGroup';
import { makeCreateRoutine } from './usecases/createRoutine';
import { makeDeleteExercise } from './usecases/deleteExercise';
import { makeDuplicateRoutine } from './usecases/duplicateRoutine';
import { makeGetPreviousReference } from './usecases/getPreviousReference';
import { makeAbandonWorkout, makeFinishWorkout } from './usecases/finishWorkout';
import { makeLogSet, makeUncompleteSet } from './usecases/logSet';
import {
  makeAddExerciseToWorkout,
  makeReorderWorkoutExercises,
  makeReplaceExerciseInWorkout,
  makeSetWorkoutExerciseRest,
  makeSkipExerciseInWorkout,
} from './usecases/modifyWorkout';
import {
  makeEditPastSet,
  makeGetExerciseProgress,
  makeGetPersonalRecords,
  makeGetExerciseSummaries,
  makeGetWeeklyVolume,
  makeLogBodyWeight,
} from './usecases/progress';
import { makeResumeWorkout } from './usecases/resumeWorkout';
import { makeStartWorkout } from './usecases/startWorkout';
import { makeUnarchiveExercise, makeUpdateExercise } from './usecases/updateExercise';
import { makeUpdateRoutine } from './usecases/updateRoutine';

/** Único archivo que importa de `adapters/`. Todo lo demás recibe puertos. */
export interface Container {
  identity: Identity;
  store: LocalStore;
  clock: Clock;
  ids: Ids;
  wakeLock: WakeLock;
  timer: Timer;
  notifier: Notifier;
  usecases: UseCases;
  /** Cierra la base; la usa el cambio de usuario. */
  close: () => void;
}

export interface UseCases {
  /** Aplica el catálogo semilla del bundle. Ver documento 01 §8. */
  applySeed: () => Promise<SeedResult>;
  createGroup: ReturnType<typeof makeCreateGroup>;
  createExercise: ReturnType<typeof makeCreateExercise>;
  updateExercise: ReturnType<typeof makeUpdateExercise>;
  unarchiveExercise: ReturnType<typeof makeUnarchiveExercise>;
  archiveExercise: ReturnType<typeof makeArchiveExercise>;
  deleteExercise: ReturnType<typeof makeDeleteExercise>;
  createRoutine: ReturnType<typeof makeCreateRoutine>;
  updateRoutine: ReturnType<typeof makeUpdateRoutine>;
  duplicateRoutine: ReturnType<typeof makeDuplicateRoutine>;
  archiveRoutine: ReturnType<typeof makeArchiveRoutine>;
  startWorkout: ReturnType<typeof makeStartWorkout>;
  getPreviousReference: ReturnType<typeof makeGetPreviousReference>;
  getExerciseProgress: ReturnType<typeof makeGetExerciseProgress>;
  getWeeklyVolume: ReturnType<typeof makeGetWeeklyVolume>;
  getPersonalRecords: ReturnType<typeof makeGetPersonalRecords>;
  getExerciseSummaries: ReturnType<typeof makeGetExerciseSummaries>;
  editPastSet: ReturnType<typeof makeEditPastSet>;
  logBodyWeight: ReturnType<typeof makeLogBodyWeight>;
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
  setWorkoutExerciseRest: ReturnType<typeof makeSetWorkoutExerciseRest>;
  reorderWorkoutExercises: ReturnType<typeof makeReorderWorkoutExercises>;
}

/** Arma los casos de uso sobre un almacén cualquiera. Separado de `createContainer`
 * para poder montar la interfaz sobre el almacén en memoria en los tests. */
export function makeUseCases(store: LocalStore, ids: Ids, clock: Clock): UseCases {
  const applySeed = makeApplySeed(store, ids);

  return {
    applySeed: () => applySeed(parseSeedCatalog(catalogJson)),
    createGroup: makeCreateGroup(store, ids),
    createExercise: makeCreateExercise(store, ids),
    updateExercise: makeUpdateExercise(store),
    unarchiveExercise: makeUnarchiveExercise(store),
    archiveExercise: makeArchiveExercise(store),
    deleteExercise: makeDeleteExercise(store),
    createRoutine: makeCreateRoutine(store, ids),
    updateRoutine: makeUpdateRoutine(store),
    duplicateRoutine: makeDuplicateRoutine(store, ids),
    archiveRoutine: makeArchiveRoutine(store),
    startWorkout: makeStartWorkout(store, ids, clock),
    getPreviousReference: makeGetPreviousReference(store),
    getExerciseProgress: makeGetExerciseProgress(store),
    getWeeklyVolume: makeGetWeeklyVolume(store),
    getPersonalRecords: makeGetPersonalRecords(store),
    getExerciseSummaries: makeGetExerciseSummaries(store, clock),
    editPastSet: makeEditPastSet(store),
    logBodyWeight: makeLogBodyWeight(store, ids, clock),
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
    setWorkoutExerciseRest: makeSetWorkoutExerciseRest(store),
    reorderWorkoutExercises: makeReorderWorkoutExercises(store),
  };
}

export async function createContainer(identity: Identity): Promise<Container> {
  const clock = makeSystemClock();
  const ids = makeUuidIds();
  const db: GymDb = await openGymDb(identity.userId);
  const store = makeDexieStore(db, identity.userId, clock);
  // El ajuste se lee al sonar, no aquí: cambiarlo a media sesión tiene que surtir
  // efecto en el descanso siguiente sin recargar la app.
  const notifier = makeBrowserNotifier({
    isSoundEnabled: () => store.settings.get().then((s) => s.timerSound),
  });

  return {
    identity,
    store,
    clock,
    ids,
    wakeLock: makeBrowserWakeLock(),
    timer: makeBrowserTimer({ notifier }),
    notifier,
    usecases: makeUseCases(store, ids, clock),
    close: () => db.close(),
  };
}
