import { useState, type FormEvent } from 'react';
import type { Exercise, ExerciseGroup, GroupId, LoadType } from '@/domain/models';
import { useUseCases } from '../app/useContainer';
import { ErrorText } from '../components/ErrorText';
import { Sheet } from '../components/Sheet';

interface Props {
  groups: ExerciseGroup[];
  /** Si viene, se edita; si no, se crea. */
  exercise?: Exercise | undefined;
  onClose: () => void;
}

/** Los campos del documento 05 §4.6, en el mismo orden. */
export const ExerciseSheet = ({ groups, exercise, onClose }: Props) => {
  const { createExercise, updateExercise, archiveExercise, unarchiveExercise } = useUseCases();
  const [name, setName] = useState(exercise?.name ?? '');
  const [groupId, setGroupId] = useState<string>(exercise?.groupId ?? groups[0]?.id ?? '');
  const [loadType, setLoadType] = useState<LoadType>(exercise?.loadType ?? 'external');
  const [isUnilateral, setIsUnilateral] = useState(exercise?.isUnilateral ?? false);
  const [restSeconds, setRestSeconds] = useState(
    exercise?.defaultRestSeconds === null || exercise?.defaultRestSeconds === undefined
      ? ''
      : String(exercise.defaultRestSeconds),
  );
  const [error, setError] = useState<unknown>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const defaultRestSeconds = restSeconds.trim() === '' ? null : Number(restSeconds);

    try {
      if (exercise) {
        await updateExercise({
          ...exercise,
          name,
          groupId: groupId as GroupId,
          loadType,
          isUnilateral,
          defaultRestSeconds,
        });
      } else {
        await createExercise({
          name,
          groupId: groupId as GroupId,
          loadType,
          isUnilateral,
          defaultRestSeconds,
        });
      }
      onClose();
    } catch (caught) {
      setError(caught);
    }
  };

  return (
    <Sheet title={exercise ? 'Editar ejercicio' : 'Nuevo ejercicio'} onClose={onClose}>
      <form className="form" onSubmit={(event) => void submit(event)}>
        <label className="field">
          <span>Nombre</span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoFocus
            required
          />
        </label>

        <label className="field">
          <span>Grupo</span>
          <select value={groupId} onChange={(event) => setGroupId(event.target.value)}>
            {groups.map((group) => (
              <option key={group.id} value={group.id}>
                {group.name}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Tipo de carga</span>
          <select
            value={loadType}
            onChange={(event) => setLoadType(event.target.value as LoadType)}
          >
            <option value="external">Externa</option>
            <option value="bodyweight">Peso corporal</option>
          </select>
        </label>

        <label className="field field--inline">
          <span>Unilateral</span>
          <input
            type="checkbox"
            checked={isUnilateral}
            onChange={(event) => setIsUnilateral(event.target.checked)}
          />
        </label>

        <label className="field">
          <span>Descanso sugerido</span>
          <input
            inputMode="numeric"
            value={restSeconds}
            onChange={(event) => setRestSeconds(event.target.value)}
            placeholder="90"
          />
        </label>

        <ErrorText error={error} />

        <div className="form__actions">
          <button type="submit" className="button button--primary">
            {exercise ? 'Guardar ejercicio' : 'Crear ejercicio'}
          </button>
          {exercise &&
            (exercise.isArchived ? (
              <button
                type="button"
                className="button"
                onClick={() => void unarchiveExercise(exercise.id).then(onClose)}
              >
                Desarchivar
              </button>
            ) : (
              <button
                type="button"
                className="button"
                onClick={() => void archiveExercise(exercise.id).then(onClose)}
              >
                Archivar
              </button>
            ))}
        </div>
      </form>
    </Sheet>
  );
};
