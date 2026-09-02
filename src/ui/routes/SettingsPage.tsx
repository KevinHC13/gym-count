import { useState, type FormEvent } from 'react';
import type { Unit } from '@/domain/models';
import { roundWeight, toDisplay } from '@/domain/rules/units';
import { useContainer, useUseCases } from '../app/useContainer';
import { useLoad } from '../hooks/useLoad';
import { useWatch } from '../hooks/useWatch';
import { ErrorText } from '../components/ErrorText';
import { Screen } from '../components/Screen';

/** La fecha de una medición se lee, no se descifra: `2026-08-24` es un dato de base. */
const measuredLabel = (isoDate: string): string =>
  new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long' }).format(
    new Date(`${isoDate}T12:00:00.000Z`),
  );

export const SettingsPage = () => {
  const { identity, store } = useContainer();
  const { logBodyWeight } = useUseCases();
  const settings = useWatch(() => store.settings.watch(), null, [store]);
  const bodyWeights = useLoad(() => store.bodyWeights.list(), [store]);
  const [weight, setWeight] = useState('');
  const [error, setError] = useState<unknown>(null);

  const back = { to: '/', label: 'Hoy' };

  if (!settings) return <Screen title="Ajustes" back={back} />;

  const updateSettings = (patch: Partial<typeof settings>) =>
    void store.settings.put({ ...settings, ...patch });

  const submitWeight = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    try {
      await logBodyWeight(Number(weight));
      setWeight('');
      bodyWeights.reload();
    } catch (caught) {
      setError(caught);
    }
  };

  const latest = bodyWeights.value?.at(-1) ?? null;

  return (
    <Screen title="Ajustes" back={back}>
      <section>
        <h2 className="eyebrow">Unidades y discos</h2>
        <label className="field">
          <span>Unidad</span>
          <select
            value={settings.unit}
            onChange={(event) => updateSettings({ unit: event.target.value as Unit })}
          >
            <option value="kg">Kilogramos</option>
            <option value="lb">Libras</option>
          </select>
        </label>
        {/* Todo campo numérico dice su unidad: "2.5" a secas no distingue kilos de
            libras, que es justo el error que la app existe para no cometer. */}
        <label className="field">
          <span>Salto de peso</span>
          <span className="field__with-suffix">
            <input
              inputMode="decimal"
              value={settings.weightIncrementKg}
              onChange={(event) =>
                updateSettings({ weightIncrementKg: Number(event.target.value) || 0 })
              }
            />
            <span className="unit field__suffix">kg</span>
          </span>
        </label>
        <label className="field">
          <span>Peso de la barra</span>
          <span className="field__with-suffix">
            <input
              inputMode="decimal"
              value={settings.barWeightKg}
              onChange={(event) => updateSettings({ barWeightKg: Number(event.target.value) || 0 })}
            />
            <span className="unit field__suffix">kg</span>
          </span>
        </label>
        <label className="field">
          <span>Descanso por omisión</span>
          <span className="field__with-suffix">
            <input
              inputMode="numeric"
              value={settings.defaultRestSeconds}
              onChange={(event) =>
                updateSettings({ defaultRestSeconds: Number(event.target.value) || 0 })
              }
            />
            <span className="unit field__suffix">segundos</span>
          </span>
        </label>
        {/* La vibración no tiene interruptor a propósito: es el aviso que funciona con
            el teléfono en silencio, que es como está en un gimnasio. */}
        <label className="field field--inline">
          <span>Campana al terminar el descanso</span>
          <input
            type="checkbox"
            checked={settings.timerSound}
            onChange={(event) => updateSettings({ timerSound: event.target.checked })}
          />
        </label>
      </section>

      <section>
        <h2 className="eyebrow">Peso corporal</h2>
        {latest && (
          <p className="unit">
            último: {roundWeight(toDisplay(latest.weightKg, settings.unit))} {settings.unit} ·{' '}
            {measuredLabel(latest.measuredOn)}
          </p>
        )}
        <form className="form" onSubmit={(event) => void submitWeight(event)}>
          <label className="field">
            <span>Peso de hoy ({settings.unit})</span>
            <input
              inputMode="decimal"
              value={weight}
              onChange={(event) => setWeight(event.target.value)}
              required
            />
          </label>
          <ErrorText error={error} />
          <button type="submit" className="button">
            Guardar peso
          </button>
        </form>
      </section>

      <section>
        <h2 className="eyebrow">Cuenta</h2>
        <p className="unit">{identity.email}</p>
      </section>
    </Screen>
  );
};
