import type {
  ExerciseId,
  LoggedSet,
  SetId,
  WorkoutExercise,
  WorkoutExerciseId,
} from '@/domain/models';
import { isEffective } from '@/domain/rules/volume';
import type { Clock, Ids, LocalStore, Repos } from '@/ports';
import { byPosition, lastPosition } from './support';

/** Renumera los ejercicios de la sesión desde 1 en el orden recibido. */
const renumber = async (r: Repos, exercises: WorkoutExercise[]): Promise<void> => {
  const ordered = exercises.map((exercise, index) => ({ ...exercise, position: index + 1 }));
  if (ordered.length > 0) await r.workouts.putExercises(ordered);
};

export interface AddExerciseInput {
  exerciseId: ExerciseId;
  /** Series vacías con las que nace el ejercicio. Una, salvo que se pidan más. */
  setCount?: number;
  restSeconds?: number | null;
}

/**
 * Agrega un ejercicio no planeado a la sesión en curso, al final. El nombre, el grupo y
 * el tipo de carga se congelan aquí igual que en `buildWorkoutFromRoutine`: la sesión no
 * consulta el catálogo después de este momento.
 */
export function makeAddExerciseToWorkout(store: LocalStore, ids: Ids, clock: Clock) {
  return async function addExerciseToWorkout(
    input: AddExerciseInput,
  ): Promise<WorkoutExerciseId | null> {
    return store.transact(async (r) => {
      const active = await r.workouts.getActive();
      if (!active) return null;

      const exercise = await r.exercises.get(input.exerciseId);
      if (!exercise) return null;
      const group = await r.groups.get(exercise.groupId);

      const now = clock.now();
      const workoutExerciseId = ids.newId<WorkoutExerciseId>();

      await r.workouts.putExercises([
        {
          id: workoutExerciseId,
          workoutId: active.header.id,
          exerciseId: exercise.id,
          exerciseName: exercise.name,
          groupName: group?.name ?? 'Sin grupo',
          loadType: exercise.loadType,
          isUnilateral: exercise.isUnilateral,
          position: lastPosition(active.exercises) + 1,
          supersetGroup: null,
          restSeconds: input.restSeconds ?? exercise.defaultRestSeconds,
          notes: null,
        },
      ]);

      const setCount = input.setCount ?? 1;
      const sets: LoggedSet[] = Array.from({ length: setCount }, (_, index) => ({
        id: ids.newId<SetId>(),
        workoutExerciseId,
        exerciseId: exercise.id,
        performedAt: now,
        position: index + 1,
        setType: 'normal',
        weightKg: null,
        reps: null,
        rir: null,
        isCompleted: false,
        target: { repsMin: null, repsMax: null, weightKg: null },
        notes: null,
      }));
      if (sets.length > 0) await r.workouts.putSets(sets);

      return workoutExerciseId;
    });
  };
}

/**
 * Sustituye un ejercicio por otro a media sesión, sin perder lo ya hecho.
 *
 * Si el ejercicio saliente tiene series completadas, se queda en la sesión con esas
 * series (son historial real, no se destruyen) y el nuevo entra justo después con
 * tantas series vacías como quedaban pendientes. Si no había nada completado, el
 * saliente desaparece y el nuevo ocupa su lugar. En ningún caso se toca la rutina
 * plantilla: la sesión es un snapshot independiente.
 */
export function makeReplaceExerciseInWorkout(store: LocalStore, ids: Ids, clock: Clock) {
  return async function replaceExerciseInWorkout(
    workoutExerciseId: WorkoutExerciseId,
    nextExerciseId: ExerciseId,
  ): Promise<WorkoutExerciseId | null> {
    return store.transact(async (r) => {
      const active = await r.workouts.getActive();
      const outgoing = active?.exercises.find((e) => e.id === workoutExerciseId);
      if (!active || !outgoing) return null;

      const exercise = await r.exercises.get(nextExerciseId);
      if (!exercise) return null;
      const group = await r.groups.get(exercise.groupId);

      const own = active.sets
        .filter((s) => s.workoutExerciseId === workoutExerciseId)
        .sort(byPosition);
      const completed = own.filter((s) => s.isCompleted);
      const pending = own.filter((s) => !s.isCompleted);

      const now = clock.now();
      const incomingId = ids.newId<WorkoutExerciseId>();
      const incoming: WorkoutExercise = {
        id: incomingId,
        workoutId: active.header.id,
        exerciseId: exercise.id,
        exerciseName: exercise.name,
        groupName: group?.name ?? 'Sin grupo',
        loadType: exercise.loadType,
        isUnilateral: exercise.isUnilateral,
        position: outgoing.position,
        supersetGroup: outgoing.supersetGroup,
        restSeconds: outgoing.restSeconds ?? exercise.defaultRestSeconds,
        notes: null,
      };
      await r.workouts.putExercises([incoming]);

      // Las series pendientes del saliente pasan al entrante conservando su objetivo:
      // se cambió el ejercicio, no el plan del día.
      const carried = pending.map((set, index) => ({
        id: ids.newId<SetId>(),
        workoutExerciseId: incomingId,
        exerciseId: exercise.id,
        performedAt: now,
        position: index + 1,
        setType: set.setType,
        weightKg: null,
        reps: null,
        rir: null,
        isCompleted: false,
        target: { ...set.target },
        notes: null,
      }));
      if (carried.length > 0) await r.workouts.putSets(carried);
      for (const set of pending) await r.workouts.deleteSet(set.id);

      const remaining = active.exercises.filter((e) => e.id !== workoutExerciseId);
      if (completed.length === 0) {
        await r.workouts.deleteExercise(workoutExerciseId);
      } else {
        // El saliente se queda con sus series completadas, justo antes del entrante.
        await r.workouts.putSets(completed.map((set, index) => ({ ...set, position: index + 1 })));
      }

      const ordered = [
        ...remaining.filter((e) => e.position < outgoing.position),
        ...(completed.length === 0 ? [] : [outgoing]),
        incoming,
        ...remaining.filter((e) => e.position > outgoing.position),
      ];
      await renumber(r, ordered);

      return incomingId;
    });
  };
}

/**
 * Salta un ejercicio: se van sus series pendientes y, si no quedó ninguna completada,
 * también el ejercicio. Lo ya registrado nunca se destruye.
 */
export function makeSkipExerciseInWorkout(store: LocalStore) {
  return async function skipExerciseInWorkout(workoutExerciseId: WorkoutExerciseId): Promise<void> {
    return store.transact(async (r) => {
      const active = await r.workouts.getActive();
      const target = active?.exercises.find((e) => e.id === workoutExerciseId);
      if (!active || !target) return;

      const own = active.sets.filter((s) => s.workoutExerciseId === workoutExerciseId);
      const kept = own.filter(isEffective);

      if (kept.length === 0) {
        await r.workouts.deleteExercise(workoutExerciseId);
        await renumber(
          r,
          active.exercises.filter((e) => e.id !== workoutExerciseId).sort(byPosition),
        );
        return;
      }

      for (const set of own) {
        if (!isEffective(set)) await r.workouts.deleteSet(set.id);
      }
      await r.workouts.putSets(
        kept.sort(byPosition).map((set, index) => ({ ...set, position: index + 1 })),
      );
    });
  };
}

/**
 * Fija el descanso del ejercicio en la sesión en curso. Se guarda —y no se queda en
 * memoria de la interfaz— porque el usuario elige la duración una vez y espera que las
 * series siguientes de ese ejercicio ya arranquen con ella, incluso si cerró la app
 * entre series. `null` devuelve el ejercicio al descanso por omisión de los ajustes.
 */
export function makeSetWorkoutExerciseRest(store: LocalStore) {
  return async function setWorkoutExerciseRest(
    workoutExerciseId: WorkoutExerciseId,
    restSeconds: number | null,
  ): Promise<void> {
    return store.transact(async (r) => {
      const active = await r.workouts.getActive();
      const target = active?.exercises.find((e) => e.id === workoutExerciseId);
      if (!target) return;
      await r.workouts.putExercises([{ ...target, restSeconds }]);
    });
  };
}

/** Reordena los ejercicios de la sesión. Los que no vengan en la lista quedan al final,
 * en su orden actual: la interfaz solo manda lo que el usuario movió. */
export function makeReorderWorkoutExercises(store: LocalStore) {
  return async function reorderWorkoutExercises(orderedIds: WorkoutExerciseId[]): Promise<void> {
    return store.transact(async (r) => {
      const active = await r.workouts.getActive();
      if (!active) return;

      const byId = new Map(active.exercises.map((e) => [e.id, e]));
      const ordered = orderedIds
        .map((id) => byId.get(id))
        .filter((e): e is WorkoutExercise => e !== undefined);
      const rest = active.exercises.filter((e) => !orderedIds.includes(e.id)).sort(byPosition);

      await renumber(r, [...ordered, ...rest]);
    });
  };
}
