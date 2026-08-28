import { useState } from 'react';
import type { Timer, TimerState } from '@/ports';
import { useWatch } from '../hooks/useWatch';

const IDLE: TimerState = { endsAt: null, remainingMs: 0, running: false };

/** `1:47`. En mono y tabular para que no baile al contar. */
export const formatRemaining = (ms: number): string => {
  const total = Math.ceil(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
};

const Ring = ({ progress }: { progress: number }) => {
  const radius = 14;
  const circumference = 2 * Math.PI * radius;
  return (
    <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true" className="rest-timer__ring">
      <circle cx="16" cy="16" r={radius} className="rest-timer__ring-track" />
      <circle
        cx="16"
        cy="16"
        r={radius}
        className="rest-timer__ring-fill"
        strokeDasharray={circumference}
        strokeDashoffset={circumference * (1 - progress)}
      />
    </svg>
  );
};

/**
 * Barra inferior fija durante la sesión. Tocar el anillo expande a pantalla completa,
 * para dejar el teléfono en el suelo y ver el número de lejos. Ver documento 05 §3.4.
 */
export const RestTimer = ({ timer, totalMs }: { timer: Timer; totalMs: number }) => {
  const state = useWatch(() => timer.watch(), IDLE, [timer]);
  const [expanded, setExpanded] = useState(false);

  if (!state.running && state.remainingMs === 0) return null;

  const progress = totalMs > 0 ? Math.min(1, state.remainingMs / totalMs) : 0;
  const text = formatRemaining(state.remainingMs);

  if (expanded) {
    return (
      <div className="rest-timer rest-timer--expanded">
        <button
          type="button"
          className="rest-timer__number num"
          aria-label="Contraer temporizador"
          onClick={() => setExpanded(false)}
        >
          {text}
        </button>
        <div className="rest-timer__actions">
          <button type="button" className="button" onClick={() => timer.add(-15_000)}>
            −15s
          </button>
          <button type="button" className="button" onClick={() => timer.add(15_000)}>
            +15s
          </button>
          <button type="button" className="button" onClick={() => timer.cancel()}>
            saltar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="rest-timer" role="status" aria-live="assertive">
      <button
        type="button"
        className="rest-timer__face"
        aria-label={`Descanso ${text}. Expandir`}
        onClick={() => setExpanded(true)}
      >
        <Ring progress={progress} />
        <span className="rest-timer__time">{text}</span>
      </button>
      <div className="rest-timer__actions">
        <button type="button" onClick={() => timer.add(-15_000)}>
          −15s
        </button>
        <button type="button" onClick={() => timer.add(15_000)}>
          +15s
        </button>
        <button type="button" onClick={() => timer.cancel()}>
          saltar
        </button>
      </div>
    </div>
  );
};
