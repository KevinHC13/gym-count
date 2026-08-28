import { useState, type FormEvent } from 'react';
import type { Unit } from '@/domain/models';
import { roundWeight, toDisplay } from '@/domain/rules/units';
import { useContainer, useUseCases } from '../app/useContainer';
import { useLoad } from '../hooks/useLoad';
import { useWatch } from '../hooks/useWatch';
import { ErrorText } from '../components/ErrorText';
import { Screen } from '../components/Screen';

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
        <h2 className="section-title unit">Unidades y discos</h2>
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
        <label className="field">
          <span>Salto de peso</span>
          <input
            inputMode="decimal"
            value={settings.weightIncrementKg}
            onChange={(event) =>
              updateSettings({ weightIncrementKg: Number(event.target.value) || 0 })
            }
          />
        </label>
        <label className="field">
          <span>Peso de la barra</span>
          <input
            inputMode="decimal"
            value={settings.barWeightKg}
            onChange={(event) => updateSettings({ barWeightKg: Number(event.target.value) || 0 })}
          />
        </label>
        <label className="field">
          <span>Descanso por omisión</span>
          <input
            inputMode="numeric"
            value={settings.defaultRestSeconds}
            onChange={(event) =>
              updateSettings({ defaultRestSeconds: Number(event.target.value) || 0 })
            }
          />
        </label>
      </section>

      <section>
        <h2 className="section-title unit">Peso corporal</h2>
        {latest && (
          <p className="unit">
            último: {roundWeight(toDisplay(latest.weightKg, settings.unit))} {settings.unit} ·{' '}
            {latest.measuredOn}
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
        <h2 className="section-title unit">Cuenta</h2>
        <p className="unit">{identity.email}</p>
      </section>
    </Screen>
  );
};
