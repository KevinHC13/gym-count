# 03 — Sincronización y autenticación

## 1. Autenticación

### 1.1 El principio

**La identidad local y la credencial remota son dos cosas distintas, con ciclos de
vida distintos.**

| | Identidad local | Credencial remota |
|---|---|---|
| Dónde vive | Dexie, tabla `identity` | localStorage, la maneja supabase-js |
| Qué decide | Si el usuario entra a la app | Si el motor de sync puede hablar con el servidor |
| Expira | Nunca | Access token en 1 hora, refresh según configuración |
| Necesita red | Solo al crearse | Siempre para renovarse |

Si el guard de rutas depende de un token válido, la app queda inservible offline al
cabo de una hora. Ese es el bug que se evita por diseño.

### 1.2 Arranque

```ts
// app/bootstrap.ts
export async function bootstrap(): Promise<BootResult> {
  const identity = await identityStore.read();
  if (!identity) return { kind: 'necesita-login' };

  const container = await createContainer(identity);
  await container.usecases.applySeed();
  container.sync.start();               // best effort, no bloquea
  return { kind: 'listo', container };
}
```

**Nunca usar `supabase.auth.getUser()` en el arranque.** Hace una petición HTTP a
`/auth/v1/user` y offline cuelga o falla el boot. `getSession()` lee de storage;
`getUser()` va a la red. Esa confusión rompe más apps offline que cualquier otra cosa.

### 1.3 Configuración del cliente

```ts
// adapters/supabase/client.ts
export const supabase = createClient(url, anonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});

window.addEventListener('online',  () => supabase.auth.startAutoRefresh());
window.addEventListener('offline', () => supabase.auth.stopAutoRefresh());
```

`detectSessionInUrl: false` porque no hay OAuth ni magic links. Atar el ticker de
refresh a la conectividad evita acumular errores de red inútiles.

### 1.4 Primer login

```ts
export function makeSignIn(auth: AuthPort, identityStore: IdentityStore) {
  return async (email: string, password: string) => {
    const res = await auth.signIn(email, password);
    if (!res.ok) return res;
    await identityStore.write(res.value);   // a partir de aquí, ya no hace falta red
    return res;
  };
}
```

### 1.5 Fallo de refresh: dos mundos distintos

```ts
const res = await auth.refresh();
if (!res.ok) {
  if (res.error.kind === 'network') {
    // offline o servidor caído: conserva sesión y datos, reintenta con backoff
    return { status: 'sin-red', pending };
  }
  // invalid_grant, usuario borrado, contraseña cambiada, sesión revocada
  return { status: 'requiere-reautenticacion' };
}
```

Detección de fallo de red en el adaptador:

```ts
// adapters/supabase/auth.ts
const isNetwork = (e: unknown): boolean =>
  e instanceof TypeError ||
  (e as { message?: string })?.message?.includes('Failed to fetch') === true ||
  (e as { status?: number })?.status === 0 ||
  ((e as { status?: number })?.status ?? 0) >= 500;
```

**En ninguno de los dos casos se borran datos locales.** Igual en
`onAuthStateChange`: recibir `SIGNED_OUT` o `TOKEN_REFRESH_FAILED` nunca dispara un
wipe. El wipe solo ocurre si el usuario lo pide explícitamente.

### 1.6 Vencimiento del refresh token

Por defecto en Supabase el refresh token no caduca por inactividad, así que un
dispositivo puede pasar semanas offline y al volver renovar sin problema. Eso cambia
si se activan *inactivity timeout* o *time-boxed sessions* en el dashboard.

**Configuración requerida del proyecto:**

| Ajuste | Valor | Motivo |
|---|---|---|
| Confirm email | desactivado | Decisión D-08 |
| Inactivity timeout | desactivado | Un dispositivo offline largo no debe perder acceso remoto |
| Time-boxed sessions | desactivado | Igual |
| Refresh token rotation | activada | Seguridad, sin costo para el caso offline |
| Reuse interval | 10 s | Tolera dos pestañas renovando a la vez |
| JWT expiry | 3600 s | Default |

### 1.7 Aislamiento multiusuario

**Una base Dexie por usuario:** `gym_<userId>`.

Ventajas: es imposible que una consulta filtre filas de otro usuario por olvidar un
`where('userId')`, y borrar la cuenta del dispositivo es eliminar la base completa.
Costo: abrir la base dinámicamente al arrancar y correr migraciones por base.

Las filas igual llevan `userId` porque lo necesita RLS al hacer push. Se asigna en el
mapper del adaptador, desde la identidad local, para que los registros creados offline
ya vengan con dueño.

### 1.8 Cerrar sesión: dos acciones distintas

| Acción | Qué hace | Cuándo se ofrece |
|---|---|---|
| Cambiar de usuario | `identityStore.clear()`, cierra la base, mantiene los datos | Siempre |
| Cerrar sesión y borrar del dispositivo | Lo anterior más `store.wipe()` y `deleteDatabase` | Con confirmación |

Si el outbox tiene operaciones pendientes, la acción destructiva se bloquea con
`DomainError('OUTBOX_PENDIENTE')` y la UI muestra cuántos registros se perderían, con
opción de sincronizar primero. Es la diferencia entre cerrar sesión y perder los
entrenamientos de dos semanas.

## 2. Outbox

### 2.1 Forma de la operación

```ts
interface OutboxOp {
  seq: number;                  // ++autoincremental: orden de aplicación
  entity: TableName;
  entityId: string;
  op: 'upsert' | 'delete';
  payload: Record<string, unknown>;   // fila completa en formato remoto
  payloadVersion: number;
  createdAt: string;
  attempts: number;
  status: 'pending' | 'inflight' | 'quarantined';
  lastError?: string;
}
```

La operación es **la fila completa**, no un diff de campos. Coherente con LWW por
fila (decisión D-10): los diffs solo tienen sentido con merge por campo, que traería
conflictos que habría que mostrar al usuario.

`op: 'delete'` en realidad viaja como upsert con `deleted_at` puesto. Se distingue
para poder aplicar la regla de anulación de la sección siguiente.

### 2.2 Coalescencia

Al encolar:

```ts
export async function enqueue(db: GymDb, op: NewOutboxOp): Promise<void> {
  const existing = await db.outbox
    .where('[entity+entityId]').equals([op.entity, op.entityId])
    .filter(o => o.status === 'pending')
    .first();

  if (!existing) { await db.outbox.add({ ...op, attempts: 0, status: 'pending' }); return; }

  // upsert de algo que nunca se sincronizó + delete = se anula todo
  if (op.op === 'delete' && existing.op === 'upsert' && !existing.wasSynced) {
    await db.outbox.delete(existing.seq);
    return;
  }

  await db.outbox.update(existing.seq, {
    payload: op.payload, op: op.op, createdAt: op.createdAt,
  });
}
```

Cinco ediciones offline a la misma serie se convierten en un push. Las operaciones en
`inflight` no se coalescen: se encola una nueva.

### 2.3 Orden de push

Por `seq`, pero agrupado en orden topológico fijo para no violar llaves foráneas:

```ts
const PUSH_ORDER: TableName[] = [
  'settings',
  'exerciseGroups',
  'exercises',
  'routines',
  'routineExercises',
  'routineSets',
  'workouts',
  'workoutExercises',
  'workoutSets',
  'bodyWeights',
];
```

Lotes de 200 filas por tabla, con `upsert` (`on_conflict=id`) en PostgREST.

### 2.4 Taxonomía de fallos

| Situación | Acción | Cuenta como intento |
|---|---|---|
| Sin red, timeout, 5xx | Backoff exponencial con jitter: 2s, 4s, 8s… tope 5 min | No |
| 401 | Un `refresh` y un reintento. Si falla, `requiere-reautenticacion` | No |
| 403 (RLS) | Cuarentena inmediata. Es un bug, no algo que el usuario resuelva | — |
| 400, 409, 422 | Cuarentena tras 3 intentos | Sí |
| 413 (payload grande) | Partir el lote a la mitad y reintentar | No |

```ts
const backoffMs = (attempt: number) =>
  Math.min(300_000, 2_000 * 2 ** attempt) * (0.75 + Math.random() * 0.5);
```

### 2.5 Cuarentena

Las operaciones en cuarentena:

- **No bloquean la cola.** El resto del outbox sigue subiendo.
- Se listan en Ajustes → Sincronización con descripción humana: "Serie de curl de
  bíceps, 12 de agosto" en lugar de un UUID.
- Ofrecen reintentar (vuelve a `pending`, `attempts = 0`) o descartar (se elimina la
  operación, el dato local se conserva).
- **Nunca se descartan solas.**

```ts
export function describeOp(op: OutboxOp): string;  // app/sync/describe.ts
```

## 3. Pull incremental

### 3.1 Cursor compuesto

```sql
select * from workout_sets
where user_id = auth.uid()
  and (updated_at, id) > ($1, $2)
order by updated_at, id
limit 500;
```

En PostgREST:

```ts
const { data } = await supabase
  .from('workout_sets')
  .select('*')
  .or(`updated_at.gt.${c.updatedAt},and(updated_at.eq.${c.updatedAt},id.gt.${c.id})`)
  .order('updated_at', { ascending: true })
  .order('id', { ascending: true })
  .limit(500);
```

**Un cursor de solo `updated_at` pierde filas** cuando dos comparten timestamp, que
es exactamente lo que pasa al subir una sesión completa. El cursor es
`(updated_at, id)` y se guarda en `syncMeta` con clave `pull:<tabla>`.

Se pagina mientras el lote venga lleno. El orden de pull es el mismo `PUSH_ORDER`,
para que los padres lleguen antes que los hijos.

### 3.2 Precedencia al aplicar

Por cada fila entrante:

```ts
async function applyIncoming(db: GymDb, table: TableName, incoming: Row) {
  const pending = await db.outbox
    .where('[entity+entityId]').equals([table, incoming.id])
    .filter(o => o.status === 'pending' || o.status === 'inflight')
    .first();

  if (pending) return;                        // gana lo local, se descarta la entrante

  const local = await db.table(table).get(incoming.id);
  if (!local) { await db.table(table).put(toRecord(incoming)); return; }

  if (incoming.updated_at >= local.updatedAt) {
    await db.table(table).put(toRecord(incoming));   // empate exacto: gana remoto
  }
}
```

Empate exacto a favor del remoto para garantizar convergencia: si ganara el local, dos
dispositivos podrían quedarse cada uno con su versión indefinidamente.

### 3.3 Primer sync

Pull completo, en orden de dependencias, con pantalla de progreso por tabla. Es la
**única** pantalla de carga bloqueante de la aplicación.

```ts
export interface FirstSyncProgress {
  table: TableName;
  index: number;       // 1..10
  rows: number;
}
```

Si falla a media descarga, se conserva lo bajado y los cursores parciales: al
reintentar continúa desde donde quedó.

### 3.4 Pull completo forzado

Si el cursor de una tabla es más viejo que la ventana de purga de tombstones
(90 días), el pull incremental no es confiable porque pudieron desaparecer
tombstones que este dispositivo nunca vio.

```ts
const STALE_MS = 90 * 24 * 60 * 60 * 1000;
const needsFullPull = (c: Cursor | undefined, now: number) =>
  !c || now - Date.parse(c.updatedAt) > STALE_MS;
```

En ese caso: pull completo de esa tabla y, al terminar, eliminar las filas locales que
no aparecieron en el resultado y no tengan operación pendiente.

### 3.5 Post-proceso: sesiones activas duplicadas

Al final de cada pull:

```ts
export async function resolveDuplicateActive(db: GymDb, clock: Clock) {
  const active = await db.workouts
    .where('status').equals('in_progress')
    .filter(w => !w.deletedAt)
    .toArray();
  if (active.length <= 1) return;

  active.sort((a, b) =>
    b.startedAt.localeCompare(a.startedAt) || b.id.localeCompare(a.id));

  const [, ...losers] = active;
  for (const w of losers) {
    const lastSet = await lastCompletedSetOf(db, w.id);
    await putWorkout(db, {
      ...w,
      status: 'abandoned',
      endedAt: lastSet?.performedAt ?? w.startedAt,
      updatedAt: clock.now(),
    });
  }
}
```

El desempate por `id` garantiza que dos dispositivos lleguen al mismo resultado sin
comunicarse. No se pierden datos: la sesión abandonada conserva sus series y aparece
en el historial.

## 4. El ciclo completo

```ts
async function runOnce(): Promise<SyncState> {
  if (!net.isOnline())     return { status: 'sin-red', pending: await countPending() };

  const auth1 = await auth.refresh();
  if (!auth1.ok) {
    return auth1.error.kind === 'network'
      ? { status: 'sin-red', pending: await countPending() }
      : { status: 'requiere-reautenticacion' };
  }

  const pushed = await pushAll();
  if (pushed.kind === 'reauth')  return { status: 'requiere-reautenticacion' };
  if (pushed.kind === 'retry')   return { status: 'pendiente', pending: pushed.pending };

  await pullAll();
  await resolveDuplicateActive(db, clock);
  await purgeLocalTombstones(db);

  const quarantined = await countQuarantined();
  if (quarantined > 0) return { status: 'cuarentena', count: quarantined };
  return { status: 'sincronizado', at: clock.now() };
}
```

### 4.1 Cuándo corre

| Disparador | Comportamiento |
|---|---|
| Arranque de la app, con red | Inmediato |
| Evento `online` | Con 2 s de retraso, para que la red se estabilice |
| Escritura en el outbox | Debounce de 5 s, agrupa la ráfaga de una serie |
| App vuelve a primer plano (`visibilitychange`) | Si pasaron más de 60 s del último sync |
| Al terminar una sesión | Inmediato |
| Botón manual en Ajustes | Inmediato, ignora debounce |
| Periódico con la app abierta | Cada 5 min |

**Nunca durante una sesión activa por el evento de escritura.** Durante
`status = 'in_progress'` el sync por escritura se suspende y solo corren el periódico
y el de fin de sesión. Razón: no competir por CPU ni batería con la interacción más
sensible de la app.

### 4.2 Exclusión entre pestañas

Con dos pestañas abiertas, ambas correrían el ciclo. Se usa Web Locks:

```ts
await navigator.locks.request('gym-sync', { ifAvailable: true }, async (lock) => {
  if (!lock) return;
  await runOnce();
});
```

## 5. Estados visibles

Un solo indicador en la barra superior, seis estados:

| Estado | Qué ve el usuario | Acción disponible |
|---|---|---|
| `sincronizado` | Marca discreta, se desvanece a los 2 s | — |
| `sincronizando` | Indicador de actividad | — |
| `pendiente` | Contador de cambios sin subir | Sincronizar ahora |
| `sin-red` | Ícono de sin conexión, sin alarma | — |
| `requiere-reautenticacion` | Aviso persistente | Iniciar sesión |
| `cuarentena` | Aviso con contador | Ver detalles |

El usuario tiene que poder distinguir "mis datos están seguros pero no han subido" de
"necesito hacer algo". `sin-red` **no es un error** y no se muestra en rojo: es el
estado normal de un gimnasio en un sótano.

## 6. Migraciones y service worker

### 6.1 Payload versionado

Cada operación del outbox lleva `payloadVersion`. El adaptador Supabase tiene
*upcasters* que convierten formatos viejos al actual antes de enviar:

```ts
// adapters/supabase/upcasters.ts
const UPCASTERS: Record<number, (p: Row) => Row> = {
  1: (p) => ({ ...p, load_type: p.load_type ?? 'external' }),
};

export function upcast(payload: Row, from: number, to: number): Row {
  let out = payload;
  for (let v = from; v < to; v++) out = UPCASTERS[v]?.(out) ?? out;
  return out;
}
```

**Nunca migrar el contenido del outbox en Dexie.** Son datos en tránsito, no estado.

### 6.2 Migraciones aditivas

Solo se agregan columnas. Un renombre se hace en dos releases: agregar la nueva y
escribir en ambas, y en la siguiente quitar la vieja. Es más lento y es lo que evita
perder entrenamientos de un usuario que llevaba dos semanas sin conexión.

### 6.3 Service worker

```ts
// vite.config.ts
VitePWA({
  registerType: 'prompt',
  workbox: {
    navigateFallback: '/index.html',
    runtimeCaching: [
      {
        urlPattern: ({ url }) => url.hostname.endsWith('.supabase.co'),
        handler: 'NetworkOnly',
      },
    ],
  },
})
```

`NetworkOnly` para todo Supabase, sin excepción. Un token cacheado o una respuesta de
auth servida desde caché produce errores imposibles de depurar.

Reglas de actualización:

1. `registerType: 'prompt'`, nunca `autoUpdate`.
2. Banner discreto: "Hay una versión nueva. Recargar".
3. **Si hay una sesión con `status = 'in_progress'`, la actualización se posterga.**
   El banner no aparece hasta que la sesión termine.
