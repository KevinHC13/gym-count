# 07 — Convenciones

## 1. TypeScript

`strict: true` más:

```jsonc
{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "noImplicitOverride": true,
    "verbatimModuleSyntax": true,
    "target": "ES2022",
    "moduleResolution": "bundler",
    "paths": { "@/*": ["./src/*"] }
  }
}
```

`noUncheckedIndexedAccess` importa aquí: casi todo el código indexa arreglos de series
y mapas de ejercicios, y sin esta bandera se cuelan `undefined` silenciosos.

Reglas:

- **Nada de `any`.** Si hace falta un escape, `unknown` más un type guard.
- **Nada de aserciones `as`** salvo en los mappers de adaptadores (donde el string del
  registro se convierte a branded type) y en los tests.
- `interface` para formas de objeto, `type` para uniones y utilidades.
- Uniones discriminadas en lugar de banderas booleanas: `AuthFailure`, `SyncState`,
  `PushOutcome` ya siguen ese patrón.
- Exportaciones nombradas. Un `export default` solo en componentes de ruta que
  requiera el router.

## 2. Nombres

| Cosa | Convención | Ejemplo |
|---|---|---|
| Archivos de lógica | camelCase | `startWorkout.ts`, `plateBreakdown.ts` |
| Componentes | PascalCase | `SetRow.tsx`, `RestTimer.tsx` |
| Tipos y modelos | PascalCase | `LoggedSet`, `SyncState` |
| Fábricas de casos de uso | `makeX` | `makeStartWorkout` |
| Fábricas de adaptadores | `makeXAdapter` o `makeX` | `makeDexieStore` |
| Booleanos | `is`, `has`, `can` | `isCompleted`, `hasHistory` |
| Campos con unidad | sufijo de unidad | `weightKg`, `restSeconds`, `remainingMs` |
| Registros de Dexie | sufijo `Record` | `ExerciseRecord` |

**El sufijo de unidad no es opcional.** `weight` sin sufijo es la causa raíz del bug
de convertir dos veces. Igual con `ms` contra `seconds`.

Idioma: **código y nombres técnicos en inglés, texto de interfaz y documentación en
español.** Los códigos de `DomainError` van en español porque son parte del
vocabulario del producto, no de la implementación.

## 3. Reglas de capas

```js
// eslint.config.js
{
  plugins: { boundaries },
  settings: {
    'boundaries/elements': [
      { type: 'domain',    pattern: 'src/domain/*' },
      { type: 'ports',     pattern: 'src/ports/*' },
      { type: 'app',       pattern: 'src/app/*' },
      { type: 'adapters',  pattern: 'src/adapters/*' },
      { type: 'ui',        pattern: 'src/ui/*' },
      { type: 'container', pattern: 'src/app/container.ts', mode: 'file' },
      { type: 'seed',      pattern: 'src/seed/*' },
    ],
  },
  rules: {
    'boundaries/element-types': ['error', {
      default: 'disallow',
      rules: [
        { from: 'domain',    allow: ['domain'] },
        { from: 'ports',     allow: ['ports', 'domain'] },
        { from: 'app',       allow: ['app', 'ports', 'domain'] },
        { from: 'adapters',  allow: ['adapters', 'ports', 'domain', 'seed'] },
        { from: 'ui',        allow: ['ui', 'app', 'ports', 'domain'] },
        { from: 'container', allow: ['*'] },
      ],
    }],
  },
}
```

Reglas adicionales con `no-restricted-imports`:

```js
{
  patterns: [
    { group: ['dexie', '**/adapters/dexie/**'], message: 'La UI no conoce Dexie. Usa un caso de uso.' },
    { group: ['@supabase/*', '**/adapters/supabase/**'], message: 'La UI no conoce Supabase.' },
  ],
}
```

Aplicadas con `files: ['src/ui/**']`.

## 4. Prohibiciones vigiladas

Las siguientes se bloquean con lint o revisión, y cada una tiene su razón en los
documentos anteriores:

| Prohibición | Dónde | Documento |
|---|---|---|
| `new Date()` o `Date.now()` fuera de `adapters/browser/clock.ts` | todo `src` | 02 §5.5 |
| `crypto.randomUUID()` fuera de `adapters/browser/ids.ts` | todo `src` | 02 §5.5 |
| `localStorage` o `sessionStorage` | todo `src` | 03 §1.7 |
| `setInterval` para el temporizador | `app`, `ui` | 05 §3.4 |
| Trigger de `updated_at` en Postgres | migraciones | 01 §2 |
| `supabase.auth.getUser()` | todo `src` | 03 §1.2 |
| Migración destructiva de columnas | migraciones | 03 §6.2 |

## 5. Testing

### 5.1 Pirámide

| Nivel | Herramienta | Qué cubre | Cuántos |
|---|---|---|---|
| Reglas de dominio | Vitest | Fórmulas, snapshot, progresión, discos | Muchos, exhaustivos |
| Casos de uso | Vitest + store en memoria | Reglas de negocio, transacciones, errores | Uno por caso de uso, con sus ramas |
| Adaptador Dexie | Vitest + `fake-indexeddb` | Índices, outbox, transacciones anidadas | Los suficientes |
| Motor de sync | Vitest + gateway falso | Convergencia, conflictos, fallos | Todas las ramas de la tabla de fallos |
| Componentes | Testing Library | `SetRow`, `NumberField`, `RestTimer` | Solo los tres críticos |
| Extremo a extremo | Playwright | Un solo flujo: sesión completa offline | Uno |

### 5.2 La prueba que valida la arquitectura

La suite de casos de uso se escribe una vez contra `makeMemoryStore` y se ejecuta
**sin modificaciones** contra `makeDexieStore`:

```ts
// app/usecases/__tests__/session.spec.ts
describe.each([
  ['memoria', () => makeMemoryStore()],
  ['dexie',   () => makeDexieStore(openTestDb(), 'u1', fixedClock, seqIds)],
])('sesión (%s)', (_name, makeStore) => {
  // los mismos tests
});
```

Si un test necesita cambiar entre las dos implementaciones, el puerto está mal
diseñado. Se corrige el puerto, no el test.

### 5.3 Convergencia de sync

El test más valioso del proyecto:

```ts
it('dos dispositivos convergen tras escrituras cruzadas offline', async () => {
  const server = makeFakeServer();
  const a = makeDevice(server), b = makeDevice(server);

  await a.sync(); await b.sync();
  a.offline(); b.offline();

  await a.usecases.logSet({ /* ... */ });
  await b.usecases.createExercise({ /* ... */ });
  await b.usecases.logSet({ /* ... */ });

  a.online(); b.online();
  await a.sync(); await b.sync(); await a.sync();

  expect(await snapshot(a)).toEqual(await snapshot(b));
});
```

`snapshot` normaliza y ordena todas las tablas. Variantes obligatorias: misma fila
editada en ambos, borrado contra edición, dos sesiones activas, y filas con
`updated_at` idéntico.

### 5.4 Qué no se testea

Estilos, textos de copy, y capas de mapeo triviales. Un test que solo verifica que un
mapper copia campos no atrapa bugs; los atrapan los tests de caso de uso que pasan por
él.

### 5.5 Datos de prueba

`src/testing/factories.ts` con constructores parciales:

```ts
export const anExercise = (over?: Partial<Exercise>): Exercise => ({ /* ... */ ...over });
export const aLoggedSet = (over?: Partial<LoggedSet>): LoggedSet => ({ /* ... */ ...over });
export const aWeekOfTraining = (): Snapshot => { /* ... */ };
```

Sin librerías de fixtures. Funciones con valores por omisión alcanzan.

## 6. Git

Conventional Commits, en inglés, imperativo:

```
feat(session): add extra set during active workout
fix(sync): keep local row when outbox has pending op
refactor(dexie): extract outbox enqueue into own module
test(sync): add convergence test for concurrent edits
docs(04): clarify unilateral handling in tonnage
chore(deps): bump dexie to 4.0.9
```

Ámbitos: `domain`, `ports`, `app`, `dexie`, `supabase`, `sync`, `session`, `routines`,
`catalog`, `progress`, `ui`, `pwa`, `auth`, `docs`, `deps`.

Un commit del plan del documento 06 puede ser varios commits de git. La numeración
`C1..C32` va en el cuerpo del commit final de cada bloque:

```
feat(session): complete active workout screen

Cierra C22 del plan de implementación.
```

Ramas: `main` protegida, trabajo en `feat/`, `fix/`, `chore/`. Squash al integrar.

## 7. Entornos

| Entorno | Frontend | Supabase |
|---|---|---|
| Local | `vite dev` en `:5173` | Supabase CLI en Docker |
| Preview | Vercel por rama | Proyecto de staging |
| Producción | Vercel en `main` | Proyecto de producción |

```bash
# .env.local
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_ANON_KEY=...
```

Solo estas dos variables. La `anon key` es pública por diseño; la seguridad la da RLS.
**La `service_role key` no aparece en ningún archivo del repositorio.**

### 7.1 Supabase local en Windows

WSL2 más Docker Desktop. Si el arranque falla en el health check de `imgproxy` o de
analytics, se pueden desactivar esos servicios en `supabase/config.toml`: la app no usa
Storage ni Logflare.

### 7.2 Migraciones

```bash
supabase migration new add_exercises_load_type
supabase db reset          # local, recrea todo desde cero
supabase db push           # aplica a remoto
```

Las migraciones se versionan en `supabase/migrations` y se aplican a staging antes que
a producción, siempre. Ninguna migración se escribe a mano en el editor SQL del
dashboard: lo que no está en el repositorio no existe.

Regla de oro del documento 03: **solo aditivas**.

### 7.3 Semilla local

`supabase/seed.sql` crea dos usuarios de prueba con datos para desarrollo. No se aplica
en staging ni en producción.

## 8. Scripts

```jsonc
{
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "preview": "vite preview",
    "lint": "eslint .",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:e2e": "playwright test",
    "db:start": "supabase start",
    "db:reset": "supabase db reset",
    "db:push": "supabase db push",
    "check": "npm run typecheck && npm run lint && npm run test"
  }
}
```

`npm run check` es lo que corre el CI y lo que hay que correr antes de cada commit.

## 9. CI

GitHub Actions en cada push y pull request:

1. `npm ci`
2. `npm run check`
3. `npm run build`
4. `npm run test:e2e` solo en pull requests a `main`

Sin despliegue desde Actions: Vercel escucha el repositorio directamente.

## 10. Dependencias

Lista completa y deliberadamente corta:

| Paquete | Para qué |
|---|---|
| `react`, `react-dom` | — |
| `react-router` | Rutas |
| `dexie`, `dexie-react-hooks` | Almacén local |
| `@supabase/supabase-js` | Auth y gateway |
| `zustand` | Estado de interfaz únicamente |
| `uuid` (v7) | Generación de ids |
| `vite-plugin-pwa` | Service worker y manifest |
| `lucide-react` | Iconos |
| `recharts` | Gráficas |
| `tailwindcss`, `@tailwindcss/vite` | Utilidades de estilo; los tokens propios se le exponen con `@theme` |
| `clsx`, `tailwind-merge`, `class-variance-authority` | Lo que exige el código generado por shadcn (`cn`, variantes) |
| `tw-animate-css` | Animaciones de entrada y salida que usan los componentes de shadcn |
| `radix-ui` | Primitivas accesibles de `Progress` y `ToggleGroup` (foco, teclado, roles) |
| `vaul` | El cajón inferior: arrastre para cerrar, que es como se sale de una hoja en un teléfono |

Ausencias deliberadas:

- **Sin React Query ni SWR.** No hay red que cachear: los datos son locales y
  `Watchable` ya da reactividad.
- **Sin librería de formularios.** Los formularios de esta app tienen tres campos.
- **Sin librería de fechas.** `Intl.DateTimeFormat` y `Temporal` donde esté disponible
  cubren `weekKey` y el formateo.
- ~~**Sin librería de componentes.**~~ **Revisado (septiembre de 2026):** se adopta
  shadcn/ui sobre Tailwind v4. El argumento de pelear con sus defaults se resolvió al
  revés de lo previsto: los componentes se generan en el repo y se editan, y la paleta
  entra por `@theme` desde `tokens.css`, así que no hay defaults que pelear. Lo que se
  compra son los comportamientos que sí son difíciles de escribir a mano —foco atrapado,
  arrastre para cerrar, navegación por teclado de un grupo de selección—. La migración
  es incremental; ver documento 05 §1.2 para cómo conviven las dos capas de estilos.
- **Sin Sentry ni analítica.** Decisión D-14.

Cada dependencia nueva se justifica en el pull request. En una app offline, cada
kilobyte está en el bundle que se instala en el teléfono.

## 11. Rendimiento

Presupuestos, medidos en un teléfono de gama media:

| Métrica | Objetivo |
|---|---|
| Bundle inicial comprimido | menos de 250 kB |
| Arranque a interactivo, offline, ya instalada | menos de 1.5 s |
| Toque a respuesta visible al completar una serie | menos de 100 ms |
| `lastSessionOf` con 200 sesiones de historial | menos de 20 ms |
| Primer sync con 500 sesiones | menos de 30 s |

División de código por ruta para Progreso y Ajustes, que cargan `recharts` y las
utilidades de exportación. La sesión y el catálogo van en el bundle principal: son lo
que se abre en el gimnasio.
