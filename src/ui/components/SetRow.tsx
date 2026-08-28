import { Check } from 'lucide-react';
import type { LoggedSet, Settings } from '@/domain/models';
import { toDisplay, roundWeight } from '@/domain/rules/units';
import { NumberField } from './NumberField';
import { PlateBar } from './PlateBar';

export interface SetRowProps {
  set: LoggedSet;
  index: number;
  settings: Settings;
  /** Serie de la misma posición en la sesión anterior, si la hubo. */
  reference?: { weightKg: number | null; reps: number | null } | undefined;
  isActive: boolean;
  /** Récord detectado al completar esta serie. Solo el e1RM avisa. */
  pr?: 'e1rm' | 'reps' | null;
  onActivate: () => void;
  onChange: (patch: { weightKg?: number | null; reps?: number | null }) => void;
  onComplete: () => void;
}

const showWeight = (kg: number | null, settings: Settings): string =>
  kg === null ? '—' : `${roundWeight(toDisplay(kg, settings.unit))}`;

/**
 * La fila de captura, que es el componente más importante de la app: se toca entre
 * series, con una mano. Tres estados —pendiente, activa, completada— y la referencia de
 * la vez pasada siempre a la vista. Ver documento 05 §3.1.
 */
export const SetRow = ({
  set,
  index,
  settings,
  reference,
  isActive,
  pr,
  onActivate,
  onChange,
  onComplete,
}: SetRowProps) => {
  // Las de calentamiento llevan C en lugar de número: no cuentan para nada.
  const label = set.setType === 'warmup' ? 'C' : String(index);
  const state = set.isCompleted ? 'completada' : isActive ? 'activa' : 'pendiente';

  return (
    <li className={`set-row set-row--${state}`} data-state={state}>
      <div className="set-row__main">
        <span className="set-row__index unit">{label}</span>

        {isActive && !set.isCompleted ? (
          <div className="set-row__inputs">
            <NumberField
              label="Peso"
              unit={settings.unit}
              value={set.weightKg}
              step={settings.weightIncrementKg}
              onChange={(weightKg) => onChange({ weightKg })}
            />
            <NumberField
              label="Repeticiones"
              value={set.reps}
              step={1}
              mode="numeric"
              onChange={(reps) => onChange({ reps })}
            />
          </div>
        ) : (
          <button type="button" className="set-row__summary" onClick={onActivate}>
            <span className="num set-row__weight">{showWeight(set.weightKg, settings)}</span>
            <span className="unit">{settings.unit}</span>
            <span className="set-row__times">×</span>
            <span className="num set-row__reps">{set.reps ?? '—'}</span>
          </button>
        )}

        <span className="set-row__reference">
          {pr === 'e1rm' || pr === 'reps' ? (
            <span className="set-row__record">↑ récord</span>
          ) : reference ? (
            `← ${showWeight(reference.weightKg, settings)} × ${reference.reps ?? '—'}`
          ) : (
            ''
          )}
        </span>

        {!set.isCompleted && (
          <button
            type="button"
            className="set-row__complete"
            aria-label={`Completar serie ${label}`}
            onClick={onComplete}
          >
            <Check size={22} aria-hidden="true" />
          </button>
        )}
      </div>

      <PlateBar
        totalKg={set.weightKg}
        barKg={settings.barWeightKg}
        availableKg={settings.availablePlatesKg}
      />
    </li>
  );
};
