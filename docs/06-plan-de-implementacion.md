# 06 — Plan de implementación

32 commits en orden. Cada uno deja el repositorio compilando y con tests en verde.
Ningún commit deja una capa a medias.

**Regla de orden:** dominio antes que puertos, puertos antes que adaptadores,
adaptadores antes que interfaz, y sincronización al final. La app funciona por
completo en local antes de que exista una línea de código de Supabase. Eso obliga a
que Dexie sea de verdad la fuente de verdad, en lugar de descubrir a mitad del
proyecto que la UI dependía de la red.

## Fase 0 — Andamiaje (C1–C3)

### C1 · Proyecto base
Vite + React + TypeScript en modo estricto. ESLint con `eslint-plugin-boundaries`
configurado según documento 07, Prettier, Vitest. Estructura de carpetas vacía del
documento 02 con un `.gitkeep` por carpeta.

*Aceptación:* `npm run lint`, `npm run typecheck` y `npm run test` pasan. Un import de
`adapters/` desde `domain/` falla el lint.

### C2 · Tokens y tipografía
Fuentes autoalojadas (Archivo, IBM Plex Sans, IBM Plex Mono) en `public/fonts`.
Variables CSS del documento 05. Página `/dev/tokens` que muestra la escala tipográfica,
la paleta y los estados de contraste.

*Aceptación:* `/dev/tokens` renderiza sin red, con las fuentes locales aplicadas.

### C3 · PWA
`vite-plugin-pwa` con `registerType: 'prompt'`, manifest, iconos, `NetworkOnly` para
Supabase. Componente de aviso de actualización, todavía sin la regla de sesión activa.

*Aceptación:* Lighthouse reconoce la app como instalable. Se instala en un teléfono y
abre offline mostrando el shell.

## Fase 1 — Dominio (C4–C7)

Todo esta fase es TypeScript puro con tests unitarios. Cero I/O.

### C4 · Modelos e ids
`domain/models/*`, branded types, `DomainError` y sus códigos.

*Aceptación:* compila. Un test de tipos verifica que pasar un `WorkoutId` donde va un
`ExerciseId` no compila (`@ts-expect-error`).

### C5 · Reglas de cálculo
`e1rm`, `tonnage`, `isEffective`, `weekKey`, `units`, `plateBreakdown`.

*Aceptación:* tests con los casos del documento 04, incluyendo unilateral ×2,
calentamiento excluido, residuo de discos, y `weekKey` en el cambio de horario de
verano.

### C6 · Snapshot de sesión
`buildWorkoutFromRoutine`.

*Aceptación:* dada una rutina con 3 ejercicios y 9 series, produce header, 3
`WorkoutExercise` con nombre y grupo copiados, y 9 `LoggedSet` con objetivos copiados y
`isCompleted: false`. Test de que modificar la rutina de entrada después no altera el
resultado.

### C7 · Progresión y referencia
`suggestNext`, `representativeSet`, `progressMetricFor`, `detectPr`.

*Aceptación:* tests de las cuatro. Incluye el caso de peso corporal sin carga (métrica
`reps`) y con lastre (métrica `e1rm`).

## Fase 2 — Puertos y almacén en memoria (C8–C10)

### C8 · Puertos
`ports/*`: `Watchable`, `LocalStore`, `Repos`, `SyncGateway`, `AuthPort`, `Clock`,
`Ids`, `Timer`, `Notifier`, `NetworkPort`, `WakeLock`, `IdentityStore`. Solo tipos.

*Aceptación:* compila. Ningún puerto importa de `adapters/`.

### C9 · Almacén en memoria
`adapters/memory/store.ts`, `makeFixedClock`, `makeSeqIds`, emitter de `Watchable`.

*Aceptación:* un test escribe un ejercicio, se suscribe a `watchAll()` y recibe la
actualización. `transact` revierte todo si la función lanza.

### C10 · Casos de uso de catálogo y rutinas
`createGroup`, `createExercise`, `archiveExercise`, `deleteExercise`,
`createRoutine`, `updateRoutine`, `duplicateRoutine`.

*Aceptación:* tests contra el store en memoria. `deleteExercise` lanza
`EJERCICIO_CON_HISTORIAL` si hay series. Nombres duplicados lanzan `NOMBRE_DUPLICADO`.

## Fase 3 — Casos de uso de sesión (C11–C13)

### C11 · Ciclo de vida de la sesión
`startWorkout`, `resumeWorkout`, `finishWorkout`, `abandonWorkout`.

*Aceptación:* `startWorkout` con una sesión activa lanza `SESION_ACTIVA_EXISTENTE`.
Iniciar sin rutina crea una sesión libre. Los tres usan una sola transacción.

### C12 · Captura de series
`logSet`, `uncompleteSet`, `addExtraSet`, `removeSet`.

*Aceptación:* `logSet` marca completada, escribe `performedAt` desde el `Clock`
inyectado y devuelve el PR detectado si lo hay. Test con clock fijo.

### C13 · Modificación en vivo
`addExerciseToWorkout`, `replaceExerciseInWorkout`, `skipExerciseInWorkout`,
`reorderWorkoutExercises`.

*Aceptación:* sustituir un ejercicio conserva las series ya completadas del anterior y
no altera la rutina plantilla.

## Fase 4 — Adaptador Dexie (C14–C17)

### C14 · Base y apertura por usuario
`openGymDb(userId)`, esquema `version(1)` del documento 01, records y mappers.

*Aceptación:* dos userId distintos abren dos bases distintas. Un test con
`fake-indexeddb` verifica los índices declarados.

### C15 · Outbox
`enqueue` con coalescencia, anulación de create+delete, `countPending`,
`countQuarantined`, `describeOp`.

*Aceptación:* cinco `enqueue` sobre la misma entidad dejan una sola operación
`pending`. Un upsert nunca sincronizado seguido de delete deja el outbox vacío.

### C16 · Repos de Dexie
Todos los repos de `Repos`, con `transact` y detección de transacción anidada.
El outbox se escribe dentro de la misma transacción que el dato.

*Aceptación:* la suite de tests de C10 a C13 corre **sin cambios** contra el store de
Dexie. Ese es el punto entero de la arquitectura: si hay que tocar un test, el puerto
está mal. Test de que una transacción abortada no deja operaciones huérfanas en el
outbox.

### C17 · Consultas de historial
`lastSessionOf`, `bestSetOf`, `setsSince`, `effectiveSetsBetween`, usando
`[exerciseId+performedAt]`.

*Aceptación:* con 200 sesiones sembradas, `lastSessionOf` responde en menos de 20 ms y
devuelve la sesión anterior completa, excluyendo calentamientos y la sesión en curso.

## Fase 5 — Interfaz local (C18–C24)

Toda esta fase corre contra Dexie, sin autenticación y sin sincronización. Se entra
con una identidad local falsa inyectada en desarrollo.

### C18 · Cascarón y navegación
Rutas del documento 05, navegación inferior de 4 pestañas, `useWatch`, contexto del
container, mapeo de `DomainErrorCode` a mensajes en español.

*Aceptación:* las siete rutas navegan. Un error de dominio se muestra como texto en
español.

### C19 · Semilla y catálogo
`applySeed`, pantalla de ejercicios, hoja de crear y editar, grupos.

*Aceptación:* primer arranque deja 10 grupos y 19 ejercicios. Segundo arranque no
duplica. Renombrar un ejercicio semilla y volver a arrancar conserva el nombre nuevo.

### C20 · Rutinas
Lista, detalle, creación, edición de ejercicios y series, reordenar, duplicar,
archivar.

*Aceptación:* se crea una rutina de 4 ejercicios con series y objetivos, se reordena y
se recarga la página conservando todo.

### C21 · Componentes de sesión
`SetRow`, `NumberField`, `PlateBar` con los tres estados del documento 05.
Página `/dev/components` con todos los estados.

*Aceptación:* revisión visual contra el documento 05 en un teléfono real. Área táctil
verificada con las herramientas del navegador. `PlateBar` de 102.5 kg con barra de 20
muestra 25+15+2.5 por lado.

### C22 · Pantalla de sesión
Ejercicio expandido, colapsados con progreso, referencia anterior por posición,
sugerencia de progresión, menú de acciones, Wake Lock.

*Aceptación:* los nueve criterios de sesión del documento 00 punto 6, excepto los de
sincronización. Cerrar la app a media serie y reabrir continúa en el mismo lugar.

### C23 · Temporizador
Puerto `Timer` con timestamp objetivo, `Notifier`, barra inferior, vista expandida,
arranque automático al completar serie.

*Aceptación:* con la app en segundo plano 3 minutos, la notificación llega en el
segundo correcto. Test unitario del puerto con reloj falso.

*Ampliado después de C24, por uso real:* la barra está presente toda la sesión y el
descanso también arranca a demanda, con la duración elegida de siete presets en una hoja
flotante (`RestDrawer`); elegir uno la fija en el `WorkoutExercise`
(`setWorkoutExerciseRest`). `TimerState` incluye `totalMs`, el denominador del progreso.
Ver documento 05 §3.4.

### C24 · Historial y progreso
Feed en Hoy, detalle de sesión, edición de sesión pasada, `ProgressChart`, volumen
semanal, récords, peso corporal.

*Aceptación:* con 4 sesiones del mismo ejercicio la gráfica muestra 4 puntos y los
valores coinciden con `e1rm` calculado a mano. Editar el peso de una serie pasada
actualiza la gráfica.

## Fase 6 — Autenticación (C25–C26)

### C25 · Identidad local y adaptador de auth
`IdentityStore` en Dexie, `makeSupabaseAuth` con `AuthFailure` de dos variantes,
pantalla de login, registro, recuperación, `bootstrap`.

*Aceptación:* login con red, activar modo avión, cerrar y reabrir la app: entra sin
red. Forzar un token inválido muestra `requiere-reautenticacion` sin perder datos
locales ni bloquear la app.

### C26 · Cuenta y sesiones
Cambiar contraseña, cambiar de usuario, cerrar sesión y borrar, borrar cuenta,
bloqueo por outbox pendiente.

*Aceptación:* cerrar sesión con destrucción y operaciones pendientes muestra el
conteo y no borra hasta confirmar. Dos usuarios en el mismo dispositivo tienen datos
completamente aislados.

## Fase 7 — Sincronización (C27–C30)

### C27 · Esquema remoto y RLS
Migraciones de Supabase con el DDL del documento 01, todas las políticas RLS,
`purge_tombstones` con `pg_cron`.

*Aceptación:* un test de integración con dos usuarios verifica que ninguno ve datos
del otro, en select, insert, update y delete. Un insert con `user_id` ajeno falla.

### C28 · Gateway y push
`makeSupabaseGateway`, `push` en orden topológico, lotes, taxonomía de fallos,
backoff, cuarentena, upcasters.

*Aceptación:* tests con un gateway falso para cada rama de la tabla de fallos del
documento 03. Un 400 manda a cuarentena y no bloquea el resto de la cola.

### C29 · Pull incremental
`pull` con cursor `(updated_at, id)`, paginación, precedencia al aplicar, primer sync
con progreso, detección de pull completo forzado.

*Aceptación:* test de convergencia con dos stores en memoria y un gateway falso: se
hacen escrituras cruzadas offline en ambos, se sincroniza, y los dos quedan idénticos.
Test de dos filas con el mismo `updated_at`: ninguna se pierde.

### C30 · Motor y estados visibles
`makeSyncEngine`, disparadores, Web Locks, suspensión durante sesión activa,
`SyncPill`, pantalla de sincronización en Ajustes, resolución de sesiones duplicadas,
regla de actualización del service worker con sesión activa.

*Aceptación:* los nueve criterios completos del documento 00 punto 6. Dos dispositivos
reales con sesiones activas simultáneas convergen a una activa y una abandonada.

## Fase 8 — Cierre (C31–C32)

### C31 · Exportar e importar
`exportJson`, `exportCsv`, `importJson` con validación de esquema y versión.

*Aceptación:* exportar, borrar los datos locales, importar y quedar byte a byte
equivalente en el conjunto de series. Importar un JSON de otra versión falla con un
mensaje claro en lugar de corromper datos.

### C32 · Pulido y despliegue
Estados vacíos, mensajes de error, foco visible, `prefers-reduced-motion`, revisión de
contrastes, `max-width` en escritorio, despliegue a Vercel con proyecto de Supabase de
producción.

*Aceptación:* recorrido completo en un teléfono real, en un gimnasio, con una sesión
de verdad. Es la única prueba que importa.

## Resumen

| Fase | Commits | Qué queda funcionando |
|---|---|---|
| 0 | C1–C3 | PWA instalable vacía |
| 1 | C4–C7 | Toda la lógica de cálculo, testeada |
| 2 | C8–C10 | Casos de uso corriendo en memoria |
| 3 | C11–C13 | Sesión completa en memoria |
| 4 | C14–C17 | Persistencia real, mismos tests |
| 5 | C18–C24 | App usable de principio a fin, sin cuenta |
| 6 | C25–C26 | Multiusuario con sesión offline |
| 7 | C27–C30 | Sincronización entre dispositivos |
| 8 | C31–C32 | Producción |

Después de C24 la aplicación ya sirve para entrenar. Conviene usarla en serio durante
una o dos semanas antes de C25, porque el uso real cambia decisiones de interfaz que
ninguna revisión de escritorio detecta.
