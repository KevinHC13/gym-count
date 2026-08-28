import type { RoutineId, WorkoutId } from '@/domain/models';
import { DomainError } from '@/domain/errors';
import { buildWorkoutFromRoutine } from '@/domain/rules/buildWorkout';
import type { Clock, Ids, LocalStore } from '@/ports';
import { indexById } from './support';

/**
 * Inicia una sesión. Sin rutina crea una sesión libre, que se llena agregando
 * ejercicios sobre la marcha.
 *
 * Todo ocurre en una sola transacción: header, ejercicios, series y las entradas de
 * outbox que escribe el adaptador. Si no fuera atómico, cerrar la app a media escritura
 * dejaría una sesión sin series. Ver documento 02 §5.2.
 */
export function makeStartWorkout(store: LocalStore, ids: Ids, clock: Clock) {
  return async function startWorkout(routineId: RoutineId | null): Promise<WorkoutId> {
    return store.transact(async (r) => {
      const active = await r.workouts.getActive();
      if (active) throw new DomainError('SESION_ACTIVA_EXISTENTE', { id: active.header.id });

      const workoutId = ids.newId<WorkoutId>();
      const now = clock.now();

      if (routineId === null) {
        await r.workouts.putHeader({
          id: workoutId,
          routineId: null,
          routineName: null,
          status: 'in_progress',
          startedAt: now,
          endedAt: null,
          notes: null,
        });
        return workoutId;
      }

      const routine = await r.routines.getFull(routineId);
      if (!routine) throw new DomainError('RUTINA_NO_ENCONTRADA', { id: routineId });

      // Se incluyen los archivados: una rutina puede referirse a un ejercicio que el
      // usuario archivó y aun así hay que congelar su nombre y su grupo.
      const built = buildWorkoutFromRoutine({
        routine,
        exercises: indexById(await r.exercises.list({ includeArchived: true })),
        groups: indexById(await r.groups.list({ includeArchived: true })),
        workoutId,
        now,
        newId: ids.newId,
      });

      await r.workouts.putHeader(built.header);
      await r.workouts.putExercises(built.exercises);
      await r.workouts.putSets(built.sets);
      return workoutId;
    });
  };
}
