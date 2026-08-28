# 04 — Métricas y reportes

Este documento es la fuente única de verdad de todo número que aparece en pantalla.
Si un valor se muestra en dos lugares, sale de la misma función de `domain/rules/`.

## 1. Reglas transversales

### 1.1 Qué series cuentan

```ts
export const isEffective = (s: LoggedSet): boolean =>
  s.isCompleted && s.setType !== 'warmup' && s.reps !== null && s.reps > 0;
```

| `set_type` | Cuenta en tonelaje | Cuenta como serie efectiva | Cuenta para PR |
|---|---|---|---|
| `warmup` | No | No | No |
| `normal` | Sí | Sí | Sí |
| `dropset` | Sí | Sí | No |
| `failure` | Sí | Sí | Sí |
| `backoff` | Sí | Sí | Sí |

Las series no completadas (`isCompleted = false`) no cuentan en nada. Una serie
planeada que el usuario no ejecutó no es un dato, es un hueco.

Los dropsets no cuentan para PR porque su peso reducido tras el fallo no es
comparable con una serie fresca.

### 1.2 Unilaterales

Una serie unilateral es **una fila**, con peso y repeticiones por lado.

| Métrica | Trato |
|---|---|
| Tonelaje | `× 2` |
| Series efectivas | `× 1` |
| Gráfica de peso | sin multiplicar, es la carga real de la mancuerna |
| e1RM y PR | sin multiplicar, por lado |

Series efectivas cuenta 1 porque son dos ejecuciones del mismo estímulo por lado, no
dos series de estímulo.

### 1.3 Unidades

Todo se guarda y se calcula en kilogramos. La conversión ocurre solo en presentación:

```ts
// domain/rules/units.ts
export const KG_PER_LB = 0.45359237;
export const toDisplay = (kg: number, unit: Unit): number =>
  unit === 'kg' ? kg : kg / KG_PER_LB;
export const fromInput = (value: number, unit: Unit): number =>
  unit === 'kg' ? value : value * KG_PER_LB;
```

Redondeo de presentación: peso a 1 decimal, tonelaje a entero, e1RM a 1 decimal,
porcentajes a entero.

### 1.4 Semanas

Lunes a domingo, en `settings.timezone` (no la del dispositivo).

```ts
// domain/rules/week.ts
export function weekKey(iso: string, timezone: string): string {
  const local = toZoned(iso, timezone);
  const dow = (local.getDay() + 6) % 7;          // lunes = 0
  const monday = addDays(local, -dow);
  return formatISODate(monday);                   // '2026-08-24'
}
```

`weekKey` es la clave de agrupación de todo reporte semanal. No se calculan semanas
en ningún otro lugar.

## 2. Tonelaje

```ts
// domain/rules/volume.ts
export const setTonnage = (s: LoggedSet, isUnilateral: boolean): number =>
  isEffective(s) ? (s.weightKg ?? 0) * (s.reps ?? 0) * (isUnilateral ? 2 : 1) : 0;

export const sessionTonnage = (sets: LoggedSet[], unilateralBy: Map<ExerciseId, boolean>) =>
  sets.reduce((sum, s) => sum + setTonnage(s, unilateralBy.get(s.exerciseId) ?? false), 0);
```

**Solo se compara tonelaje del mismo ejercicio a lo largo del tiempo.** Nunca se suma
entre ejercicios distintos ni se muestra un total de sesión como métrica de progreso:
3000 kg de prensa y 3000 kg de curl no son cosas comparables, y un total mezclado sube
o baja según qué ejercicios tocaron ese día.

El tonelaje total de sesión sí se muestra en el detalle del historial, como dato
descriptivo de esa sesión, nunca como serie de una gráfica de progreso.

Para `loadType = 'bodyweight'` sin carga adicional, el tonelaje es 0 y no se muestra.
La métrica de esos ejercicios son las repeticiones (sección 5).

## 3. Series efectivas

```ts
export interface EffectiveSetRow {
  exerciseId: ExerciseId;
  groupName: string;
  performedAt: string;
}

export function weeklyEffectiveSets(
  rows: EffectiveSetRow[], timezone: string,
): Map<string, Map<string, number>> {
  // weekKey -> groupName -> conteo
}
```

Es la métrica para carga por grupo muscular. Un conteo de series es comparable entre
ejercicios; un tonelaje no.

Referencias de lectura que la app muestra como contexto (no como juicio):

| Series efectivas por grupo por semana | Etiqueta |
|---|---|
| 0 | sin trabajo |
| 1 a 3 | mínimo |
| 4 a 9 | moderado |
| 10 a 20 | alto |
| más de 20 | muy alto |

Estas etiquetas son descriptivas. La app no recomienda un número: muestra el dato y
la comparación con las semanas previas del propio usuario.

`groupName` sale del snapshot en `workout_exercises`, no del catálogo actual. Si el
usuario mueve un ejercicio de grupo hoy, las semanas pasadas conservan su
clasificación original.

## 4. e1RM

Fórmula de Epley:

```ts
export const e1rm = (weightKg: number, reps: number): number =>
  reps <= 1 ? weightKg : weightKg * (1 + reps / 30);
```

Se elige Epley por ser la más usada y la más simple de explicar. Es razonablemente
precisa hasta 12 repeticiones y **no se muestra por encima de 15**: arriba de eso, la
estimación deja de ser informativa.

```ts
export const e1rmIsMeaningful = (reps: number): boolean => reps >= 1 && reps <= 15;
```

Para ejercicios `bodyweight` con carga adicional:

```ts
export const e1rmBodyweight = (
  addedKg: number, reps: number, bodyWeightKg: number,
): number => e1rm(bodyWeightKg + addedKg, reps);
```

El `bodyWeightKg` se toma de `body_weights` por proximidad a `performed_at`. Si no hay
ninguna medición, la app pide capturar el peso una vez y no grafica e1RM hasta
entonces.

## 5. Métrica principal por tipo de ejercicio

```ts
export type ProgressMetric = 'e1rm' | 'reps';

export function progressMetricFor(
  exercise: Exercise, history: LoggedSet[],
): ProgressMetric {
  if (exercise.loadType === 'external') return 'e1rm';
  const hasLoad = history.some(s => (s.weightKg ?? 0) !== 0);
  return hasLoad ? 'e1rm' : 'reps';
}
```

| Caso | Métrica principal | Métrica secundaria |
|---|---|---|
| Carga externa | e1RM | tonelaje de la sesión |
| Peso corporal sin carga | repeticiones de la mejor serie | repeticiones totales de la sesión |
| Peso corporal con lastre o asistencia | e1RM sobre `peso corporal + carga` | tonelaje |

Un ejercicio puede cambiar de métrica cuando el usuario empieza a usar lastre. La
gráfica lo indica con una marca en el eje temporal en lugar de mezclar dos escalas.

## 6. Serie representante del día

Cuando un ejercicio se hizo varias veces en una sesión, la gráfica necesita un punto
por sesión:

```ts
export function representativeSet(
  sets: LoggedSet[], metric: ProgressMetric,
): LoggedSet | null {
  const eff = sets.filter(isEffective).filter(s => s.setType !== 'dropset');
  if (eff.length === 0) return null;
  return metric === 'e1rm'
    ? maxBy(eff, s => e1rm(s.weightKg ?? 0, s.reps ?? 0))
    : maxBy(eff, s => s.reps ?? 0);
}
```

Se elige la mejor del día y no "la serie tope" (la última) porque la serie tope se
rompe en cuanto el usuario cambia el orden de sus series.

## 7. Récords personales

```ts
export interface PersonalRecords {
  bestE1rm:   { value: number; set: LoggedSet } | null;
  maxWeight:  { value: number; set: LoggedSet } | null;
  maxReps:    { value: number; set: LoggedSet } | null;
  byRepRange: Map<number, { weightKg: number; set: LoggedSet }>;  // reps -> mejor peso
}
```

**Solo el e1RM dispara aviso** al completar una serie. Es la única métrica comparable
entre 5 y 12 repeticiones, y si se avisara por todo, el aviso dejaría de significar
algo.

Los demás récords se ven en el detalle del ejercicio, sin notificación.

```ts
export function detectPr(
  justLogged: LoggedSet, previous: PersonalRecords, metric: ProgressMetric,
): 'e1rm' | 'reps' | null {
  if (metric === 'reps') {
    return (justLogged.reps ?? 0) > (previous.maxReps?.value ?? 0) ? 'reps' : null;
  }
  const value = e1rm(justLogged.weightKg ?? 0, justLogged.reps ?? 0);
  return value > (previous.bestE1rm?.value ?? 0) ? 'e1rm' : null;
}
```

Condiciones para que un PR sea válido: `isEffective`, `setType !== 'dropset'`, y
`e1rmIsMeaningful(reps)`. Un PR con 25 repeticiones no es un PR de fuerza.

**Los PR no se guardan en una tabla.** Se derivan del índice
`[exerciseId+performedAt]` y se memoizan en memoria durante la sesión. Una tabla de
récords es caché, y en un sistema offline con LWW el caché se desincroniza: si una
serie llega tarde de otro dispositivo, el récord queda mal y no hay nada que lo
recalcule.

## 8. Referencia del entrenamiento anterior

Es la consulta más importante de la app.

```ts
export interface PreviousReference {
  performedAt: string;
  sets: LoggedSet[];                 // la sesión anterior completa, en orden
  best: { weightKg: number; reps: number; e1rm: number } | null;
}

export async function getPreviousReference(
  history: HistoryRepo, exerciseId: ExerciseId, currentWorkoutId: WorkoutId,
): Promise<PreviousReference | null>;
```

Reglas:

1. Se busca la **última sesión completa** de ese ejercicio, no la última serie suelta.
   Un usuario necesita ver sus tres series, no un número.
2. Se excluye la sesión en curso.
3. Se excluyen series de calentamiento y no completadas.
4. Es indiferente de qué rutina vino la sesión anterior. La identidad es el
   `exerciseId`.
5. El emparejamiento en la UI es **por posición**: la serie 1 de hoy se compara con
   la serie 1 de la vez pasada. Si hoy hay más series que entonces, las extras se
   muestran sin referencia.
6. Se muestra también el mejor registro histórico, aparte de la referencia de la
   última sesión.

## 9. Sugerencia de progresión

Se muestra como texto discreto junto a la referencia, nunca como valor precargado en
el campo: la app sugiere, el usuario decide.

```ts
export function suggestNext(
  previous: LoggedSet[], target: SetTarget, increment: number,
): Suggestion | null {
  const ref = previous.filter(isEffective);
  if (ref.length === 0 || target.repsMax === null) return null;

  const allHitTop = ref.every(s => (s.reps ?? 0) >= target.repsMax!);
  const anyBelowMin =
    target.repsMin !== null && ref.some(s => (s.reps ?? 0) < target.repsMin!);
  const weight = ref[0].weightKg ?? 0;

  if (allHitTop)   return { weightKg: weight + increment, reps: target.repsMin ?? 0, reason: 'subir' };
  if (anyBelowMin) return { weightKg: weight, reps: target.repsMin ?? 0, reason: 'mantener' };
  return { weightKg: weight, reps: (ref[0].reps ?? 0) + 1, reason: 'mantener' };
}
```

Copy en la interfaz:

| `reason` | Texto |
|---|---|
| `subir` | "Completaste el rango. Prueba 42.5 kg" |
| `mantener` | "Busca una repetición más a 40 kg" |

Sin sugerencia si no hay rango objetivo definido o si no hay historial. La app no
inventa recomendaciones sobre datos que no tiene.

## 10. Calculadora de discos

```ts
export interface PlateResult {
  perSide: number[];        // discos de un lado, de mayor a menor
  achievedKg: number;
  remainderKg: number;      // lo que no se pudo armar
}

export function plateBreakdown(
  totalKg: number, barKg: number, available: number[],
): PlateResult {
  const perSideTarget = (totalKg - barKg) / 2;
  if (perSideTarget < 0) return { perSide: [], achievedKg: barKg, remainderKg: totalKg - barKg };

  const plates = [...available].sort((a, b) => b - a);
  const out: number[] = [];
  let left = perSideTarget;

  for (const p of plates) {
    while (left >= p - 1e-9) { out.push(p); left -= p; }
  }
  return {
    perSide: out,
    achievedKg: barKg + (perSideTarget - left) * 2,
    remainderKg: left * 2,
  };
}
```

Es codicioso, que es correcto con juegos de discos estándar. Si `remainderKg > 0` la
UI lo indica ("no se puede armar exactamente con tus discos") en lugar de mentir.

La descomposición alimenta el elemento firma de la interfaz, la barra de discos
descrita en el documento 05.

## 11. Resumen de sesión

Lo que se muestra al terminar y en el detalle del historial:

| Dato | Cálculo |
|---|---|
| Duración | `endedAt - startedAt` |
| Series completadas | conteo de `isEffective` |
| Tonelaje total | suma de `setTonnage`, marcado como descriptivo |
| Récords | lista de PR detectados en la sesión |
| Ejercicios | conteo de `workout_exercises` con al menos una serie efectiva |
| Comparación | tonelaje y series contra la última sesión de la misma rutina |

## 12. Qué no se calcula

| Métrica | Por qué no |
|---|---|
| Calorías quemadas | No hay forma honesta de estimarlo con estos datos |
| "Puntuación" de entrenamiento | Métrica inventada que no ayuda a decidir nada |
| Porcentaje de 1RM real | Requiere un test de 1RM que la app no pide |
| Índices de fatiga o recuperación | Necesitan datos que la app no recoge |
| Comparación con otros usuarios | Fuera del alcance y de la privacidad del producto |
