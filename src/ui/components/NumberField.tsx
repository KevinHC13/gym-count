import { useEffect, useRef, useState } from 'react';
import { Minus, Plus } from 'lucide-react';

interface Props {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  step: number;
  unit?: string;
  /** `decimal` para peso, `numeric` para repeticiones. */
  mode?: 'decimal' | 'numeric';
  min?: number;
  /** Valor de referencia mientras el campo está vacío: lo de la vez pasada, el
   * objetivo de la rutina. Se muestra apagado y no se guarda solo. */
  placeholder?: string;
}

/**
 * Siguiente múltiplo del paso en la dirección pedida. No es "sumar el paso": partiendo
 * de 41.3 con paso 2.5 el usuario quiere 42.5, que es un peso que puede armar con sus
 * discos, no 43.8.
 */
const nextMultiple = (value: number, step: number, direction: 1 | -1): number => {
  const units = value / step;
  const target = direction > 0 ? Math.floor(units + 1e-9) + 1 : Math.ceil(units - 1e-9) - 1;
  return target * step;
};

/** Coma flotante: 42.5 + 2.5 puede dar 45.000000000000004. */
const clean = (value: number): number => Math.round(value * 1000) / 1000;

const ACCELERATE_AFTER_MS = 500;
const REPEAT_MS = 100;

/**
 * Stepper grande con input al centro. Se usa más el stepper que el teclado —entre series,
 * con una mano y las manos con magnesio—, así que el stepper es lo que ocupa espacio.
 * Ver documento 05 §3.2.
 */
export const NumberField = ({
  label,
  value,
  onChange,
  step,
  unit,
  mode = 'decimal',
  min = 0,
  placeholder,
}: Props) => {
  const [text, setText] = useState(value === null ? '' : String(value));
  const [source, setSource] = useState(value);
  const held = useRef<{ timeout?: number; interval?: number }>({});

  // El texto sigue al valor cuando cambia desde fuera (el stepper, o un dato recargado).
  if (source !== value) {
    setSource(value);
    setText(value === null ? '' : String(value));
  }

  /**
   * Base del stepper cuando el campo está vacío: el número fantasma que se está viendo
   * —lo de la vez pasada, el objetivo de la rutina—. Partir de cero con un 10 en gris a
   * la vista hacía que un toque en `+` diera 1: la sugerencia estaba ahí y el control la
   * ignoraba. Así queda a un toque, y la app sigue sin escribir nada por su cuenta.
   */
  const base = (): number => {
    if (value !== null) return value;
    const ghost = Number(placeholder?.replace(',', '.'));
    return placeholder && !Number.isNaN(ghost) ? ghost : 0;
  };

  const bump = (direction: 1 | -1) => {
    onChange(clean(Math.max(min, nextMultiple(base(), step, direction))));
  };

  const startHold = (direction: 1 | -1) => {
    bump(direction);
    // La pulsación sostenida acelera después de medio segundo.
    held.current.timeout = window.setTimeout(() => {
      held.current.interval = window.setInterval(() => bump(direction), REPEAT_MS);
    }, ACCELERATE_AFTER_MS);
  };

  const stopHold = () => {
    window.clearTimeout(held.current.timeout);
    window.clearInterval(held.current.interval);
    held.current = {};
  };

  useEffect(() => stopHold, []);

  return (
    <div className="number-field">
      <button
        type="button"
        className="number-field__step"
        aria-label={`Bajar ${label}`}
        onPointerDown={() => startHold(-1)}
        onPointerUp={stopHold}
        onPointerLeave={stopHold}
        onPointerCancel={stopHold}
      >
        <Minus size={24} aria-hidden="true" />
      </button>

      <label className="number-field__value">
        <input
          className="num"
          inputMode={mode}
          aria-label={label}
          placeholder={placeholder ?? ''}
          value={text}
          onChange={(event) => {
            // Las repeticiones son un conteo: no existen 12.5 repeticiones, y teclear un
            // punto de más dejaba ese número en el historial y en los récords.
            const raw =
              mode === 'numeric' ? event.target.value.replace(/\D/g, '') : event.target.value;
            setText(raw);
            if (raw.trim() === '') return onChange(null);
            const parsed = Number(raw.replace(',', '.'));
            if (!Number.isNaN(parsed)) onChange(parsed);
          }}
        />
        {unit && <span className="unit">{unit}</span>}
      </label>

      <button
        type="button"
        className="number-field__step"
        aria-label={`Subir ${label}`}
        onPointerDown={() => startHold(1)}
        onPointerUp={stopHold}
        onPointerLeave={stopHold}
        onPointerCancel={stopHold}
      >
        <Plus size={24} aria-hidden="true" />
      </button>
    </div>
  );
};
