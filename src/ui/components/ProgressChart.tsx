import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { ProgressPoint } from '@/app/usecases/progress';
import type { ProgressMetric } from '@/domain/rules/progress';
import { roundE1rm } from '@/domain/rules/units';

const shortDate = (iso: string): string =>
  new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' }).format(new Date(iso));

/**
 * Una línea, sin cuadrícula, sin leyenda, relleno al 8%. Solo los extremos anotados: la
 * gráfica es para ver una tendencia, no para leer una tabla. Ver documento 05 §3.5.
 */
export const ProgressChart = ({
  points,
  metric,
}: {
  points: ProgressPoint[];
  metric: ProgressMetric;
}) => {
  if (points.length === 0) return null;

  // Una tendencia necesita dos puntos. Con uno, 180 px de gráfica vacía dicen menos que
  // el propio número: se muestra el dato y qué falta para ver la línea.
  if (points.length === 1) {
    const only = points[0]!;
    return (
      <div className="progress-chart progress-chart--single" data-points={1}>
        <p className="progress-chart__value num">
          {metric === 'e1rm' ? roundE1rm(only.value) : only.value}
          <span className="unit">{metric === 'e1rm' ? 'kg' : 'reps'}</span>
        </p>
        <p className="progress-chart__hint">
          {shortDate(only.performedAt)} · una sesión. La tendencia aparece con la segunda
        </p>
      </div>
    );
  }

  const data = points.map((point) => ({
    date: shortDate(point.performedAt),
    value: metric === 'e1rm' ? roundE1rm(point.value) : point.value,
  }));
  // Con una sola sesión —o dos el mismo día— los dos extremos son la misma etiqueta y
  // recharts recibiría dos ticks con la misma clave.
  const ticks = [...new Set([data[0]!.date, data.at(-1)!.date])];

  return (
    <div className="progress-chart" data-points={points.length}>
      <ResponsiveContainer width="100%" height={180}>
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="progress-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--chalk)" stopOpacity={0.08} />
              <stop offset="100%" stopColor="var(--chalk)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <XAxis
            dataKey="date"
            ticks={ticks}
            tick={{ fill: 'var(--iron-dim)', fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis hide domain={['dataMin - 5', 'dataMax + 5']} />
          <Tooltip
            contentStyle={{
              background: 'var(--surface-raised)',
              border: '1px solid var(--hairline-firm)',
              borderRadius: 8,
              color: 'var(--chalk)',
            }}
            formatter={(value) => [
              metric === 'e1rm' ? `${String(value)} kg` : `${String(value)} reps`,
              metric === 'e1rm' ? 'e1RM' : 'Repeticiones',
            ]}
          />
          <Area
            type="monotone"
            dataKey="value"
            stroke="var(--chalk)"
            strokeWidth={2}
            fill="url(#progress-fill)"
            dot={{ r: 3, fill: 'var(--chalk)' }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};
