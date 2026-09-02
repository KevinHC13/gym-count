# Estatus del desarrollo

Última actualización: 2026-08-28 · rama `feat/domain` · 25 commits sobre `main`.

## Resumen en una línea

**Terminadas las fases 0 a 5 del plan (C1–C24).** La app ya sirve para entrenar de
principio a fin: catálogo, rutinas, sesión con referencia de la vez pasada, temporizador,
historial y progreso — todo local, sin cuenta y sin red. Falta autenticación (fase 6),
sincronización (fase 7) y cierre (fase 8).

```
npm run check   # typecheck + lint + test → verde
npm run build   # verde, PWA generada
```

357 pruebas en 33 archivos · 142 archivos de código · ~12 000 líneas.

## Avance contra el plan (`docs/06`)

| Fase                       | Commits | Estado           |
| -------------------------- | ------- | ---------------- |
| 0 · Andamiaje              | C1–C3   | ✅ (venía hecho) |
| 1 · Dominio                | C4–C7   | ✅               |
| 2 · Puertos y memoria      | C8–C10  | ✅               |
| 3 · Casos de uso de sesión | C11–C13 | ✅               |
| 4 · Adaptador Dexie        | C14–C17 | ✅               |
| 5 · Interfaz local         | C18–C24 | ✅               |
| 6 · Autenticación          | C25–C26 | ⬜ pendiente     |
| 7 · Sincronización         | C27–C30 | ⬜ pendiente     |
| 8 · Cierre                 | C31–C32 | ⬜ pendiente     |

Detalle de lo terminado:

| Commit  | Qué dejó funcionando                                                           |
| ------- | ------------------------------------------------------------------------------ |
| C4      | Modelos, ids marcados, `DomainError`                                           |
| C5      | `e1rm`, tonelaje, series efectivas, unidades, `weekKey`, discos                |
| C6      | `buildWorkoutFromRoutine` (el snapshot de sesión)                              |
| C7      | `suggestNext`, métrica de progreso, serie representante, récords               |
| C8      | Todos los puertos, solo tipos                                                  |
| C9      | `makeMemoryStore`, `makeFixedClock`, `makeSeqIds`                              |
| C10     | Casos de uso de catálogo y rutinas                                             |
| C11–C13 | Sesión completa: ciclo de vida, captura, modificación en vivo                  |
| C14     | Base Dexie por usuario, records, mappers                                       |
| C15     | Outbox con coalescencia, anulación create+delete, cuarentena, `describeOp`     |
| C16     | Repos de Dexie; las suites de C10–C13 corren sin cambios contra Dexie          |
| C17     | Consultas de historial sobre `[exerciseId+performedAt]`                        |
| C18     | Cascarón, rutas, contexto del contenedor, errores en español                   |
| C19     | Semilla (10 grupos, 19 ejercicios) y pantalla de ejercicios                    |
| C20     | Rutinas: lista, detalle, series, reordenar, duplicar, archivar                 |
| C21     | `SetRow`, `NumberField`, `PlateBar` y `/dev/components`                        |
| C22     | Pantalla de sesión completa con Wake Lock                                      |
| C23     | Temporizador de descanso con timestamp objetivo                                |
| C24     | Historial, detalle de sesión editable, gráfica, volumen semanal, peso corporal |

Después de C24 hay tres commits de ajuste nacidos del uso real: planear solo
repeticiones, 12 por omisión más flecha de atrás, y subir "Empezar" sobre duplicar y
archivar.

Y una auditoría de interfaz completa, validada en el navegador con Playwright, que
cerró lo siguiente:

| Qué                                   | Antes                                                     |
| ------------------------------------- | --------------------------------------------------------- |
| Empezar desde Hoy                     | Había que ir a Rutinas, abrir la rutina y buscar el botón |
| Serie abierta por omisión             | Un toque de más por serie para abrir el stepper           |
| Peso heredado de la serie previa      | Se retecleaba el mismo peso en cada serie                 |
| Objetivo de la rutina en sesión       | El plan de repeticiones no se veía en ningún lado         |
| Resumen al terminar (`docs/05` §4.4)  | Terminar devolvía a Hoy sin decir nada                    |
| Fila activa legible                   | Bordes claros sobre fondo claro: caja crema con signos    |
| Completar sin repeticiones            | Dejaba una serie vacía marcada como hecha                 |
| Buscador y grupos al elegir ejercicio | Lista alfabética plana de todo el catálogo                |
| Guardián de cambios sin guardar       | Salir del detalle perdía las ediciones en silencio        |
| Confirmar abandonar y archivar        | Un toque destruía la sesión o la rutina                   |
| Progreso: solo lo entrenado           | Listaba el catálogo entero sin un solo dato               |
| Ciclo infinito en Progreso            | `clock.now()` por render recargaba sin parar              |
| Nombres en formato oración            | `text-transform: lowercase` escribía "fondos"             |

## Criterios de terminado del v1 (`docs/00` §6)

| #   | Criterio                                                        | Estado                                   |
| --- | --------------------------------------------------------------- | ---------------------------------------- |
| 1   | PWA instalable y usable en modo avión                           | 🟡 la app corre local; falta login (C25) |
| 2   | Sesión offline, cerrar a media sesión y continuar               | ✅ con test                              |
| 3   | Recuperar red y ver "sincronizado"                              | ⬜ fase 7                                |
| 4   | Misma sesión histórica en un segundo dispositivo                | ⬜ fase 7                                |
| 5   | Editar rutina sin alterar un entrenamiento pasado               | ✅ con test                              |
| 6   | Ver la referencia de la última vez, aunque venga de otra rutina | ✅ con test                              |
| 7   | Temporizador notifica en segundo plano                          | ✅ probado con reloj falso               |
| 8   | Gráfica de e1RM con 4 sesiones cuadrando a mano                 | ✅ con test                              |
| 9   | Exportar, borrar, reimportar idéntico                           | ⬜ C31                                   |

## Qué hay en cada capa

```
domain/     modelos, ids marcados, errores; reglas: e1rm, volume, units, week,
            plates, progression, progress, records, reports, buildWorkout, names
ports/      Watchable, Result, LocalStore/Repos (+SeedRepo), SyncGateway, OutboxPort,
            SyncMetaPort, AuthPort, IdentityStore, Clock, Ids, Timer, Notifier,
            NetworkPort, WakeLock
app/        23 casos de uso, container.ts, sync/describe.ts
adapters/   memory (store, clock, ids, emitter) · dexie (db, records, mappers, store,
            outbox, tx, payloads, watch) · browser (clock/ids, timer, notifier, wakelock)
ui/         11 rutas, componentes de sesión, hooks (useWatch, useLoad, useWakeLock)
seed/       catalog.v1.json
testing/    factories, stores (describe.each), renderApp
```

Rutas vivas: `/`, `/routines`, `/routines/:id`, `/progress`, `/progress/:exerciseId`,
`/workouts/:id`, `/exercises`, `/settings`, `/session/:id`, más `/dev/tokens` y
`/dev/components`.

Carpetas vacías a propósito: `adapters/supabase/` (fase 7) y `adapters/dexie/repos/`
(los repos quedaron en un solo `store.ts`, ver decisión 5).

## Decisiones tomadas que se apartan de los documentos

Los documentos son normativos, así que estas diferencias son deuda explícita, no
descuido. Cada una tiene su razón.

1. **`docs/06` (C21) tiene un error aritmético.** Dice que 102.5 kg con barra de 20 son
   `25+15+2.5` por lado, pero eso suma 105. Lo correcto es `25+15+1.25`. El código y su
   test usan lo correcto; el documento sigue mal.
2. **`detectPr` no aplica el tope de 15 repeticiones en la métrica `reps`.** El
   documento 04 §7 lo lista como condición general, pero eso anularía todo récord de
   dominadas o fondos, que viven arriba de 15. Se aplica solo a la rama de e1RM.
3. **La rutina planea solo repeticiones.** No pide peso ni mínimo (decisión del uso
   real). Las columnas `target_weight` y `target_reps_min` siguen en el esquema y se
   copian a la sesión, pero la interfaz las deja en `null`. **`docs/05` §4.2 y `docs/01`
   §4.3 describen el comportamiento viejo.**
4. **Agregado el puerto `SeedRepo`.** `applySeed` necesita el `seedKey`, que es metadato
   de persistencia y no está en los modelos de dominio; comparar por nombre habría roto
   el requisito de respetar los renombres.
5. **Los repos de Dexie viven en `store.ts`, no en `repos/`.** Comparten los ayudantes
   de metadatos, transacción y outbox; separarlos en siete archivos habría exigido pasar
   ese contexto a mano en cada uno.
6. **Puertos añadidos que el documento 02 no listaba:** `WorkoutRepo.deleteExercise`,
   `GroupRepo.get`/`hasExercises`, `SyncMetaPort` (los cursores de pull no tenían dónde
   vivir) y `syncedAt` en los registros de Dexie (ver riesgo 1).
7. **`Ids.newId` es propiedad y no método**, porque se pasa suelto a
   `buildWorkoutFromRoutine` y un método desligado de su objeto es un error.
8. **`deleteExercise` también bloquea si una rutina usa el ejercicio**, reutilizando
   `EJERCICIO_CON_HISTORIAL` con `meta.reason: 'historial' | 'rutina'`. Sin eso, el
   borrado local pasaría y el push a Supabase se iría a cuarentena por llave foránea.
9. **Los `*.spec.ts` tienen apagadas las reglas de capa** (`boundaries/dependencies` y
   `no-restricted-imports`). Es la única grieta, y es la que el propio `docs/07` §5.2
   describe: la suite de casos de uso importa los adaptadores para correr contra los dos.
10. **Ajustes no es una quinta pestaña**, se entra desde Hoy: cuatro pestañas ya dejan el
    área táctil justa en un teléfono.
11. **Los números de la sesión son de 34 px, no de 56.** `docs/05` §2.2 y §3.1 piden 56
    para peso y repeticiones, pero a 390 px la fila lleva además unidad, `×`, referencia
    y el botón de completar: a 56 px el número se encimaba con el stepper. El stepper
    abierto usa 40 px, que es donde se lee el dato mientras se captura.
12. **La fila activa no se invierte a `--chalk`** (`docs/05` §3.1). Un bloque crema de
    media pantalla era el único elemento brillante de una app oscura y se leía como una
    tarjeta encima del contenido, justo lo que el §2.3 prohíbe. Ahora se levanta con
    `--surface-raised` más el indicador de 3 px, y el crema queda reservado para el botón
    de completar, que es la acción.
13. **El botón principal de la rutina no está fijo abajo** (`docs/05` §4.2), sino arriba,
    como lo dejó el commit e7c47da tras el uso real.
14. **Falta la barra lateral de escritorio de `docs/05` §5** (≥ 900 px). Por ahora la
    navegación inferior se limita a los 560 px de la columna de contenido, que era el
    defecto visible: las pestañas se iban a las esquinas de un monitor.

15. **Se adoptó Tailwind v4 + shadcn/ui**, que `docs/05` §1.2 y `docs/07` §10 habían
    descartado. Los dos documentos quedaron actualizados con la reversión y su razón. La
    migración es **parcial y deliberadamente parcial**: el temporizador de descanso está
    escrito con utilidades y componentes de shadcn (`src/ui/components/ui/`), y las otras
    doce rutas siguen sobre las clases BEM de `base.css`. Lo que hace posible la
    convivencia es que `base.css` se importa dentro de la capa `components` desde
    `tailwind.css`: el CSS sin capa le gana a cualquier `@layer` por poca especificidad
    que tenga, así que mientras estuvo suelto un `button { border: 0 }` anulaba en
    silencio todas las utilidades de Tailwind, sin un solo error en consola. Si alguien
    vuelve a importar `base.css` desde `main.tsx`, el temporizador se despinta.
16. **El temporizador de descanso va más allá de C23.** El plan pedía arranque
    automático y vista expandida; ahora además arranca a demanda desde un botón que está
    en la barra toda la sesión, la duración se elige de siete presets en una hoja
    flotante, y elegir uno la guarda en el `WorkoutExercise` con el caso de uso nuevo
    `setWorkoutExerciseRest`. `TimerState` ganó `totalMs` para que el progreso no
    dependa de estado de la interfaz.

17. **`settings.timerSound` dejó de ser un ajuste muerto.** Estaba persistido y mapeado
    en todas partes pero ningún código lo leía; ahora enciende la campana del fin del
    descanso y tiene su casilla en Ajustes. La vibración deliberadamente **no** depende
    de él: es el aviso que sirve con el teléfono en silencio. No hay ajuste para la
    vibración porque habría que añadir un campo a `Settings` y versionar Dexie, y nadie
    lo ha pedido.

18. **Se retiró el "peso fantasma".** `SessionPage.complete` adoptaba al completar el
    peso que la fila enseñaba en gris. Ya no hace falta: la sesión escribe el valor en
    la serie al abrir el ejercicio, así que lo que se guarda es literalmente lo que el
    campo enseña. `NumberField` perdió su prop `placeholder` y su stepper fantasma.
    Ojo con el efecto de prellenado de `SessionPage`: rellena cada serie **una sola vez
    por montaje** (ref `prefilled`). Si se quita esa guarda, vaciar un campo a propósito
    deja de ser posible, porque el efecto lo repone en el render siguiente.

19. **`useLoad` limpia el valor cuando cambian sus dependencias.** Antes solo lo hacía
    en el primer montaje: al cambiar de ejercicio afirmaba `loading: false` con el
    resultado de la consulta **anterior** mientras la nueva estaba en vuelo. El
    prellenado de la sesión se creía esa mentira, daba las series por rellenas con nada
    y el peso de la vez pasada no aparecía nunca. `reload()` sigue conservando el valor
    a la vista, que es lo que el documento pedía para no parpadear.

    La lección de proceso: **el fallo no lo veía ningún test de interfaz porque todos
    corrían contra el almacén en memoria**, que entrega la sesión en el primer render.
    Dexie la entrega un tick después, y ahí es donde vivía el error.
    `SessionPrefill.spec.tsx` corre con `describe.each(storeCases)` contra los dos
    justamente por eso; cualquier prueba de interfaz sensible al orden de llegada de los
    datos debería hacer lo mismo.

## Riesgos y trampas conocidas

1. **El pull tiene que sellar `syncedAt` (C29).** Las filas locales llevan una marca
   local `syncedAt` que el outbox usa para distinguir "creé esto y lo borré antes de
   sincronizar" (se anula) de "esto ya está en el servidor y lo borré" (el delete tiene
   que viajar). Si el pull no la escribe en lo que llega de remoto, **los borrados de
   filas bajadas del servidor nunca se sincronizarían.** Está anotado en
   `adapters/dexie/outbox.ts`.
2. **Dexie pierde la transacción si se usan las tablas de la base.** Su forma de saber
   qué transacción está activa es una zona que solo sobrevive un microtask, y la cadena
   de funciones async de los repos la consume: a la tercera escritura llega
   `PrematureCommitError`. Por eso `adapters/dexie/tx.ts` toma las tablas del objeto
   `Transaction`. **Nada de `Promise.all` dentro de una transacción** por la misma razón.
3. **El test de rendimiento de `lastSessionOf` mide la mejor de cinco corridas.** Con
   `fake-indexeddb` bajo carga, una sola medición contra 20 ms es inestable.
4. **La identidad de desarrollo está clavada en `main.tsx`** (`userId: 'local'`). C25 la
   reemplaza por `bootstrapIdentity`.
5. **Supabase local no está cableado**: no hay carpeta `supabase/` ni scripts `db:*`.
6. **La calculadora de discos no se abre.** `PlateBar` acepta `onOpenCalculator` y nadie
   se lo pasa, así que el desglose por lado de `docs/05` §3.3 no existe todavía.
7. **`WorkoutSummary` no trae `routineId`.** Por eso la lista de rutinas muestra cuántos
   ejercicios y series tiene cada una, pero no "la última vez que se hizo" que pide
   `docs/05` §4.2: cruzar por `routineName` se rompe al renombrar.

## Lo siguiente

Orden sugerido:

1. **Usar la app en serio una o dos semanas** antes de C25, como recomienda `docs/06`. Ya
   salieron tres cambios de interfaz del primer día de uso.
2. **Actualizar `docs/01` §4.3 y `docs/05` §4.2** con el planeamiento solo por
   repeticiones, y corregir el error de discos de `docs/06` (C21).
3. **Terminar de migrar a Tailwind** cuando toque: quedan doce rutas en BEM. Conviene
   ir pantalla por pantalla y borrar el bloque de `base.css` correspondiente, como se
   hizo con el del temporizador.
4. **C25 · Identidad local y adaptador de auth**: `IdentityStore` en Dexie,
   `makeSupabaseAuth`, pantallas de login y registro, `bootstrap`.
5. **C26 · Cuenta y sesiones**, incluido el bloqueo por outbox pendiente.
6. **C27–C30 · Sincronización**, arrancando por las migraciones y RLS.

## Cómo trabajar aquí

```bash
npm run dev          # Vite en :5173, service worker activo
npm run check        # typecheck + lint + test — antes de cada commit
npx vitest run <ruta>            # un archivo
npx vitest run -t "nombre"       # un test
```

Dos advertencias de proceso, aprendidas a golpes:

- **Verifica el código de salida de `npm run check`.** Con `| tail` se pierde y un commit
  puede pasar con pruebas en rojo (ya ocurrió una vez, corregido con `--amend`).
- **La suite de casos de uso corre con `describe.each(storeCases)`** contra memoria y
  Dexie. Si un test necesita ramificar entre implementaciones, el puerto está mal
  diseñado: se corrige el puerto, no el test.
