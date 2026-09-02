import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ChevronLeft, MoreHorizontal, Plus } from 'lucide-react';
import type {
  Exercise,
  LoggedSet,
  SetId,
  WorkoutExerciseId,
  WorkoutWithChildren,
} from '@/domain/models';
import { suggestNext } from '@/domain/rules/progression';
import { roundWeight, toDisplay } from '@/domain/rules/units';
import { isEffective } from '@/domain/rules/volume';
import { useContainer, useUseCases } from '../app/useContainer';
import { useElapsedMinutes } from '../hooks/useElapsed';
import { useLoad } from '../hooks/useLoad';
import { useWakeLock } from '../hooks/useWakeLock';
import { useWatch } from '../hooks/useWatch';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { ErrorText } from '../components/ErrorText';
import { ExercisePicker } from '../components/ExercisePicker';
import { RestTimer } from '../components/RestTimer';
import { SetRow } from '../components/SetRow';
import { Sheet } from '../components/Sheet';

const byPosition = <T extends { position: number }>(a: T, b: T) => a.position - b.position;

/** Menú `⋯` del documento 05 §4.3. */
const ActionsSheet = ({
  workoutExerciseId,
  catalog,
  onClose,
}: {
  workoutExerciseId: WorkoutExerciseId | null;
  catalog: Exercise[];
  onClose: () => void;
}) => {
  const navigate = useNavigate();
  const {
    addExerciseToWorkout,
    replaceExerciseInWorkout,
    skipExerciseInWorkout,
    finishWorkout,
    abandonWorkout,
  } = useUseCases();
  const [picking, setPicking] = useState<'agregar' | 'sustituir' | null>(null);
  const [abandoning, setAbandoning] = useState(false);

  if (picking) {
    return (
      <ExercisePicker
        title={picking === 'agregar' ? 'Agregar ejercicio' : 'Sustituir por'}
        exercises={catalog}
        onClose={onClose}
        onPick={(exercise) => {
          const action =
            picking === 'agregar'
              ? addExerciseToWorkout({ exerciseId: exercise.id })
              : workoutExerciseId
                ? replaceExerciseInWorkout(workoutExerciseId, exercise.id)
                : Promise.resolve(null);
          void action.then(onClose);
        }}
      />
    );
  }

  // Abandonar borra el trabajo del día sin deshacer: es lo único de la sesión que
  // pregunta antes. Ver documento 05 §7.
  if (abandoning) {
    return (
      <ConfirmSheet
        title="Abandonar la sesión"
        text="Las series que capturaste hoy dejan de contar para tu volumen y tus récords. No se puede deshacer"
        confirmLabel="Abandonar"
        onClose={() => setAbandoning(false)}
        onConfirm={() => void abandonWorkout().then(() => navigate('/'))}
      />
    );
  }

  return (
    <Sheet title="Acciones" onClose={onClose}>
      <div className="form__actions">
        <button
          type="button"
          className="button button--primary"
          onClick={() =>
            void finishWorkout().then((id) => navigate(id ? `/workouts/${id}?resumen=1` : '/'))
          }
        >
          Terminar entrenamiento
        </button>
        <button type="button" className="button" onClick={() => setPicking('agregar')}>
          Agregar ejercicio
        </button>
        <button
          type="button"
          className="button"
          disabled={workoutExerciseId === null}
          onClick={() => setPicking('sustituir')}
        >
          Sustituir ejercicio
        </button>
        <button
          type="button"
          className="button"
          disabled={workoutExerciseId === null}
          onClick={() =>
            void skipExerciseInWorkout(workoutExerciseId as WorkoutExerciseId).then(onClose)
          }
        >
          Saltar ejercicio
        </button>
        <button type="button" className="button button--danger" onClick={() => setAbandoning(true)}>
          Abandonar
        </button>
      </div>
    </Sheet>
  );
};

export const SessionPage = () => {
  const { store, wakeLock, timer, notifier, clock } = useContainer();
  const { logSet, uncompleteSet, addExtraSet, getPreviousReference, setWorkoutExerciseRest } =
    useUseCases();

  // La sesión vive en el almacén, no en memoria de la interfaz: por eso cerrar la app a
  // media serie y volver continúa exactamente donde se quedó. Ver documento 02 §11.
  const workout = useWatch<WorkoutWithChildren | null>(() => store.workouts.watchActive(), null, [
    store,
  ]);
  const settings = useWatch(() => store.settings.watch(), null, [store]);
  const catalog = useWatch(() => store.exercises.watchAll(), [], [store]);

  const [activeSetId, setActiveSetId] = useState<SetId | null>(null);
  const [openExerciseId, setOpenExerciseId] = useState<WorkoutExerciseId | null>(null);
  const [prBySet, setPrBySet] = useState<Record<string, 'e1rm' | 'reps'>>({});
  const [showActions, setShowActions] = useState(false);
  const [error, setError] = useState<unknown>(null);

  useWakeLock(wakeLock);
  const elapsedMinutes = useElapsedMinutes(clock, workout?.header.startedAt ?? null);

  const exercises = [...(workout?.exercises ?? [])].sort(byPosition);
  // El ejercicio en curso es el primero con algo pendiente, salvo que el usuario abra otro.
  const currentId =
    openExerciseId ??
    exercises.find((exercise) =>
      (workout?.sets ?? []).some((s) => s.workoutExerciseId === exercise.id && !s.isCompleted),
    )?.id ??
    exercises[0]?.id ??
    null;
  const current = exercises.find((e) => e.id === currentId) ?? null;

  const reference = useLoad(
    () =>
      current && workout
        ? getPreviousReference(current.exerciseId, workout.header.id)
        : Promise.resolve(null),
    [current?.exerciseId, workout?.header.id],
  );

  if (!workout || !settings) {
    return (
      <main className="session">
        <header className="session__header">
          <Link to="/" aria-label="Volver a Hoy" className="icon-link">
            <ChevronLeft size={22} aria-hidden="true" />
          </Link>
          <h1 className="session__title num">Sesión libre</h1>
        </header>
        <p>No hay ninguna sesión en curso</p>
      </main>
    );
  }

  const setsOf = (exerciseId: WorkoutExerciseId) =>
    workout.sets.filter((s) => s.workoutExerciseId === exerciseId).sort(byPosition);

  // La serie abierta por omisión es la primera pendiente del ejercicio en curso: sin
  // esto había que tocar la fila antes de poder tocar el stepper, un toque de más por
  // serie con las manos ocupadas.
  const currentSets = currentId ? setsOf(currentId) : [];
  const openSetId = activeSetId ?? currentSets.find((s) => !s.isCompleted)?.id ?? null;

  const patchSet = (set: LoggedSet, patch: Partial<LoggedSet>) =>
    void store.workouts.putSets([{ ...set, ...patch }]);

  /**
   * `ghostWeightKg` es el peso que la fila estaba mostrando en gris —el de la vez pasada—
   * cuando el campo quedó vacío. Se adopta al completar: el usuario vio ese número y
   * confirmó la fila, y la alternativa era guardar una serie sin peso, que es un hueco en
   * el tonelaje y en los récords. Sin fantasma no se inventa nada: las dominadas y los
   * fondos se registran sin peso y así deben quedar.
   */
  const complete = async (set: LoggedSet, ghostWeightKg: number | null) => {
    setError(null);
    try {
      // Se pasa a `logSet` y ya: escribirlo antes con `patchSet` era una segunda
      // escritura corriendo contra la transacción, capaz de deshacer el completado.
      const weightKg = set.weightKg ?? ghostWeightKg;
      const result = await logSet({ setId: set.id, weightKg, reps: set.reps });
      if (result?.pr) setPrBySet((previous) => ({ ...previous, [set.id]: result.pr! }));

      // El descanso arranca solo al completar la serie: es el momento en que empieza,
      // y pedirle al usuario que además pulse "iniciar" con las manos ocupadas sobra.
      const exercise = exercises.find((e) => e.id === set.workoutExerciseId);
      const restSeconds = exercise?.restSeconds ?? settings.defaultRestSeconds;
      void notifier.requestPermission();
      timer.start(restSeconds * 1000);
      // El foco pasa solo a la siguiente serie pendiente: entre series nadie quiere
      // buscar dónde tocar.
      const pending = setsOf(set.workoutExerciseId).find((s) => !s.isCompleted && s.id !== set.id);
      // La siguiente serie hereda el peso de la que se acaba de hacer: en la práctica
      // casi todas las series de un ejercicio van al mismo peso, y volver a teclearlo
      // era la fricción más repetida de la sesión. Las repeticiones no se heredan
      // —son justo lo que cambia— y llegan como sugerencia en el campo vacío.
      if (pending && pending.weightKg === null && weightKg !== null) {
        patchSet(pending, { weightKg });
      }
      setActiveSetId(pending?.id ?? null);
      reference.reload();
    } catch (caught) {
      setError(caught);
    }
  };

  const suggestion =
    current && reference.value
      ? suggestNext(
          reference.value.sets,
          setsOf(current.id)[0]?.target ?? { repsMin: null, repsMax: null, weightKg: null },
          settings.weightIncrementKg,
        )
      : null;

  const referenceFor = (index: number) => {
    const previous = reference.value?.sets[index];
    return previous ? { weightKg: previous.weightKg, reps: previous.reps } : undefined;
  };

  const totalSets = workout.sets.length;
  const doneSets = workout.sets.filter(isEffective).length;

  return (
    <main className="session">
      <header className="session__header">
        <Link to="/" aria-label="Volver a Hoy" className="icon-link">
          <ChevronLeft size={22} aria-hidden="true" />
        </Link>
        <h1 className="session__title num">{workout.header.routineName ?? 'Sesión libre'}</h1>
        {elapsedMinutes !== null && (
          <span className="unit session__meta">{elapsedMinutes} min</span>
        )}
        <button
          type="button"
          aria-label="Acciones de la sesión"
          className="icon-link"
          onClick={() => setShowActions(true)}
        >
          <MoreHorizontal size={22} aria-hidden="true" />
        </button>
      </header>

      <ErrorText error={error} />

      {exercises.length === 0 && (
        <p>Esta sesión no tiene ejercicios. Agrega uno desde el menú de acciones</p>
      )}

      {exercises.map((exercise) => {
        const sets = setsOf(exercise.id);
        const done = sets.filter(isEffective).length;

        if (exercise.id !== currentId) {
          // Colapsado, con su progreso. Ver documento 05 §4.3.
          return (
            <button
              key={exercise.id}
              type="button"
              className="row row--button"
              onClick={() => {
                setOpenExerciseId(exercise.id);
                setActiveSetId(null);
              }}
            >
              <span>{exercise.exerciseName}</span>
              <span className="unit">
                {done}/{sets.length}
              </span>
            </button>
          );
        }

        return (
          <section key={exercise.id} className="session-exercise">
            <h2 className="section-title">{exercise.exerciseName}</h2>
            <p className="unit session-exercise__facts">
              <span>{exercise.groupName}</span>
              {exercise.restSeconds !== null && <span>· descanso {exercise.restSeconds}s</span>}
              {reference.value?.best && (
                <span>
                  · mejor {roundWeight(toDisplay(reference.value.best.weightKg, settings.unit))}{' '}
                  {settings.unit} × {reference.value.best.reps}
                </span>
              )}
            </p>
            {suggestion && (
              <p className="suggestion">
                {suggestion.reason === 'subir'
                  ? `Completaste el rango. Prueba ${roundWeight(toDisplay(suggestion.weightKg, settings.unit))} ${settings.unit}`
                  : `Busca una repetición más a ${roundWeight(toDisplay(suggestion.weightKg, settings.unit))} ${settings.unit}`}
              </p>
            )}

            <ul className="row-list">
              {sets.map((set, index) => (
                <SetRow
                  key={set.id}
                  set={set}
                  index={index + 1}
                  settings={settings}
                  reference={referenceFor(index)}
                  isActive={openSetId === set.id}
                  pr={prBySet[set.id] ?? null}
                  onActivate={() =>
                    set.isCompleted ? void uncompleteSet(set.id) : setActiveSetId(set.id)
                  }
                  onChange={(patch) => patchSet(set, patch)}
                  onComplete={() => void complete(set, referenceFor(index)?.weightKg ?? null)}
                />
              ))}
            </ul>

            <button type="button" className="button" onClick={() => void addExtraSet(exercise.id)}>
              <Plus size={16} aria-hidden="true" /> Agregar serie
            </button>
          </section>
        );
      })}

      {totalSets > 0 && (
        <p className="unit session__progress">
          <span>
            {doneSets} de {totalSets} series
          </span>
        </p>
      )}

      <RestTimer
        timer={timer}
        exerciseName={current?.exerciseName ?? null}
        restSeconds={current?.restSeconds ?? settings.defaultRestSeconds}
        onPickRest={(seconds) => {
          // Este toque es la única oportunidad de desbloquear el audio y pedir el
          // permiso si el descanso arrancó desde la hoja y no al completar una serie:
          // sin un gesto del usuario, la campana del final nunca sonaría.
          void notifier.requestPermission();
          if (currentId) void setWorkoutExerciseRest(currentId, seconds);
        }}
      />

      {showActions && (
        <ActionsSheet
          workoutExerciseId={currentId}
          catalog={catalog}
          onClose={() => setShowActions(false)}
        />
      )}
    </main>
  );
};
