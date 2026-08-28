import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { LoggedSet, Settings } from '@/domain/models';
import { aLoggedSet } from '@/testing/factories';
import { NumberField } from './NumberField';
import { PlateBar } from './PlateBar';
import { SetRow } from './SetRow';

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

const renderRow = (over: Partial<Parameters<typeof SetRow>[0]> = {}, set?: Partial<LoggedSet>) => {
  const handlers = {
    onActivate: vi.fn(),
    onChange: vi.fn(),
    onComplete: vi.fn(),
  };
  render(
    <ul>
      <SetRow
        set={aLoggedSet({ isCompleted: false, weightKg: 42.5, reps: null, ...set })}
        index={2}
        settings={SETTINGS}
        isActive={false}
        {...handlers}
        {...over}
      />
    </ul>,
  );
  return handlers;
};

describe('SetRow', () => {
  it('pendiente: muestra el resumen y la referencia anterior', () => {
    renderRow({ reference: { weightKg: 40, reps: 8 } });

    const row = screen.getByRole('listitem');
    expect(row).toHaveAttribute('data-state', 'pendiente');
    expect(row).toHaveTextContent('42.5');
    expect(row).toHaveTextContent('← 40 × 8');
  });

  it('activa: muestra los steppers de peso y repeticiones', () => {
    renderRow({ isActive: true });

    expect(screen.getByRole('listitem')).toHaveAttribute('data-state', 'activa');
    expect(screen.getByLabelText('Peso')).toHaveValue('42.5');
    expect(screen.getByLabelText('Repeticiones')).toHaveValue('');
  });

  it('completada: no ofrece el botón de completar', () => {
    renderRow({}, { isCompleted: true, reps: 9 });

    expect(screen.getByRole('listitem')).toHaveAttribute('data-state', 'completada');
    expect(screen.queryByRole('button', { name: /Completar/ })).not.toBeInTheDocument();
  });

  it('marca el récord en lugar de la referencia', () => {
    renderRow({ pr: 'e1rm', reference: { weightKg: 40, reps: 8 } }, { isCompleted: true, reps: 9 });

    expect(screen.getByText('↑ récord')).toBeInTheDocument();
    expect(screen.queryByText(/←/)).not.toBeInTheDocument();
  });

  it('el calentamiento lleva C en lugar de número', () => {
    renderRow({}, { setType: 'warmup' });

    expect(screen.getByText('C')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Completar serie C' })).toBeInTheDocument();
  });

  it('convierte a la unidad activa sin tocar lo guardado', () => {
    renderRow({ settings: { ...SETTINGS, unit: 'lb' } }, { weightKg: 100 });

    expect(screen.getByRole('listitem')).toHaveTextContent('220.5');
  });

  it('avisa al activar y al completar', async () => {
    const user = userEvent.setup();
    const handlers = renderRow({}, { reps: 8 });

    await user.click(screen.getByRole('button', { name: /42.5/ }));
    expect(handlers.onActivate).toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Completar serie 2' }));
    expect(handlers.onComplete).toHaveBeenCalled();
  });

  it('sin repeticiones no deja completar: una serie vacía no es una serie', () => {
    renderRow({}, { reps: null });
    expect(screen.getByRole('button', { name: 'Completar serie 2' })).toBeDisabled();
  });
});

describe('NumberField', () => {
  const renderField = (value: number | null, step = 2.5) => {
    const onChange = vi.fn();
    render(<NumberField label="Peso" unit="kg" value={value} step={step} onChange={onChange} />);
    return onChange;
  };

  it('sube y baja con el paso configurado', async () => {
    const user = userEvent.setup();
    const onChange = renderField(42.5);

    await user.click(screen.getByRole('button', { name: 'Subir Peso' }));
    expect(onChange).toHaveBeenLastCalledWith(45);

    await user.click(screen.getByRole('button', { name: 'Bajar Peso' }));
    expect(onChange).toHaveBeenLastCalledWith(40);
  });

  it('alinea al múltiplo del paso', async () => {
    const user = userEvent.setup();
    const onChange = renderField(41.3);

    await user.click(screen.getByRole('button', { name: 'Subir Peso' }));
    expect(onChange).toHaveBeenLastCalledWith(42.5);
  });

  it('no baja de cero', async () => {
    const user = userEvent.setup();
    const onChange = renderField(1);

    await user.click(screen.getByRole('button', { name: 'Bajar Peso' }));
    expect(onChange).toHaveBeenLastCalledWith(0);
  });

  it('acepta escritura directa y vaciarlo', async () => {
    const user = userEvent.setup();
    const onChange = renderField(null);

    await user.type(screen.getByLabelText('Peso'), '37.5');
    expect(onChange).toHaveBeenLastCalledWith(37.5);

    await user.clear(screen.getByLabelText('Peso'));
    expect(onChange).toHaveBeenLastCalledWith(null);
  });
});

describe('PlateBar', () => {
  const bar = (totalKg: number | null) => {
    const { container } = render(
      <PlateBar totalKg={totalKg} barKg={20} availableKg={SETTINGS.availablePlatesKg} />,
    );
    return container.querySelectorAll('.plate-bar__segment');
  };

  it('dibuja un segmento por disco de un lado', () => {
    // 102.5 kg con barra de 20: 41.25 por lado = 25 + 15 + 1.25.
    expect(bar(102.5)).toHaveLength(3);
  });

  it('no dibuja nada con la barra sola o sin peso', () => {
    expect(bar(20)).toHaveLength(0);
    expect(bar(null)).toHaveLength(0);
  });

  it('marca el residuo con su propio segmento', () => {
    const segments = bar(101);
    expect(segments).toHaveLength(3);
    expect(segments[2]).toHaveClass('plate-bar__segment--remainder');
  });

  it('es decorativa: no la ven los lectores de pantalla', () => {
    const { container } = render(
      <PlateBar totalKg={102.5} barKg={20} availableKg={SETTINGS.availablePlatesKg} />,
    );
    expect(container.querySelector('.plate-bar')).toHaveAttribute('aria-hidden', 'true');
  });
});
