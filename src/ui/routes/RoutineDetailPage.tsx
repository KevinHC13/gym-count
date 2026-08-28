import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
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
import { ErrorText } from '../components/ErrorText';
import { Screen } from '../components/Screen';
import { Sheet } from '../components/Sheet';

/** Número que puede quedar vacío: en una rutina, "sin objetivo" es un valor válido. */
const numberOrNull = (raw: string): number | null => (raw.trim() === '' ? null : Number(raw));
const show = (value: number | null): string => (value === null ? '' : String(value));

const AddExerciseSheet = ({
  exercises,
  onPick,
  onClose,
}: {
  exercises: Exercise[];
  onPick: (exercise: Exercise) => void;
  onClose: () => void;
}) => (
  <Sheet title="Agregar ejercicio" onClose={onClose}>
    <ul className="row-list">
      {exercises.map((exercise) => (
        <li key={exercise.id}>
          <button
            type="button"
            className="row row--button"
            onClick={() => {
              onPick(exercise);
              onClose();
            }}
          >
            {exercise.name}
          </button>
        </li>
      ))}
    </ul>
  </Sheet>
);

export const RoutineDetailPage = () => {
  const { id } = useParams();
  const routineId = id as RoutineId;
  const navigate = useNavigate();
  const { store, ids } = useContainer();
  const { updateRoutine, duplicateRoutine, archiveRoutine, startWorkout } = useUseCases();

  const loaded = useLoad(() => store.routines.getFull(routineId), [store, routineId]);
  const catalog = useWatch(() => store.exercises.watchAll(), [], [store]);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState(false);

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

  if (loaded.loading) return <Screen title="Rutina" />;
  if (!draft) return <Screen title="Rutina">Esa rutina ya no existe</Screen>;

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
          target: { repsMin: null, repsMax: null, weightKg: null },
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
          target: last ? { ...last.target } : { repsMin: null, repsMax: null, weightKg: null },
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
      const workoutId = await startWorkout(routineId);
      await navigate(`/session/${workoutId}`);
    } catch (caught) {
      setError(caught);
    }
  };

  return (
    <Screen title={draft.header.name}>
      <div className="form__actions form__actions--row">
        <button
          type="button"
          className="button"
          onClick={() =>
            void duplicateRoutine(routineId).then((copyId) => navigate(`/routines/${copyId}`))
          }
        >
          <Copy size={16} aria-hidden="true" /> Duplicar
        </button>
        <button
          type="button"
          className="button"
          onClick={() => void archiveRoutine(routineId).then(() => navigate('/routines'))}
        >
          Archivar
        </button>
      </div>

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

          <ul className="row-list">
            {setsOf(routineExercise.id).map((set, setIndex) => (
              <li key={set.id} className="planned-set">
                <span className="unit">{setIndex + 1}</span>
                <label className="planned-set__field">
                  <span className="unit">reps mín</span>
                  <input
                    inputMode="numeric"
                    aria-label={`Serie ${setIndex + 1} de ${nameOf(routineExercise.exerciseId)}: repeticiones mínimas`}
                    value={show(set.target.repsMin)}
                    onChange={(event) =>
                      patch({
                        sets: draft.sets.map((s) =>
                          s.id === set.id
                            ? {
                                ...s,
                                target: { ...s.target, repsMin: numberOrNull(event.target.value) },
                              }
                            : s,
                        ),
                      })
                    }
                  />
                </label>
                <label className="planned-set__field">
                  <span className="unit">reps máx</span>
                  <input
                    inputMode="numeric"
                    aria-label={`Serie ${setIndex + 1} de ${nameOf(routineExercise.exerciseId)}: repeticiones máximas`}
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
                <label className="planned-set__field">
                  <span className="unit">kg</span>
                  <input
                    inputMode="decimal"
                    aria-label={`Serie ${setIndex + 1} de ${nameOf(routineExercise.exerciseId)}: peso`}
                    value={show(set.target.weightKg)}
                    onChange={(event) =>
                      patch({
                        sets: draft.sets.map((s) =>
                          s.id === set.id
                            ? {
                                ...s,
                                target: { ...s.target, weightKg: numberOrNull(event.target.value) },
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
            <Plus size={16} aria-hidden="true" /> Serie
          </button>
        </section>
      ))}

      <button type="button" className="button" onClick={() => setAdding(true)}>
        <Plus size={16} aria-hidden="true" /> Ejercicio
      </button>

      <ErrorText error={error} />
      {saved && <p className="unit">Rutina guardada</p>}

      <div className="form__actions">
        <button type="button" className="button" onClick={() => void save()}>
          Guardar rutina
        </button>
        <button type="button" className="button button--primary" onClick={() => void start()}>
          Empezar
        </button>
      </div>

      {adding && (
        <AddExerciseSheet
          exercises={catalog}
          onPick={addExercise}
          onClose={() => setAdding(false)}
        />
      )}
    </Screen>
  );
};
