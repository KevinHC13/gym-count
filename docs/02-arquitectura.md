# 02 — Arquitectura

## 1. La asimetría

El error a evitar es diseñar un `IRepository<T>` con una implementación Dexie y otra
Supabase, intercambiables. En una app local-first eso es falso: el almacén local es
inmediato, siempre disponible y no falla por red; el remoto es latente, autenticado y
puede rechazarte. No son sustituibles, así que **no comparten interfaz**.

Hay dos puertos distintos:

```
Interfaz (React)
      │
      ▼
Casos de uso ──────────────┐          Motor de sync
      │                    │                │
      ▼                    ▼                ▼
Puerto: almacén local  ◄───┴──────  Puerto: sync gateway
      │                                     │
      ▼                                     ▼
Adaptador Dexie                     Adaptador Supabase
```

La UI y los casos de uso **solo** conocen el almacén local. El motor de sync es el
único módulo que conoce ambos lados.

## 2. Estructura de carpetas

```
src/
  domain/
    models/           tipos puros, cero dependencias
    rules/            e1rm.ts, progression.ts, volume.ts, plates.ts, week.ts
    errors.ts
  ports/              interfaces, solo tipos
  app/
    usecases/         un archivo por caso de uso
    sync/             motor de sincronización
    container.ts      raíz de composición
  adapters/
    dexie/            db.ts, records.ts, mappers.ts, repos/, outbox.ts
    supabase/         client.ts, gateway.ts, auth.ts, upcasters.ts
    browser/          timer.ts, notifier.ts, network.ts, wakelock.ts
    memory/           store en memoria para tests
  ui/
    routes/
    components/
    hooks/
    theme/
  seed/
    catalog.v1.json
```

### 2.1 Reglas de dependencia

| Capa | Puede importar |
|---|---|
| `domain/` | nada |
| `ports/` | `domain/` |
| `app/` | `ports/`, `domain/` |
| `adapters/` | `ports/`, `domain/` |
| `ui/` | `app/`, `domain/` |
| `app/container.ts` | todo (es la única excepción) |

Se hacen cumplir con `eslint-plugin-boundaries`. La configuración está en el
documento 07. Estas reglas no son estéticas: son lo que permite testear los casos de
uso sin IndexedDB.

## 3. Modelos de dominio

Los modelos **no llevan metadatos de sincronización**. `updatedAt` y `deletedAt` son
detalle de persistencia y si entran al dominio terminan filtrándose a los
componentes.

```ts
// domain/models/ids.ts
export type ExerciseId        = string & { readonly __brand: 'ExerciseId' };
export type GroupId           = string & { readonly __brand: 'GroupId' };
export type RoutineId         = string & { readonly __brand: 'RoutineId' };
export type RoutineExerciseId = string & { readonly __brand: 'RoutineExerciseId' };
export type RoutineSetId      = string & { readonly __brand: 'RoutineSetId' };
export type WorkoutId         = string & { readonly __brand: 'WorkoutId' };
export type WorkoutExerciseId = string & { readonly __brand: 'WorkoutExerciseId' };
export type SetId             = string & { readonly __brand: 'SetId' };
```

Los branded types cuestan una línea y evitan pasar un `workoutId` donde iba un
`exerciseId`. Con UUIDs en todas partes, TypeScript no ayuda sin ellos.

```ts
// domain/models/exercise.ts
export type LoadType = 'external' | 'bodyweight';

export interface Exercise {
  id: ExerciseId;
  groupId: GroupId;
  name: string;
  loadType: LoadType;
  isUnilateral: boolean;
  defaultRestSeconds: number | null;
  notes: string | null;
  isArchived: boolean;
}

// domain/models/set.ts
export type SetType = 'warmup' | 'normal' | 'dropset' | 'failure' | 'backoff';

export interface SetTarget {
  repsMin: number | null;
  repsMax: number | null;
  weightKg: number | null;
}

export interface PlannedSet {
  id: RoutineSetId;
  routineExerciseId: RoutineExerciseId;
  position: number;
  setType: SetType;
  target: SetTarget;
  targetRir: number | null;
}

export interface LoggedSet {
  id: SetId;
  workoutExerciseId: WorkoutExerciseId;
  exerciseId: ExerciseId;
  performedAt: string;
  position: number;
  setType: SetType;
  weightKg: number | null;
  reps: number | null;
  rir: number | null;
  isCompleted: boolean;
  target: SetTarget;
  notes: string | null;
}

// domain/models/workout.ts
export type WorkoutStatus = 'in_progress' | 'completed' | 'abandoned';

export interface Workout {
  id: WorkoutId;
  routineId: RoutineId | null;
  routineName: string | null;
  status: WorkoutStatus;
  startedAt: string;
  endedAt: string | null;
  notes: string | null;
}

export interface WorkoutExercise {
  id: WorkoutExerciseId;
  workoutId: WorkoutId;
  exerciseId: ExerciseId;
  exerciseName: string;
  groupName: string;
  loadType: LoadType;
  isUnilateral: boolean;
  position: number;
  supersetGroup: number | null;
  restSeconds: number | null;
  notes: string | null;
}
```

`weightKg` y no `weight`: el nombre carga la unidad para que nadie dude en qué está
guardado.

## 4. Reglas de dominio

Funciones puras, sincrónicas, sin acceso a repos ni al reloj del sistema. Son las que
contienen la lógica que de verdad importa y las que se testean sin montar nada.

```ts
// domain/rules/e1rm.ts
export const e1rm = (weightKg: number, reps: number): number =>
  reps <= 1 ? weightKg : weightKg * (1 + reps / 30);

// domain/rules/volume.ts
export const tonnage = (set: LoggedSet, isUnilateral: boolean): number =>
  (set.weightKg ?? 0) * (set.reps ?? 0) * (isUnilateral ? 2 : 1);

export const isEffective = (set: LoggedSet): boolean =>
  set.isCompleted && set.setType !== 'warmup';

// domain/rules/progression.ts
export interface Suggestion {
  weightKg: number;
  reps: number;
  reason: 'subir' | 'mantener' | 'bajar';
}
export function suggestNext(
  previous: LoggedSet[],
  target: SetTarget,
  increment: number,
): Suggestion | null { /* ver documento 04 */ }

// domain/rules/plates.ts
export function plateBreakdown(
  totalKg: number, barKg: number, available: number[],
): { plates: number[]; remainderKg: number } { /* ver documento 04 */ }

// domain/rules/week.ts
export function weekKey(iso: string, timezone: string): string { /* lunes */ }
```

`buildWorkoutFromRoutine` también vive aquí. Es la función que hace el snapshot y por
eso es la regla más importante del sistema: se puede testear sin base de datos.

```ts
// domain/rules/buildWorkout.ts
export function buildWorkoutFromRoutine(input: {
  routine: RoutineWithChildren;
  exercises: Map<ExerciseId, Exercise>;
  groups: Map<GroupId, ExerciseGroup>;
  workoutId: WorkoutId;
  now: string;
  newId: <T extends string>() => T;
}): { header: Workout; exercises: WorkoutExercise[]; sets: LoggedSet[] };
```

## 5. Puertos

### 5.1 Observabilidad sin acoplar a Dexie

```ts
// ports/watchable.ts
export interface Watchable<T> {
  subscribe(next: (value: T) => void): () => void;
}
```

Este puerto es lo que evita que `liveQuery` de Dexie llegue a los componentes. El
adaptador Dexie lo implementa envolviendo `liveQuery`; el de memoria, con un emitter.

### 5.2 Almacén local

```ts
// ports/store.ts
export interface GroupRepo {
  list(opts?: { includeArchived?: boolean }): Promise<ExerciseGroup[]>;
  put(group: ExerciseGroup): Promise<void>;
  archive(id: GroupId): Promise<void>;
  remove(id: GroupId): Promise<void>;
  watchAll(): Watchable<ExerciseGroup[]>;
}

export interface ExerciseRepo {
  list(opts?: { includeArchived?: boolean }): Promise<Exercise[]>;
  get(id: ExerciseId): Promise<Exercise | null>;
  put(exercise: Exercise): Promise<void>;
  archive(id: ExerciseId): Promise<void>;
  remove(id: ExerciseId): Promise<void>;
  hasHistory(id: ExerciseId): Promise<boolean>;
  watchAll(): Watchable<Exercise[]>;
}

export interface RoutineRepo {
  list(): Promise<Routine[]>;
  getFull(id: RoutineId): Promise<RoutineWithChildren | null>;
  putFull(routine: RoutineWithChildren): Promise<void>;
  archive(id: RoutineId): Promise<void>;
  watchAll(): Watchable<Routine[]>;
}

export interface WorkoutRepo {
  getActive(): Promise<WorkoutWithChildren | null>;
  getFull(id: WorkoutId): Promise<WorkoutWithChildren | null>;
  listRecent(limit: number): Promise<WorkoutSummary[]>;
  putHeader(workout: Workout): Promise<void>;
  putExercises(items: WorkoutExercise[]): Promise<void>;
  putSets(sets: LoggedSet[]): Promise<void>;
  deleteSet(id: SetId): Promise<void>;
  watchActive(): Watchable<WorkoutWithChildren | null>;
  watchRecent(limit: number): Watchable<WorkoutSummary[]>;
}

export interface HistoryRepo {
  lastSessionOf(exerciseId: ExerciseId, excludeWorkoutId?: WorkoutId): Promise<LoggedSet[]>;
  bestSetOf(exerciseId: ExerciseId): Promise<LoggedSet | null>;
  setsSince(exerciseId: ExerciseId, fromIso: string): Promise<LoggedSet[]>;
  effectiveSetsBetween(fromIso: string, toIso: string): Promise<EffectiveSetRow[]>;
}

export interface SettingsRepo {
  get(): Promise<Settings>;
  put(settings: Settings): Promise<void>;
  watch(): Watchable<Settings>;
}

export interface BodyWeightRepo {
  nearest(dateIso: string): Promise<BodyWeight | null>;
  list(): Promise<BodyWeight[]>;
  put(entry: BodyWeight): Promise<void>;
}

export interface Repos {
  groups: GroupRepo;
  exercises: ExerciseRepo;
  routines: RoutineRepo;
  workouts: WorkoutRepo;
  history: HistoryRepo;
  settings: SettingsRepo;
  bodyWeights: BodyWeightRepo;
}

export interface LocalStore extends Repos {
  transact<T>(fn: (repos: Repos) => Promise<T>): Promise<T>;
  wipe(): Promise<void>;
}
```

**`transact` no es opcional.** Iniciar un entrenamiento escribe un `workout`, N
`workout_exercises`, M `workout_sets` y sus entradas de outbox. Si eso no es atómico,
cerrar la app a media escritura deja una sesión sin series, o series sin operaciones
pendientes que nunca se sincronizan.

### 5.3 Sync gateway

```ts
// ports/sync.ts
export type TableName =
  | 'exerciseGroups' | 'exercises' | 'routines' | 'routineExercises'
  | 'routineSets' | 'workouts' | 'workoutExercises' | 'workoutSets'
  | 'bodyWeights' | 'settings';

export interface OutboxOp {
  seq: number;
  entity: TableName;
  entityId: string;
  op: 'upsert' | 'delete';
  payload: Record<string, unknown>;
  payloadVersion: number;
  createdAt: string;
  attempts: number;
  status: 'pending' | 'inflight' | 'quarantined';
  lastError?: string;
}

export interface Cursor { updatedAt: string; id: string }
export type Cursors = Partial<Record<TableName, Cursor>>;

export type PushOutcome =
  | { kind: 'ok' }
  | { kind: 'retry'; afterMs: number }
  | { kind: 'reauth' }
  | { kind: 'permanent'; message: string };

export interface PullBatch {
  rows: Partial<Record<TableName, unknown[]>>;
  cursors: Cursors;
  hasMore: boolean;
}

export interface SyncGateway {
  push(ops: OutboxOp[]): Promise<PushOutcome>;
  pull(cursors: Cursors, limit: number): Promise<PullBatch>;
}
```

### 5.4 Autenticación

```ts
// ports/auth.ts
export interface Identity { userId: string; email: string }

export type AuthFailure =
  | { kind: 'network' }
  | { kind: 'invalid'; message: string };

export interface AuthPort {
  signIn(email: string, password: string): Promise<Result<Identity, AuthFailure>>;
  signUp(email: string, password: string): Promise<Result<Identity, AuthFailure>>;
  refresh(): Promise<Result<void, AuthFailure>>;
  requestPasswordReset(email: string): Promise<Result<void, AuthFailure>>;
  changePassword(next: string): Promise<Result<void, AuthFailure>>;
  deleteAccount(): Promise<Result<void, AuthFailure>>;
  signOut(): Promise<void>;
}
```

`AuthFailure` con dos variantes es lo que permite al motor decidir entre reintentar y
pedir contraseña. Si el puerto devolviera un `Error` genérico, habría que inspeccionar
strings de mensaje.

### 5.5 Sistema

```ts
// ports/system.ts
export interface Clock { now(): string }
export interface Ids { newId<T extends string>(): T }

export interface Timer {
  start(durationMs: number): void;
  add(deltaMs: number): void;
  pause(): void;
  resume(): void;
  cancel(): void;
  watch(): Watchable<TimerState>;
}
export interface TimerState {
  endsAt: number | null;
  remainingMs: number;
  running: boolean;
}

export interface Notifier {
  requestPermission(): Promise<boolean>;
  restFinished(): Promise<void>;
}

export interface NetworkPort { isOnline(): boolean; watch(): Watchable<boolean> }
export interface WakeLock { acquire(): Promise<void>; release(): void }
export interface IdentityStore {
  read(): Promise<Identity | null>;
  write(identity: Identity): Promise<void>;
  clear(): Promise<void>;
}
```

`Clock` e `Ids` inyectados no son ceremonia. Hacen deterministas los tests, y en este
esquema `updatedAt` decide el ganador en LWW, así que no puede generarse en un lugar
impredecible.

`Timer` como puerto permite testear "el descanso terminó" sin esperar dos minutos, y
encapsula que la fuente de verdad es un timestamp objetivo y no un `setInterval`.

## 6. Casos de uso

Fábricas que reciben puertos y devuelven funciones. Sin clases, sin decoradores, sin
contenedor de inyección: para el tamaño de esta app, un objeto literal alcanza.

```ts
// app/usecases/startWorkout.ts
export function makeStartWorkout(store: LocalStore, ids: Ids, clock: Clock) {
  return async function startWorkout(routineId: RoutineId | null): Promise<WorkoutId> {
    return store.transact(async (r) => {
      const active = await r.workouts.getActive();
      if (active) throw new DomainError('SESION_ACTIVA_EXISTENTE', { id: active.header.id });

      const workoutId = ids.newId<WorkoutId>();
      const now = clock.now();

      if (!routineId) {
        await r.workouts.putHeader({
          id: workoutId, routineId: null, routineName: null,
          status: 'in_progress', startedAt: now, endedAt: null, notes: null,
        });
        return workoutId;
      }

      const routine = await r.routines.getFull(routineId);
      if (!routine) throw new DomainError('RUTINA_NO_ENCONTRADA');

      const exercises = await indexById(r.exercises.list({ includeArchived: true }));
      const groups = await indexById(r.groups.list({ includeArchived: true }));

      const built = buildWorkoutFromRoutine({
        routine, exercises, groups, workoutId, now, newId: ids.newId,
      });

      await r.workouts.putHeader(built.header);
      await r.workouts.putExercises(built.exercises);
      await r.workouts.putSets(built.sets);
      return workoutId;
    });
  };
}
```

Lista completa de casos de uso del v1:

**Autenticación e identidad**
`signIn`, `signUp`, `signOutKeepData`, `signOutAndWipe`, `changePassword`,
`requestPasswordReset`, `deleteAccount`, `bootstrapIdentity`, `applySeed`.

**Catálogo**
`createGroup`, `renameGroup`, `reorderGroups`, `archiveGroup`, `deleteGroup`,
`createExercise`, `updateExercise`, `archiveExercise`, `deleteExercise`.

**Rutinas**
`createRoutine`, `updateRoutine`, `duplicateRoutine`, `archiveRoutine`,
`reorderRoutines`.

**Sesión**
`startWorkout`, `resumeWorkout`, `logSet`, `uncompleteSet`, `addExtraSet`,
`removeSet`, `addExerciseToWorkout`, `replaceExerciseInWorkout`,
`skipExerciseInWorkout`, `reorderWorkoutExercises`, `finishWorkout`,
`abandonWorkout`, `editPastWorkout`, `editWorkoutDate`, `deleteWorkout`.

**Descanso**
`startRest`, `adjustRest`, `skipRest`.

**Consulta**
`getPreviousReference`, `getExerciseProgress`, `getWeeklyVolume`,
`getPersonalRecords`, `getWorkoutHistory`.

**Sistema**
`syncNow`, `retryQuarantined`, `discardQuarantined`, `exportJson`, `exportCsv`,
`importJson`, `updateSettings`, `logBodyWeight`.

### 6.1 Errores de dominio

```ts
// domain/errors.ts
export type DomainErrorCode =
  | 'SESION_ACTIVA_EXISTENTE'
  | 'RUTINA_NO_ENCONTRADA'
  | 'EJERCICIO_CON_HISTORIAL'
  | 'GRUPO_CON_EJERCICIOS'
  | 'NOMBRE_DUPLICADO'
  | 'OUTBOX_PENDIENTE';

export class DomainError extends Error {
  constructor(public code: DomainErrorCode, public meta?: unknown) {
    super(code);
  }
}
```

La UI mapea `code` a un mensaje en español. Nunca se muestra el `message` crudo.

## 7. Motor de sync

```ts
// app/sync/engine.ts
export type SyncState =
  | { status: 'idle' }
  | { status: 'sincronizando'; pending: number }
  | { status: 'sincronizado'; at: string }
  | { status: 'pendiente'; pending: number }
  | { status: 'sin-red'; pending: number }
  | { status: 'requiere-reautenticacion' }
  | { status: 'cuarentena'; count: number };

export function makeSyncEngine(deps: {
  store: LocalStore;
  outbox: OutboxPort;
  gateway: SyncGateway;
  auth: AuthPort;
  net: NetworkPort;
  clock: Clock;
}) {
  return {
    runOnce(): Promise<SyncState>,
    watchState(): Watchable<SyncState>,
    start(): void,   // suscribe a online/offline y a cambios del outbox
    stop(): void,
  };
}
```

Único módulo que conoce ambos puertos. Los casos de uso de entrenamiento no saben que
existe. La UI lo alcanza solo a través de `syncNow` y `watchState`.

Detalle completo del algoritmo en el documento 03.

## 8. Adaptador Dexie

### 8.1 El outbox lo escribe el adaptador

El caso de uso dice "guarda esta serie". Que eso genere una operación pendiente es
detalle de que el almacén es sincronizable.

```ts
// adapters/dexie/repos/workouts.ts
async putSets(sets: LoggedSet[]): Promise<void> {
  const records = sets.map(toRecord);
  await this.db.transaction('rw', this.db.workoutSets, this.db.outbox, async () => {
    await this.db.workoutSets.bulkPut(records);
    await enqueueAll(this.db, 'workoutSets', records, 'upsert');
  });
}
```

`enqueueAll` coalesce por `[entity+entityId]` antes de insertar. Ver documento 03.

### 8.2 Transacciones anidadas

`LocalStore.transact` abre una transacción Dexie sobre todas las tablas. Los repos
detectan si ya están dentro de una y no abren otra:

```ts
// adapters/dexie/tx.ts
export const inTx = (db: GymDb) => Dexie.currentTransaction !== null;
```

Los métodos de repo usan un helper `write(tables, fn)` que abre transacción solo si
no hay una activa.

### 8.3 Mappers

```ts
// adapters/dexie/mappers.ts
export interface ExerciseRecord {
  id: string; userId: string; groupId: string; name: string;
  loadType: LoadType; isUnilateral: boolean;
  defaultRestSeconds: number | null; notes: string | null;
  seedKey: string | null; archivedAt: string | null;
  createdAt: string; updatedAt: string; deletedAt: string | null;
}

export const exerciseToDomain = (r: ExerciseRecord): Exercise => ({
  id: r.id as ExerciseId,
  groupId: r.groupId as GroupId,
  name: r.name,
  loadType: r.loadType,
  isUnilateral: r.isUnilateral,
  defaultRestSeconds: r.defaultRestSeconds,
  notes: r.notes,
  isArchived: r.archivedAt !== null,
});
```

Sí, es repetitivo. Es lo que evita que renombrar una columna obligue a tocar veinte
componentes, y es donde queda encapsulado que `archivedAt: string | null` se presenta
al dominio como un booleano.

### 8.4 Watchables

```ts
// adapters/dexie/watch.ts
import { liveQuery } from 'dexie';

export function fromLiveQuery<T>(query: () => Promise<T>): Watchable<T> {
  return {
    subscribe(next) {
      const sub = liveQuery(query).subscribe({ next });
      return () => sub.unsubscribe();
    },
  };
}
```

## 9. Adaptador en memoria

No es opcional. Es lo que hace que la arquitectura pague: pruebas de casos de uso sin
IndexedDB, sin `fake-indexeddb`, corriendo en milisegundos.

```ts
// adapters/memory/store.ts
export function makeMemoryStore(seed?: Partial<Snapshot>): LocalStore;
export function makeFixedClock(iso: string): Clock;
export function makeSeqIds(prefix = 'id'): Ids;
```

**Criterio de validación de la arquitectura:** si no se puede escribir un test de
`startWorkout` con `makeMemoryStore`, `makeFixedClock` y `makeSeqIds`, la abstracción
quedó mal y hay que corregirla antes de seguir.

## 10. Raíz de composición

```ts
// app/container.ts
export async function createContainer(identity: Identity): Promise<Container> {
  const db = await openGymDb(identity.userId);
  const store = makeDexieStore(db, identity.userId, clock, ids);
  const outbox = makeDexieOutbox(db);
  const gateway = makeSupabaseGateway(supabase, identity.userId);
  const auth = makeSupabaseAuth(supabase);
  const sync = makeSyncEngine({ store, outbox, gateway, auth, net, clock });

  return {
    store, sync, auth,
    timer: makeBrowserTimer(),
    notifier: makeBrowserNotifier(),
    usecases: {
      startWorkout: makeStartWorkout(store, ids, clock),
      logSet: makeLogSet(store, ids, clock),
      // ...
    },
  };
}
```

Es el único archivo que importa de `adapters/`. La UI recibe el `Container` por
contexto de React.

## 11. Capa de UI

```ts
// ui/hooks/useWatch.ts
export function useWatch<T>(make: () => Watchable<T>, initial: T, deps: unknown[]): T {
  const [value, setValue] = useState(initial);
  useEffect(() => make().subscribe(setValue), deps);
  return value;
}
```

Reglas:

- Los componentes reciben casos de uso por contexto. **Nunca** importan Dexie ni el
  cliente de Supabase.
- Zustand solo para estado de interfaz: qué acordeón está abierto, qué hoja modal
  está visible, qué campo tiene foco.
- **El estado de la sesión de entrenamiento no va en Zustand.** Vive en Dexie y llega
  por `watchActive()`, porque tiene que sobrevivir al cierre de la app.
- Sin librerías de fetching (React Query, SWR). No hay red que cachear: los datos son
  locales y `Watchable` ya da reactividad.

## 12. Antipatrones a bloquear

| Antipatrón | Por qué falla |
|---|---|
| `IRepository<T>` con implementación Dexie y Supabase | Los dos lados tienen semánticas distintas. Ver sección 1. |
| `import { db } from '@/adapters/dexie/db'` en un componente | Rompe todas las reglas de capa. Lo bloquea el linter. |
| Pasar `*Record` de Dexie a la UI | Filtra metadatos de sync y ata los componentes al esquema. |
| `updatedAt` o `deletedAt` en un modelo de dominio | Mismo problema, desde el otro lado. |
| `new Date()` o `crypto.randomUUID()` dentro de un caso de uso | Test no determinista y `updatedAt` impredecible. |
| El caso de uso escribiendo el outbox | Duplica la lógica en cada caso de uso y se olvida en uno. |
| `async` en una regla de dominio | Señal de que se metió I/O donde no va. |
| Importar el motor de sync desde la UI | Se expone como caso de uso `syncNow`. |
| `setInterval` como fuente de verdad del temporizador | Los timers se estrangulan en segundo plano. |
