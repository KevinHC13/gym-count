import { useState } from 'react';
import type { LoggedSet, SetId, Settings } from '@/domain/models';
import { NumberField } from '../../components/NumberField';
import { PlateBar } from '../../components/PlateBar';
import { SetRow } from '../../components/SetRow';

const SETTINGS: Settings = {
  unit: 'kg',
  weightIncrementKg: 2.5,
  barWeightKg: 20,
  availablePlatesKg: [25, 20, 15, 10, 5, 2.5, 1.25],
  defaultRestSeconds: 120,
  timerSound: true,
  timezone: 'America/Monterrey',
  seedVersion: 1,
};

const aSet = (over: Partial<LoggedSet>): LoggedSet => ({
  id: 'demo' as SetId,
  workoutExerciseId: 'we' as LoggedSet['workoutExerciseId'],
  exerciseId: 'ex' as LoggedSet['exerciseId'],
  performedAt: '2026-08-24T18:00:00.000Z',
  position: 1,
  setType: 'normal',
  weightKg: 42.5,
  reps: 8,
  rir: null,
  isCompleted: false,
  target: { repsMin: 6, repsMax: 8, weightKg: 42.5 },
  notes: null,
  ...over,
});

/** Catálogo visual de los componentes de sesión en todos sus estados. Es la pantalla
 * contra la que se revisa el documento 05 en un teléfono real. */
export const ComponentsPage = () => {
  const [weightKg, setWeightKg] = useState<number | null>(42.5);
  const [reps, setReps] = useState<number | null>(8);

  const rows: { title: string; props: Parameters<typeof SetRow>[0] }[] = [
    {
      title: 'pendiente',
      props: {
        set: aSet({ weightKg: 40, reps: 8 }),
        index: 1,
        settings: SETTINGS,
        reference: { weightKg: 40, reps: 8 },
        isActive: false,
        onActivate: () => {},
        onChange: () => {},
        onComplete: () => {},
      },
    },
    {
      title: 'activa',
      props: {
        set: aSet({ id: 'activa' as SetId, weightKg, reps }),
        index: 2,
        settings: SETTINGS,
        reference: { weightKg: 40, reps: 8 },
        isActive: true,
        onActivate: () => {},
        onChange: (patch) => {
          if ('weightKg' in patch) setWeightKg(patch.weightKg ?? null);
          if ('reps' in patch) setReps(patch.reps ?? null);
        },
        onComplete: () => {},
      },
    },
    {
      title: 'completada con récord',
      props: {
        set: aSet({ id: 'completada' as SetId, weightKg: 42.5, reps: 9, isCompleted: true }),
        index: 3,
        settings: SETTINGS,
        isActive: false,
        pr: 'e1rm',
        onActivate: () => {},
        onChange: () => {},
        onComplete: () => {},
      },
    },
    {
      title: 'calentamiento',
      props: {
        set: aSet({ id: 'calentamiento' as SetId, setType: 'warmup', weightKg: 20, reps: 10 }),
        index: 1,
        settings: SETTINGS,
        isActive: false,
        onActivate: () => {},
        onChange: () => {},
        onComplete: () => {},
      },
    },
  ];

  return (
    <main className="screen">
      <h1 className="screen__title num">Componentes</h1>

      <section>
        <h2 className="section-title unit">SetRow</h2>
        <ul className="row-list">
          {rows.map(({ title, props }) => (
            <div key={title}>
              <p className="unit">{title}</p>
              <SetRow {...props} />
            </div>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="section-title unit">NumberField</h2>
        <NumberField
          label="Peso"
          unit="kg"
          value={weightKg}
          step={SETTINGS.weightIncrementKg}
          onChange={setWeightKg}
        />
        <NumberField label="Repeticiones" value={reps} step={1} mode="numeric" onChange={setReps} />
      </section>

      <section>
        <h2 className="section-title unit">PlateBar</h2>
        {[102.5, 60, 101, 20].map((total) => (
          <div key={total}>
            <p className="unit">{total} kg</p>
            <PlateBar
              totalKg={total}
              barKg={SETTINGS.barWeightKg}
              availableKg={SETTINGS.availablePlatesKg}
            />
          </div>
        ))}
      </section>
    </main>
  );
};
