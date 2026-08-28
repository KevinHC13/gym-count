# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Qué es

PWA local-first para registrar entrenamientos de fuerza (Vite + React 19 + TypeScript).
Dexie/IndexedDB es la fuente de verdad; Supabase es respaldo y sincronización.

El proyecto está en fase de andamiaje: `src/` es en su mayoría carpetas con `.gitkeep`.
**El diseño completo ya está escrito en `docs/` y es normativo, no aspiracional.** Antes
de implementar cualquier cosa, lee el documento que le corresponde:

| Doc | Contenido |
|---|---|
| `docs/00-alcance-y-decisiones.md` | Alcance v1, fuera de alcance, decisiones D-01..D-14 con su razón |
| `docs/01-modelo-de-datos.md` | DDL de Postgres, RLS, esquema Dexie, integridad |
| `docs/02-arquitectura.md` | Capas, puertos, adaptadores, antipatrones |
| `docs/03-sincronizacion-y-auth.md` | Outbox, pull incremental, conflictos, sesión offline |
| `docs/04-metricas-y-reportes.md` | Fórmulas exactas (e1RM, tonelaje, series efectivas, PRs) |
| `docs/05-diseno-y-ui.md` | Tokens, componentes, pantallas |
| `docs/06-plan-de-implementacion.md` | 32 commits C1..C32 en orden, con criterio de aceptación |
| `docs/07-convenciones.md` | Código, testing, entornos, despliegue |
| `docs/SETUP.md` | Puesta en marcha (Supabase local en Windows/WSL2 incluido) |

El trabajo sigue el orden de `docs/06`. Antes de escribir código nuevo, ubica en qué
commit `C*` estás y respeta su criterio de aceptación.

## Comandos

```bash
npm run dev          # Vite en :5173 (el service worker está activo también en dev)
npm run check        # typecheck + lint + test — correr antes de cada commit
npm run typecheck    # tsc --noEmit -p tsconfig.app.json
npm run lint         # eslint . (type-aware; reglas de capas incluidas)
npm run format       # prettier --write src
npm run test         # vitest run
npm run test:watch
npm run test:e2e     # playwright
npm run build        # tsc -b && vite build
```

Un test solo: `npx vitest run src/domain/rules/e1rm.spec.ts` o `npx vitest run -t "nombre del test"`.

Supabase local todavía no está cableado (no hay carpeta `supabase/` ni scripts `db:*`);
`docs/07 §7` y `docs/SETUP.md` describen cómo debe quedar cuando llegue.

## Arquitectura

Hexagonal con **dos puertos asimétricos**, no un `IRepository<T>` intercambiable: el
almacén local es inmediato e infalible, el remoto es latente y rechazable. La UI y los
casos de uso **solo** conocen el almacén local; el motor de sync es el único módulo que
conoce ambos lados.

```
src/
  domain/models|rules/   tipos puros y funciones puras síncronas, cero dependencias
  ports/                 solo interfaces (Watchable, LocalStore, SyncGateway, AuthPort, Clock, Ids, Timer…)
  app/usecases/          fábricas makeX(puertos) → función; un archivo por caso de uso
  app/sync/              motor de sync (único que ve gateway + store)
  app/container.ts       raíz de composición; ÚNICO archivo que importa de adapters/
  adapters/dexie|supabase|browser|memory/
  ui/routes|components|hooks|theme/
  seed/                  catálogo semilla en JSON
```

Dependencias permitidas — las impone `eslint-plugin-boundaries` en `eslint.config.js`:
`domain` → nada · `ports` → domain · `app` → ports, domain · `adapters` → ports, domain, seed ·
`ui` → app, ports, domain · `container.ts` → todo.

Alias `@/*` → `src/*` (configurado en `vite.config.ts` y `tsconfig.app.json`).

### Reglas no negociables

- **Nada de `any`**; `unknown` + type guard. Sin `as` salvo mappers de adaptador y tests.
- **`new Date()` / `Date.now()` / `randomUUID()` están prohibidos** en `domain`, `app` y
  `ui` (lint los bloquea). Se inyectan los puertos `Clock` e `Ids`: los tests deben ser
  deterministas y `updatedAt` decide el ganador en LWW.
- **`localStorage` / `sessionStorage` prohibidos** (lint). Todo persiste en Dexie. La
  excepción es supabase-js, que guarda su propia credencial.
- **La UI nunca importa Dexie ni Supabase.** Recibe casos de uso por contexto de React.
  La reactividad llega por el puerto `Watchable`, no por `liveQuery` directo.
- **Los modelos de dominio no llevan `updatedAt`/`deletedAt`.** Eso es de los `*Record`
  de Dexie; los mappers traducen (p. ej. `archivedAt: string|null` → `isArchived: boolean`).
- **El outbox lo escribe el adaptador Dexie**, no el caso de uso.
- `LocalStore.transact` es obligatorio para escrituras multi-tabla (iniciar sesión escribe
  workout + ejercicios + series + outbox y debe ser atómico).
- **Zustand solo para estado de interfaz.** El estado de la sesión de entrenamiento vive
  en Dexie y llega por `watchActive()`, porque debe sobrevivir al cierre de la app.
- El temporizador de descanso usa un timestamp objetivo, nunca `setInterval` como fuente
  de verdad (los timers se estrangulan en segundo plano).
- Nunca `supabase.auth.getUser()` (va a la red y cuelga el arranque offline); `getSession()`.
- Migraciones de Postgres: **solo aditivas**, versionadas en el repo, nunca escritas en el
  dashboard.
- Sin React Query/SWR, sin librería de formularios, fechas o componentes. Cada dependencia
  nueva se justifica (`docs/07 §10`).

### Testing

La prueba que valida la arquitectura: la suite de casos de uso se escribe una vez contra
`makeMemoryStore()` y corre **sin cambios** contra `makeDexieStore()` vía `describe.each`.
Si un test necesita ramificar entre implementaciones, el puerto está mal diseñado — se
corrige el puerto, no el test.

Vitest con jsdom y `globals: true`; setup en `src/testing/setup.ts`; los tests van junto al
código como `*.spec.ts(x)` bajo `src/`. `fake-indexeddb` para el adaptador Dexie. Fábricas
de datos en `src/testing/factories.ts`, sin librerías de fixtures. No se testean estilos,
copy ni mappers triviales.

## Convenciones

- **Código y nombres técnicos en inglés; UI, documentación y códigos de `DomainError` en
  español.** Los comentarios del repo están en español.
- Archivos de lógica en camelCase (`startWorkout.ts`), componentes en PascalCase,
  fábricas `makeX` / `makeXAdapter`, registros Dexie con sufijo `Record`.
- **Sufijo de unidad obligatorio en los campos**: `weightKg`, `restSeconds`, `remainingMs`.
  No existe `weight` a secas — es la causa raíz del bug de convertir dos veces.
- Branded types para todos los ids (`ExerciseId`, `WorkoutId`, …).
- Exportaciones nombradas; `export default` solo si el router lo exige.
- Commits: Conventional Commits en inglés e imperativo, ámbitos `domain|ports|app|dexie|
  supabase|sync|session|routines|catalog|progress|ui|pwa|auth|docs|deps`. El commit que
  cierra un bloque del plan lo indica en el cuerpo: `Cierra C22 del plan de implementación.`
  `main` protegida; trabajo en `feat/`, `fix/`, `chore/`; squash al integrar.

## UI

Paleta tomada de los colores de disco de competencia (25 kg rojo, 20 azul, 15 amarillo,
10 verde…), definida en `src/ui/theme/tokens.css`. Fuentes autoalojadas (Archivo, IBM Plex
Sans/Mono) vía `@fontsource`. El elemento firma es la barra de discos. `/dev/tokens` renderiza
la escala tipográfica y la paleta. Contexto de uso: teléfono, una mano, entre series — la
respuesta al toque debe verse en menos de 100 ms y nada puede exigir red durante una sesión.
