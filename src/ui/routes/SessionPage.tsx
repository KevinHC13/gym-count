import { useEffect, useRef, useState } from 'react';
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
  /** Series ya prellenadas en este montaje. Ver el efecto de abajo. */
  const prefilled = useRef(new Set<SetId>());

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

  /**
   * Rellena de verdad las series pendientes del ejercicio en curso: lo que hiciste en
   * esa misma serie la vez pasada y, sin historial, el objetivo de la rutina. Antes eso
   * se enseñaba como número fantasma en gris, y un campo que parece lleno sin estarlo
   * se lee como un dato ya capturado.
   *
   * Cada serie se rellena **una sola vez** por montaje, anotada en `prefilled`: sin eso,
   * vaciar el campo a propósito —una serie al fallo, una sin peso— hacía que el efecto
   * lo repusiera en el render siguiente y la app peleara contra el usuario.
   */
  useEffect(() => {
    // Se espera a que la referencia cargue: rellenar con el objetivo algo que la vez
    // pasada sí tiene, y corregirlo un instante después, es peor que no rellenar.
    if (!workout || !current || reference.loading) return;

    const previous = reference.value?.sets ?? [];
    const own = workout.sets.filter((s) => s.workoutExerciseId === current.id).sort(byPosition);
    // Para una serie extra, más allá de las que hiciste la vez pasada, la mejor
    // referencia es la última que acabas de hacer hoy.
    const lastCompleted = [...own].reverse().find((s) => s.isCompleted) ?? null;

    const patches = own.flatMap((set, index) => {
      if (set.isCompleted || prefilled.current.has(set.id)) return [];
      prefilled.current.add(set.id);
      // Por posición, igual que la referencia "← 75 × 8" que la fila ya enseña: la
      // tercera serie se compara con la tercera, no con la primera.
      const source = previous[index] ?? lastCompleted;
      const reps = set.reps ?? source?.reps ?? set.target.repsMax ?? set.target.repsMin;
      // El peso puede faltar de verdad —dominadas, fondos— y ahí se queda vacío.
      const weightKg = set.weightKg ?? source?.weightKg ?? set.target.weightKg;
      if (reps === set.reps && weightKg === set.weightKg) return [];
      return [{ ...set, reps: reps ?? null, weightKg: weightKg ?? null }];
    });

    if (patches.length > 0) void store.workouts.putSets(patches);
  }, [workout, current, reference.loading, reference.value, store]);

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

  const complete = async (set: LoggedSet) => {
    setError(null);
    try {
      // Lo que se guarda es exactamente lo que la fila enseña. Antes había un "peso
      // fantasma" que se adoptaba al completar, porque el campo mostraba en gris el de
      // la vez pasada sin contenerlo; ahora el campo lo contiene de verdad y no hay
      // nada que adoptar a espaldas del usuario.
      const weightKg = set.weightKg;
      const result = await logSet({ setId: set.id, weightKg, reps: set.reps });
      if (result?.pr) setPrBySet((previous) => ({ ...previous, [set.id]: result.pr! }));

      // El descanso arranca solo al completar la serie: es el momento en que empieza,
      // y pedirle al usuario que además pulse "iniciar" con las manos ocupadas sobra.
      const exercise = exercises.find((e) => e.id === set.workoutExerciseId);
      const restSeconds = exercise?.restSeconds ?? settings.defaultRestSeconds;
      void notifier.requestPermission();
      timer.start(restSeconds * 1000);
      // El foco pasa solo a la siguiente serie pendiente: entre series nadie quiere
      // buscar dónde tocar. No hace falta heredarle nada: ya llegó rellena con lo de la
      // vez pasada en su misma posición, que es mejor referencia que la serie de antes.
      const pending = setsOf(set.workoutExerciseId).find((s) => !s.isCompleted && s.id !== set.id);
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
                  onComplete={() => void complete(set)}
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
