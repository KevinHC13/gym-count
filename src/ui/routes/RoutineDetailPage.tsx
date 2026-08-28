import { useRef, useState } from 'react';
import { useBlocker, useNavigate, useParams } from 'react-router';
import { ChevronDown, ChevronUp, Copy, Plus, Trash2 } from 'lucide-react';
import type {
  Exercise,
  RoutineExerciseId,
  RoutineId,
  RoutineSetId,
  RoutineWithChildren,
} from '@/domain/models';
import { useContainer, useUseCases } from '../app/useContainer';
import { useLoad } from '../hooks/useLoad';
import { useWatch } from '../hooks/useWatch';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { ErrorText } from '../components/ErrorText';
import { ExercisePicker } from '../components/ExercisePicker';
import { EmptyState, Screen } from '../components/Screen';
import { Sheet } from '../components/Sheet';

/**
 * Repeticiones por omisión de una serie nueva. 12 es un tope razonable para la mayoría
 * del trabajo de hipertrofia y, sobre todo, deja la rutina lista para sugerir progresión
 * sin que haya que escribir nada. Se cambia por serie.
 */
const DEFAULT_TARGET_REPS = 12;

/** Número que puede quedar vacío: en una rutina, "sin objetivo" es un valor válido. */
const numberOrNull = (raw: string): number | null => (raw.trim() === '' ? null : Number(raw));
const show = (value: number | null): string => (value === null ? '' : String(value));

export const RoutineDetailPage = () => {
  const { id } = useParams();
  const routineId = id as RoutineId;
  const navigate = useNavigate();
  const { store, ids } = useContainer();
  const { updateRoutine, duplicateRoutine, archiveRoutine, startWorkout } = useUseCases();

  const loaded = useLoad(() => store.routines.getFull(routineId), [store, routineId]);
  const catalog = useWatch(() => store.exercises.watchAll(), [], [store]);
  const [adding, setAdding] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState(false);
  // Las salidas propias de la pantalla —empezar, duplicar, archivar— ya guardan o ya
  // preguntaron: el guardián solo debe atrapar la salida involuntaria. Es una `ref` y no
  // estado porque se marca justo antes de navegar, sin esperar a un render de por medio.
  const leaving = useRef(false);

  // El borrador se rehace cuando la rutina se relee del almacén. Se ajusta durante el
  // render, comparando contra el origen, en vez de en un efecto: así no hay un render
  // intermedio con el borrador viejo.
  const [edited, setEdited] = useState<{
    source: RoutineWithChildren | null;
    value: RoutineWithChildren | null;
  }>({ source: null, value: null });
  if (edited.source !== loaded.value) {
    setEdited({ source: loaded.value, value: loaded.value });
  }
  const draft = edited.value;
  const isDirty = edited.source !== edited.value;

  /**
   * La rutina se guarda a mano, así que salir de la pantalla con cambios los perdía sin
   * decir nada. El bloqueo ofrece guardar antes de irse; es la única navegación de la
   * app que pregunta algo.
   */
  const blocker = useBlocker(() => isDirty && !leaving.current);

  const back = { to: '/routines', label: 'rutinas' };

  if (loaded.loading) return <Screen title="Rutina" back={back} />;
  if (!draft)
    return (
      <Screen title="Rutina" back={back}>
        Esa rutina ya no existe
      </Screen>
    );

  const nameOf = (exerciseId: string) =>
    catalog.find((e) => e.id === exerciseId)?.name ?? 'Ejercicio archivado';

  const setsOf = (parentId: RoutineExerciseId) =>
    draft.sets.filter((s) => s.routineExerciseId === parentId);

  const patch = (next: Partial<RoutineWithChildren>) => {
    setSaved(false);
    setEdited({ source: loaded.value, value: { ...draft, ...next } });
  };

  const move = (index: number, delta: number) => {
    const exercises = [...draft.exercises];
    const target = index + delta;
    if (target < 0 || target >= exercises.length) return;
    [exercises[index], exercises[target]] = [exercises[target]!, exercises[index]!];
    patch({ exercises: exercises.map((e, i) => ({ ...e, position: i + 1 })) });
  };

  const addExercise = (exercise: Exercise) => {
    const parentId = ids.newId<RoutineExerciseId>();
    patch({
      exercises: [
        ...draft.exercises,
        {
          id: parentId,
          routineId,
          exerciseId: exercise.id,
          position: draft.exercises.length + 1,
          supersetGroup: null,
          restSeconds: null,
          notes: null,
        },
      ],
      sets: [
        ...draft.sets,
        {
          id: ids.newId<RoutineSetId>(),
          routineExerciseId: parentId,
          position: 1,
          setType: 'normal',
          target: { repsMin: null, repsMax: DEFAULT_TARGET_REPS, weightKg: null },
          targetRir: null,
        },
      ],
    });
  };

  const addSet = (parentId: RoutineExerciseId) => {
    const siblings = setsOf(parentId);
    const last = siblings.at(-1);
    patch({
      sets: [
        ...draft.sets,
        {
          id: ids.newId<RoutineSetId>(),
          routineExerciseId: parentId,
          position: siblings.length + 1,
          setType: last?.setType ?? 'normal',
          // Una serie nueva hereda el objetivo de la anterior; la primera arranca en 12.
          target: last
            ? { ...last.target }
            : { repsMin: null, repsMax: DEFAULT_TARGET_REPS, weightKg: null },
          targetRir: null,
        },
      ],
    });
  };

  const save = async () => {
    setError(null);
    try {
      await updateRoutine(draft);
      setSaved(true);
      loaded.reload();
    } catch (caught) {
      setError(caught);
    }
  };

  const start = async () => {
    setError(null);
    try {
      // El botón está arriba, antes de las series: si hay ediciones sin guardar se
      // guardan primero, porque la sesión se congela desde el almacén y arrancaría con
      // la rutina vieja.
      if (!saved && isDirty) await updateRoutine(draft);
      leaving.current = true;
      const workoutId = await startWorkout(routineId);
      await navigate(`/session/${workoutId}`);
    } catch (caught) {
      setError(caught);
    }
  };

  const isEmpty = draft.exercises.length === 0;

  return (
    <Screen title={draft.header.name} back={back}>
      {/* Empezar una rutina vacía crea una sesión sin nada que capturar: mientras no
          tenga ejercicios, la acción del día es agregarlos. */}
      {isEmpty ? (
        <EmptyState
          text="Esta rutina todavía no tiene ejercicios"
          action={
            <button type="button" className="button" onClick={() => setAdding(true)}>
              <Plus size={16} aria-hidden="true" /> Agregar ejercicio
            </button>
          }
        />
      ) : (
        <button type="button" className="button button--primary" onClick={() => void start()}>
          Empezar
        </button>
      )}

      {draft.exercises.map((routineExercise, index) => (
        <section key={routineExercise.id} className="routine-exercise">
          <header className="routine-exercise__header">
            <h2 className="section-title">{nameOf(routineExercise.exerciseId)}</h2>
            <div className="routine-exercise__actions">
              <button
                type="button"
                aria-label={`Subir ${nameOf(routineExercise.exerciseId)}`}
                onClick={() => move(index, -1)}
              >
                <ChevronUp size={18} aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={`Bajar ${nameOf(routineExercise.exerciseId)}`}
                onClick={() => move(index, 1)}
              >
                <ChevronDown size={18} aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={`Quitar ${nameOf(routineExercise.exerciseId)}`}
                onClick={() =>
                  patch({
                    exercises: draft.exercises
                      .filter((e) => e.id !== routineExercise.id)
                      .map((e, i) => ({ ...e, position: i + 1 })),
                    sets: draft.sets.filter((s) => s.routineExerciseId !== routineExercise.id),
                  })
                }
              >
                <Trash2 size={18} aria-hidden="true" />
              </button>
            </div>
          </header>

          {/* La etiqueta va una vez por lista, no una por serie. */}
          <p className="eyebrow">repeticiones objetivo por serie</p>

          <ul className="row-list">
            {setsOf(routineExercise.id).map((set, setIndex) => (
              <li key={set.id} className="planned-set">
                <span className="unit">{setIndex + 1}</span>
                <label className="planned-set__field">
                  <input
                    inputMode="numeric"
                    className="num"
                    aria-label={`Serie ${setIndex + 1} de ${nameOf(routineExercise.exerciseId)}: repeticiones`}
                    value={show(set.target.repsMax)}
                    onChange={(event) =>
                      patch({
                        sets: draft.sets.map((s) =>
                          s.id === set.id
                            ? {
                                ...s,
                                target: { ...s.target, repsMax: numberOrNull(event.target.value) },
                              }
                            : s,
                        ),
                      })
                    }
                  />
                </label>
                <button
                  type="button"
                  aria-label={`Quitar serie ${setIndex + 1} de ${nameOf(routineExercise.exerciseId)}`}
                  onClick={() => patch({ sets: draft.sets.filter((s) => s.id !== set.id) })}
                >
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>

          <button type="button" className="button" onClick={() => addSet(routineExercise.id)}>
            <Plus size={16} aria-hidden="true" /> Agregar serie
          </button>
        </section>
      ))}

      {!isEmpty && (
        <>
          {/* Se dice una vez por pantalla, no una vez por ejercicio. */}
          <p className="eyebrow">El peso no se planea: sale de la vez pasada y de la sugerencia</p>

          <button type="button" className="button" onClick={() => setAdding(true)}>
            <Plus size={16} aria-hidden="true" /> Agregar ejercicio
          </button>
        </>
      )}

      <ErrorText error={error} />

      <button
        type="button"
        className={`button${isDirty ? ' button--primary' : ''}`}
        disabled={!isDirty}
        onClick={() => void save()}
      >
        {isDirty ? 'Guardar rutina' : saved ? 'Rutina guardada' : 'Sin cambios por guardar'}
      </button>

      <hr className="hairline" />

      <div className="form__actions form__actions--row">
        <button
          type="button"
          className="button"
          onClick={() => {
            leaving.current = true;
            void duplicateRoutine(routineId).then((copyId) => navigate(`/routines/${copyId}`));
          }}
        >
          <Copy size={16} aria-hidden="true" /> Duplicar
        </button>
        <button type="button" className="button" onClick={() => setArchiving(true)}>
          Archivar
        </button>
      </div>

      {adding && (
        <ExercisePicker
          title="Agregar ejercicio"
          exercises={catalog}
          onPick={(exercise) => {
            addExercise(exercise);
            setAdding(false);
          }}
          onClose={() => setAdding(false)}
        />
      )}

      {archiving && (
        <ConfirmSheet
          title="Archivar la rutina"
          text={`"${draft.header.name}" deja de aparecer en la lista y no se podrá empezar. Las sesiones que ya hiciste con ella se conservan`}
          confirmLabel="Archivar"
          onClose={() => setArchiving(false)}
          onConfirm={() => {
            leaving.current = true;
            void archiveRoutine(routineId).then(() => navigate('/routines'));
          }}
        />
      )}

      {blocker.state === 'blocked' && (
        <Sheet title="Cambios sin guardar" onClose={() => blocker.reset?.()}>
          <p className="confirm__text">Si sales ahora, los cambios de esta rutina se pierden</p>
          <div className="form__actions">
            <button
              type="button"
              className="button button--primary"
              onClick={() => void save().then(() => blocker.proceed?.())}
            >
              Guardar y salir
            </button>
            <button
              type="button"
              className="button button--danger"
              onClick={() => blocker.proceed?.()}
            >
              Salir sin guardar
            </button>
            <button type="button" className="button" onClick={() => blocker.reset?.()}>
              Seguir editando
            </button>
          </div>
        </Sheet>
      )}
    </Screen>
  );
};
