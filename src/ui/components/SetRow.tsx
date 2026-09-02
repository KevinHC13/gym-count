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
  kg === null ? '' : `${roundWeight(toDisplay(kg, settings.unit))}`;

/** Un valor sin capturar es un hueco, no un número: el guion largo a 34 px se leía
 * como una línea de dibujo y no como "todavía nada". */
const Value = ({ text, className }: { text: string; className: string }) =>
  text === '' ? (
    <span className={`${className} set-row__blank`} aria-hidden="true">
      ·
    </span>
  ) : (
    <span className={`num ${className}`}>{text}</span>
  );

/** El objetivo que traía la rutina. Un rango se escribe "8–12"; un tope, "12". */
const targetLabel = (target: { repsMin: number | null; repsMax: number | null }): string | null => {
  if (target.repsMin !== null && target.repsMax !== null) {
    return `${target.repsMin}–${target.repsMax}`;
  }
  return target.repsMax !== null ? String(target.repsMax) : null;
};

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
  const target = targetLabel(set.target);
  // Una serie sin repeticiones no es una serie: no cuenta para volumen ni para récords
  // (`isEffective`), así que completarla solo dejaría un hueco marcado como hecho. El
  // peso sí puede faltar —dominadas, fondos— y por eso no bloquea.
  const canComplete = set.reps !== null && set.reps > 0;

  return (
    <li className={`set-row set-row--${state}`} data-state={state}>
      <div className="set-row__main">
        <span className="set-row__index unit">{label}</span>

        {isActive && !set.isCompleted ? (
          <div className="set-row__inputs">
            {/* Sin números fantasma: el campo lleva el valor de verdad, puesto por la
                sesión al abrir la serie. Un gris que parecía relleno y no lo estaba se
                leía como un dato ya capturado. */}
            <NumberField
              label="Peso"
              unit={settings.unit}
              value={set.weightKg}
              step={settings.weightIncrementKg}
              onChange={(weightKg) => onChange({ weightKg })}
            />
            <NumberField
              label="Repeticiones"
              unit="reps"
              value={set.reps}
              step={1}
              mode="numeric"
              onChange={(reps) => onChange({ reps })}
            />
            {/* Objetivo y referencia van bajo los campos, no al lado: compitiendo por
                el ancho con el stepper, un peso de cuatro cifras se encimaba con el
                botón de subir. */}
            {(target || reference) && (
              <span className="set-row__target">
                {target && `objetivo ${target} repeticiones`}
                {target && reference && ' · '}
                {reference &&
                  `la vez pasada ${showWeight(reference.weightKg, settings) || '—'} × ${reference.reps ?? '—'}`}
              </span>
            )}
          </div>
        ) : (
          <button type="button" className="set-row__summary" onClick={onActivate}>
            {/* Sin nada capturado, "· × ·" era un jeroglífico. Una raya dice lo mismo. */}
            {set.weightKg === null && set.reps === null ? (
              <span className="set-row__weight set-row__blank">—</span>
            ) : (
              <>
                <Value text={showWeight(set.weightKg, settings)} className="set-row__weight" />
                {set.weightKg !== null && <span className="unit">{settings.unit}</span>}
                <span className="set-row__times">×</span>
                <Value text={set.reps === null ? '' : String(set.reps)} className="set-row__reps" />
              </>
            )}
            {!set.isCompleted && target && set.reps === null && (
              <span className="set-row__target">obj. {target}</span>
            )}
          </button>
        )}

        {!(isActive && !set.isCompleted) && (
          <span className="set-row__reference">
            {pr === 'e1rm' || pr === 'reps' ? (
              <span className="set-row__record">↑ récord</span>
            ) : reference ? (
              `← ${showWeight(reference.weightKg, settings) || '·'} × ${reference.reps ?? '·'}`
            ) : (
              ''
            )}
          </span>
        )}

        {!set.isCompleted && (
          <button
            type="button"
            className="set-row__complete"
            aria-label={`Completar serie ${label}`}
            disabled={!canComplete}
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
