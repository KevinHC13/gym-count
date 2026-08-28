# SETUP — Configuración inicial del proyecto

Documento de handoff para Claude Code. Cubre los commits C1, C2 y C3 del
[plan de implementación](./docs/06-plan-de-implementacion.md).

**Estado de partida:** el proyecto ya fue inicializado con
`npm create vite@latest -- --template react-ts` y se corrió `npm install`. No vuelvas
a ejecutar el andamiaje.

**Objetivo:** dejar el repositorio con las dependencias, la configuración, la
estructura de carpetas, el tema visual y la PWA funcionando, con `npm run check` en
verde. No implementes lógica de negocio: eso empieza en C4.

---

## Reglas que no debes romper

1. **No agregues dependencias** fuera de las listadas en la sección 1. La lista del
   [documento 07 §10](./docs/07-convenciones.md) es cerrada y cada ausencia es
   deliberada: sin React Query, sin librería de formularios, sin librería de fechas,
   sin librería de componentes, sin Sentry.
2. **No instales shadcn/ui, Tailwind ni ningún sistema de componentes.** El sistema
   visual está definido en el [documento 05](./docs/05-diseno-y-ui.md) y se construye
   a mano con CSS plano y variables.
3. **No escribas lógica de dominio, casos de uso ni adaptadores.** Las carpetas quedan
   creadas y vacías.
4. **Usa exactamente el contenido de archivo que aparece abajo.** Donde el documento
   da código completo, cópialo tal cual. No lo "mejores" ni lo reorganices.
5. Si un comando falla, para y reporta el error. No improvises una alternativa.

---

## 1. Dependencias

### 1.1 Producción

```bash
npm i react-router dexie dexie-react-hooks @supabase/supabase-js zustand uuid lucide-react recharts
npm i @fontsource-variable/archivo @fontsource/ibm-plex-sans @fontsource/ibm-plex-mono
```

Si `@fontsource-variable/archivo` no está disponible en el registro, instala
`@fontsource/archivo` con los pesos 400 y 500, y en `base.css` elimina la línea
`font-stretch: 112%` de la clase `.num`. Reporta el cambio.

### 1.2 Desarrollo

```bash
npm i -D vitest @vitest/coverage-v8 jsdom
npm i -D @testing-library/react @testing-library/user-event @testing-library/jest-dom
npm i -D fake-indexeddb
npm i -D eslint-plugin-boundaries
npm i -D prettier eslint-config-prettier
npm i -D vite-plugin-pwa
```

### 1.3 Verificación de lo que ya trajo el template

El template de Vite normalmente incluye `typescript-eslint`, `globals`, `@eslint/js`,
`eslint-plugin-react-hooks` y `eslint-plugin-react-refresh`. Revisa `package.json` y
solo instala los que falten:

```bash
npm i -D globals typescript-eslint @eslint/js eslint-plugin-react-hooks eslint-plugin-react-refresh
```

### 1.4 Playwright

```bash
npm i -D @playwright/test
npx playwright install chromium
```

No configures pruebas de extremo a extremo todavía. Solo queda instalado para C32.

---

## 2. TypeScript

Reemplaza el contenido completo de `tsconfig.app.json`:

```jsonc
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "bundler",
    "jsx": "react-jsx",
    "useDefineForClassFields": true,
    "skipLibCheck": true,
    "allowImportingTsExtensions": true,
    "moduleDetection": "force",
    "noEmit": true,
    "verbatimModuleSyntax": true,
    "isolatedModules": true,

    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "noImplicitOverride": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true,

    "baseUrl": ".",
    "paths": { "@/*": ["./src/*"] },
    "types": ["vitest/globals", "@testing-library/jest-dom"]
  },
  "include": ["src"]
}
```

`noUncheckedIndexedAccess` y `exactOptionalPropertyTypes` van a generar fricción desde
C4. Es intencional: casi todo el código de esta app indexa arreglos de series y mapas
de ejercicios.

Deja `tsconfig.node.json` y `tsconfig.json` como los generó el template.

---

## 3. Vite

Reemplaza `vite.config.ts` completo:

```ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Registro de entrenamientos',
        short_name: 'Entrenos',
        description: 'Registro de entrenamientos de fuerza, funciona sin conexión',
        lang: 'es-MX',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#17181A',
        theme_color: '#17181A',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: '/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        navigateFallback: '/index.html',
        globPatterns: ['**/*.{js,css,html,woff2,png,svg}'],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.hostname.endsWith('.supabase.co'),
            handler: 'NetworkOnly',
          },
        ],
      },
      devOptions: { enabled: true, type: 'module' },
    }),
  ],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/testing/setup.ts'],
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
  },
});
```

`NetworkOnly` para todo el dominio de Supabase, sin excepción. Un token o una
respuesta de auth servida desde caché produce errores imposibles de depurar. Ver
[documento 03 §6.3](./docs/03-sincronizacion-y-auth.md).

---

## 4. ESLint

Reemplaza `eslint.config.js` completo:

```js
import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import boundaries from 'eslint-plugin-boundaries';
import prettier from 'eslint-config-prettier';

export default tseslint.config(
  { ignores: ['dist', 'dev-dist', 'coverage', 'playwright-report', 'test-results'] },

  {
    extends: [js.configs.recommended, ...tseslint.configs.recommendedTypeChecked],
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser,
      parserOptions: {
        project: ['./tsconfig.app.json', './tsconfig.node.json'],
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
      boundaries,
    },
    settings: {
      'boundaries/include': ['src/**/*'],
      'boundaries/elements': [
        { type: 'container', pattern: 'src/app/container.ts', mode: 'file' },
        { type: 'domain', pattern: 'src/domain/**' },
        { type: 'ports', pattern: 'src/ports/**' },
        { type: 'app', pattern: 'src/app/**' },
        { type: 'adapters', pattern: 'src/adapters/**' },
        { type: 'ui', pattern: 'src/ui/**' },
        { type: 'seed', pattern: 'src/seed/**' },
        { type: 'testing', pattern: 'src/testing/**' },
      ],
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',

      'boundaries/element-types': [
        'error',
        {
          default: 'disallow',
          rules: [
            { from: 'container', allow: ['*'] },
            { from: 'domain', allow: ['domain'] },
            { from: 'ports', allow: ['ports', 'domain'] },
            { from: 'app', allow: ['app', 'ports', 'domain'] },
            { from: 'adapters', allow: ['adapters', 'ports', 'domain', 'seed'] },
            { from: 'ui', allow: ['ui', 'app', 'ports', 'domain'] },
            { from: 'testing', allow: ['*'] },
          ],
        },
      ],

      'no-restricted-globals': [
        'error',
        { name: 'localStorage', message: 'Usa Dexie. Ver documento 03 §1.7.' },
        { name: 'sessionStorage', message: 'Usa Dexie. Ver documento 03 §1.7.' },
      ],
    },
  },

  {
    files: ['src/domain/**/*.ts', 'src/app/**/*.ts', 'src/ui/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "NewExpression[callee.name='Date'][arguments.length=0]",
          message: 'Inyecta el puerto Clock. Ver documento 02 §5.5.',
        },
        {
          selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']",
          message: 'Inyecta el puerto Clock. Ver documento 02 §5.5.',
        },
        {
          selector: "CallExpression[callee.property.name='randomUUID']",
          message: 'Inyecta el puerto Ids. Ver documento 02 §5.5.',
        },
      ],
    },
  },

  {
    files: ['src/ui/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['dexie', 'dexie-react-hooks', '**/adapters/dexie/**'],
              message: 'La UI no conoce Dexie. Usa un caso de uso.',
            },
            {
              group: ['@supabase/*', '**/adapters/supabase/**'],
              message: 'La UI no conoce Supabase.',
            },
          ],
        },
      ],
    },
  },

  {
    files: ['src/**/*.{test,spec}.{ts,tsx}', 'src/testing/**/*.ts'],
    rules: {
      '@typescript-eslint/no-non-null-assertion': 'off',
      'no-restricted-syntax': 'off',
    },
  },

  prettier,
);
```

`prettier` va al final para que desactive las reglas de formato de todo lo anterior.

---

## 5. Prettier

Crea `.prettierrc`:

```json
{
  "singleQuote": true,
  "semi": true,
  "printWidth": 100,
  "trailingComma": "all",
  "arrowParens": "always"
}
```

Crea `.prettierignore`:

```
dist
dev-dist
coverage
playwright-report
test-results
package-lock.json
```

---

## 6. Scripts

Reemplaza el bloque `scripts` de `package.json`:

```jsonc
{
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "preview": "vite preview",
    "lint": "eslint .",
    "format": "prettier --write \"src/**/*.{ts,tsx,css}\"",
    "typecheck": "tsc --noEmit -p tsconfig.app.json",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:e2e": "playwright test",
    "check": "npm run typecheck && npm run lint && npm run test"
  }
}
```

`npm run check` es lo que hay que correr antes de cada commit y lo que correrá el CI.

---

## 7. Estructura de carpetas

```bash
mkdir -p src/domain/models src/domain/rules \
         src/ports \
         src/app/usecases src/app/sync \
         src/adapters/dexie/repos src/adapters/supabase src/adapters/browser src/adapters/memory \
         src/ui/routes/dev src/ui/components src/ui/hooks src/ui/theme \
         src/seed \
         src/testing
find src -type d -empty -exec touch {}/.gitkeep \;
```

Elimina el boilerplate del template:

```bash
rm -f src/App.tsx src/App.css src/index.css src/assets/react.svg
rmdir src/assets 2>/dev/null || true
```

Las reglas de dependencia entre estas carpetas están en el
[documento 02 §2.1](./docs/02-arquitectura.md) y las hace cumplir el linter.

---

## 8. Setup de tests

Crea `src/testing/setup.ts`:

```ts
import '@testing-library/jest-dom/vitest';
```

Crea `src/testing/smoke.spec.ts` para verificar que la suite corre:

```ts
import { describe, expect, it } from 'vitest';

describe('setup', () => {
  it('ejecuta la suite de pruebas', () => {
    expect(true).toBe(true);
  });
});
```

Este archivo se elimina en C5, cuando existan pruebas reales.

---

## 9. Tema visual

Los valores vienen del [documento 05 §2](./docs/05-diseno-y-ui.md). No los cambies.

### 9.1 `src/ui/theme/fonts.css`

```css
@import '@fontsource-variable/archivo/index.css';
@import '@fontsource/ibm-plex-sans/400.css';
@import '@fontsource/ibm-plex-sans/500.css';
@import '@fontsource/ibm-plex-mono/400.css';
```

Las fuentes se sirven desde el bundle, nunca desde Google Fonts: la app tiene que
verse igual en el primer arranque offline después de instalarse.

### 9.2 `src/ui/theme/tokens.css`

```css
:root {
  --canvas: #17181a;
  --surface: #1e2023;
  --surface-raised: #262a2d;
  --hairline: rgba(232, 228, 217, 0.1);
  --hairline-firm: rgba(232, 228, 217, 0.18);

  --chalk: #e8e4d9;
  --iron: #9a9c94;
  --iron-dim: #6a6c66;

  --plate-25: #c8322c;
  --plate-20: #1f5fbf;
  --plate-15: #e0a81c;
  --plate-10: #3c8c46;
  --plate-5: #e8e4d9;
  --plate-2-5: #2b2c29;
  --plate-1-25: #9a9c94;

  --record: #c8322c;
  --timer: #1f5fbf;
  --danger: #c8322c;
  --ok: #3c8c46;

  --font-display: 'Archivo Variable', 'Archivo', system-ui, sans-serif;
  --font-body: 'IBM Plex Sans', system-ui, sans-serif;
  --font-data: 'IBM Plex Mono', ui-monospace, monospace;

  --unit: 4px;
  --gutter: 20px;
  --row-gap: 24px;
  --radius-control: 8px;
  --radius-sheet: 20px;
  --touch-min: 48px;
}
```

### 9.3 `src/ui/theme/base.css`

```css
*,
*::before,
*::after {
  box-sizing: border-box;
}

html {
  color-scheme: dark;
}

body {
  margin: 0;
  background: var(--canvas);
  color: var(--chalk);
  font-family: var(--font-body);
  font-size: 15px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
  overscroll-behavior-y: none;
}

.num {
  font-family: var(--font-display);
  font-variant-numeric: tabular-nums;
  font-weight: 500;
  letter-spacing: -0.02em;
  font-stretch: 112%;
}

.unit {
  font-family: var(--font-data);
  font-size: 11px;
  letter-spacing: 0.04em;
  color: var(--iron);
}

.hairline {
  border: 0;
  border-top: 1px solid var(--hairline);
  margin: 0;
}

button,
input,
select {
  font: inherit;
  color: inherit;
}

button {
  min-height: var(--touch-min);
  min-width: var(--touch-min);
  background: none;
  border: 0;
  cursor: pointer;
}

:focus-visible {
  outline: 2px solid var(--chalk);
  outline-offset: 2px;
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}
```

---

## 10. Entrada y router

### 10.1 `src/main.tsx`

```tsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './ui/theme/fonts.css';
import './ui/theme/tokens.css';
import './ui/theme/base.css';
import { Router } from './ui/Router';

const root = document.getElementById('root');
if (!root) throw new Error('No se encontró #root');

createRoot(root).render(
  <StrictMode>
    <Router />
  </StrictMode>,
);
```

El orden de los tres CSS importa: fuentes, tokens, base.

### 10.2 `src/ui/Router.tsx`

Router provisional. Las rutas reales del
[documento 05 §4](./docs/05-diseno-y-ui.md) entran en C18.

```tsx
import { createBrowserRouter, RouterProvider } from 'react-router';
import { UpdatePrompt } from './components/UpdatePrompt';
import { TokensPage } from './routes/dev/TokensPage';

const Placeholder = ({ name }: { name: string }) => (
  <main style={{ padding: 'var(--gutter)' }}>
    <h1 className="num" style={{ fontSize: 24, margin: 0 }}>
      {name}
    </h1>
  </main>
);

const router = createBrowserRouter([
  { path: '/', element: <Placeholder name="Hoy" /> },
  { path: '/dev/tokens', element: <TokensPage /> },
]);

export const Router = () => (
  <>
    <RouterProvider router={router} />
    <UpdatePrompt />
  </>
);
```

### 10.3 `src/ui/components/UpdatePrompt.tsx`

```tsx
import { useRegisterSW } from 'virtual:pwa-register/react';

export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!needRefresh) return null;

  return (
    <div
      role="status"
      style={{
        position: 'fixed',
        bottom: 'calc(env(safe-area-inset-bottom) + 16px)',
        left: 'var(--gutter)',
        right: 'var(--gutter)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        padding: '12px 16px',
        background: 'var(--surface-raised)',
        border: `1px solid var(--hairline-firm)`,
        borderRadius: 'var(--radius-control)',
        fontSize: 15,
      }}
    >
      Hay una versión nueva
      <button
        onClick={() => void updateServiceWorker(true)}
        style={{
          padding: '0 16px',
          border: `1px solid var(--hairline-firm)`,
          borderRadius: 'var(--radius-control)',
          fontWeight: 500,
        }}
      >
        Recargar
      </button>
    </div>
  );
}
```

**Pendiente de C30:** posponer este aviso mientras haya una sesión con
`status = 'in_progress'`. Deja este comentario en el archivo:

```tsx
// TODO(C30): no mostrar durante una sesión activa. Ver documento 03 §6.3.
```

### 10.4 `src/vite-env.d.ts`

```ts
/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/react" />
```

---

## 11. Página de tokens

`src/ui/routes/dev/TokensPage.tsx`. Es la referencia visual para C21 y sirve para
verificar que las fuentes cargan desde el bundle. Usa este código.

```tsx
const TYPE_SCALE = [
  { rol: 'Número de sesión', px: 56, cls: 'num', muestra: '102.5' },
  { rol: 'Número secundario', px: 32, cls: 'num', muestra: '47.5' },
  { rol: 'Título de pantalla', px: 24, cls: 'num', muestra: 'Press de banca' },
  { rol: 'Nombre de ejercicio', px: 17, cls: '', muestra: 'Remo con mancuerna' },
  { rol: 'Cuerpo', px: 15, cls: '', muestra: 'Completaste el rango' },
  { rol: 'Etiqueta y referencia', px: 13, cls: '', muestra: '← 42.5 kg × 8' },
  { rol: 'Unidad y dato mono', px: 11, cls: 'unit', muestra: 'KG · 1:47' },
] as const;

const PLATES = [
  { kg: '25', token: '--plate-25', hex: '#C8322C' },
  { kg: '20', token: '--plate-20', hex: '#1F5FBF' },
  { kg: '15', token: '--plate-15', hex: '#E0A81C' },
  { kg: '10', token: '--plate-10', hex: '#3C8C46' },
  { kg: '5', token: '--plate-5', hex: '#E8E4D9' },
  { kg: '2.5', token: '--plate-2-5', hex: '#2B2C29' },
  { kg: '1.25', token: '--plate-1-25', hex: '#9A9C94' },
] as const;

const SURFACES = [
  { nombre: 'canvas', token: '--canvas', hex: '#17181A' },
  { nombre: 'surface', token: '--surface', hex: '#1E2023' },
  { nombre: 'surface-raised', token: '--surface-raised', hex: '#262A2D' },
] as const;

const TEXTOS = [
  { nombre: 'chalk', token: '--chalk', hex: '#E8E4D9', contraste: '13.2:1' },
  { nombre: 'iron', token: '--iron', hex: '#9A9C94', contraste: '5.1:1' },
  { nombre: 'iron-dim', token: '--iron-dim', hex: '#6A6C66', contraste: '2.6:1' },
] as const;

const Section = ({ titulo, children }: { titulo: string; children: React.ReactNode }) => (
  <section style={{ marginBottom: 'calc(var(--row-gap) * 2)' }}>
    <h2 className="unit" style={{ margin: '0 0 12px' }}>
      {titulo}
    </h2>
    {children}
  </section>
);

export function TokensPage() {
  return (
    <main style={{ padding: 'var(--gutter)', maxWidth: 560, margin: '0 auto' }}>
      <h1 className="num" style={{ fontSize: 24, margin: '0 0 var(--row-gap)' }}>
        Tokens
      </h1>

      <Section titulo="Escala tipográfica">
        {TYPE_SCALE.map((t) => (
          <div key={t.rol} style={{ padding: '12px 0', borderTop: '1px solid var(--hairline)' }}>
            <div style={{ fontSize: 13, color: 'var(--iron)' }}>
              {t.rol} · {t.px}px
            </div>
            <div className={t.cls} style={{ fontSize: t.px, lineHeight: 1.1 }}>
              {t.muestra}
            </div>
          </div>
        ))}
      </Section>

      <Section titulo="Número con unidad">
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <span className="num" style={{ fontSize: 56 }}>
            102.5
          </span>
          <span className="unit">kg</span>
          <span className="num" style={{ fontSize: 56, marginLeft: 16 }}>
            ×
          </span>
          <span className="num" style={{ fontSize: 56 }}>
            8
          </span>
        </div>
        <p style={{ fontSize: 13, color: 'var(--iron)', margin: '8px 0 0' }}>
          Los dígitos deben ser tabulares: 111.1 y 888.8 ocupan lo mismo.
        </p>
        <div className="num" style={{ fontSize: 32 }}>
          111.1
        </div>
        <div className="num" style={{ fontSize: 32 }}>
          888.8
        </div>
      </Section>

      <Section titulo="Discos">
        {PLATES.map((p) => (
          <div
            key={p.kg}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              padding: '8px 0',
              borderTop: '1px solid var(--hairline)',
            }}
          >
            <span
              style={{
                width: 40,
                height: 24,
                background: `var(${p.token})`,
                borderRadius: 2,
                flexShrink: 0,
              }}
            />
            <span className="num" style={{ fontSize: 17, minWidth: 56 }}>
              {p.kg} kg
            </span>
            <span className="unit">{p.hex}</span>
          </div>
        ))}
      </Section>

      <Section titulo="Barra de discos">
        <div style={{ fontSize: 13, color: 'var(--iron)', marginBottom: 6 }}>
          102.5 kg con barra de 20: 25 · 20 · 15 · 2.5 por lado
        </div>
        <div style={{ display: 'flex', gap: 1, height: 6 }}>
          <span style={{ flex: 25, background: 'var(--plate-25)' }} />
          <span style={{ flex: 20, background: 'var(--plate-20)' }} />
          <span style={{ flex: 15, background: 'var(--plate-15)' }} />
          <span style={{ flex: 2.5, background: 'var(--plate-2-5)' }} />
        </div>
      </Section>

      <Section titulo="Superficies">
        {SURFACES.map((s) => (
          <div
            key={s.nombre}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              padding: 12,
              background: `var(${s.token})`,
              border: '1px solid var(--hairline)',
              marginBottom: 4,
            }}
          >
            <span style={{ fontSize: 15, flex: 1 }}>{s.nombre}</span>
            <span className="unit">{s.hex}</span>
          </div>
        ))}
      </Section>

      <Section titulo="Texto y contraste sobre canvas">
        {TEXTOS.map((t) => (
          <div
            key={t.nombre}
            style={{
              display: 'flex',
              alignItems: 'baseline',
              gap: 12,
              padding: '8px 0',
              borderTop: '1px solid var(--hairline)',
            }}
          >
            <span style={{ color: `var(${t.token})`, fontSize: 15, flex: 1 }}>
              {t.nombre} — texto de muestra
            </span>
            <span className="unit">{t.contraste}</span>
          </div>
        ))}
      </Section>

      <Section titulo="Estado">
        <div style={{ display: 'flex', gap: 16, alignItems: 'baseline' }}>
          <span style={{ color: 'var(--record)', fontSize: 13 }}>↑ récord</span>
          <span style={{ color: 'var(--timer)', fontSize: 13 }}>descanso 1:47</span>
          <span style={{ color: 'var(--ok)', fontSize: 13 }}>sincronizado</span>
          <span style={{ color: 'var(--iron)', fontSize: 13 }}>sin conexión</span>
        </div>
      </Section>

      <Section titulo="Serie activa (inversión)">
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            gap: 12,
            padding: '12px 16px',
            background: 'var(--chalk)',
            color: 'var(--canvas)',
            borderLeft: '3px solid var(--canvas)',
          }}
        >
          <span style={{ fontSize: 13 }}>2</span>
          <span className="num" style={{ fontSize: 56 }}>
            42.5
          </span>
          <span className="unit" style={{ color: 'var(--canvas)' }}>
            kg
          </span>
        </div>
        <p style={{ fontSize: 13, color: 'var(--iron)', margin: '8px 0 0' }}>
          Única superficie clara de la app. Ver documento 05 §1.4.
        </p>
      </Section>
    </main>
  );
}
```

---

## 12. `index.html`

Dentro de `<head>`, reemplaza el bloque de meta y título:

```html
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<meta name="theme-color" content="#17181A" />
<meta name="apple-mobile-web-app-capable" content="yes" />
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
<title>Registro de entrenamientos</title>
```

Y en `<html>`, ajusta el idioma:

```html
<html lang="es-MX">
```

`viewport-fit=cover` es requisito para que `env(safe-area-inset-bottom)` funcione en
la barra del temporizador. Sin eso, el botón de completar serie queda debajo de la
barra de gestos del iPhone.

---

## 13. Iconos

Se necesitan tres archivos en `public/`:

| Archivo | Tamaño | Requisito |
|---|---|---|
| `icon-192.png` | 192×192 | — |
| `icon-512.png` | 512×512 | — |
| `icon-maskable-512.png` | 512×512 | contenido dentro del 80% central |

**No los generes con una librería ni descargues nada.** Si no existen, créalos como
marcadores de posición sólidos en `--canvas` con un glifo simple y reporta que faltan
los definitivos. El manifest ya los referencia y Lighthouse fallará sin ellos.

---

## 14. Git

Verifica que `.gitignore` incluya:

```
node_modules
dist
dev-dist
coverage
playwright-report
test-results
.env
.env.local
*.local
```

`dev-dist` es la salida del service worker en desarrollo y no debe versionarse.

Commits sugeridos, en Conventional Commits según el
[documento 07 §6](./docs/07-convenciones.md):

```
chore(setup): configure typescript, eslint boundaries and prettier

Cierra C1 del plan de implementación.
```

```
feat(ui): add design tokens, fonts and tokens reference page

Cierra C2 del plan de implementación.
```

```
feat(pwa): add manifest, service worker and update prompt

Cierra C3 del plan de implementación.
```

---

## 15. Verificación

Corre en este orden y no continúes si algo falla.

### 15.1 Cadena completa

```bash
npm run check
```

Los tres pasos (typecheck, lint, test) deben pasar sin errores ni advertencias.

### 15.2 Las reglas de capas funcionan de verdad

Esta es la verificación más importante de C1. Es el único guardián automático de la
arquitectura, y si está mal configurado no lo notarás hasta que sea tarde.

```bash
cat > src/domain/models/_probe.ts <<'EOF'
import { createClient } from '@supabase/supabase-js';
export const x = createClient;
EOF

cat > src/ui/_probe2.ts <<'EOF'
import Dexie from 'dexie';
export const y = Dexie;
EOF

npm run lint
```

Se esperan **dos errores**: uno de `boundaries/element-types` en `_probe.ts` y uno de
`no-restricted-imports` en `_probe2.ts`. Luego:

```bash
rm src/domain/models/_probe.ts src/ui/_probe2.ts
npm run lint
```

Si el primer `npm run lint` pasa limpio, `boundaries/elements` está mal configurado.
Para y repórtalo.

### 15.3 Prohibición de `Date` y `randomUUID`

```bash
cat > src/app/_probe3.ts <<'EOF'
export const t = Date.now();
EOF

npm run lint    # debe fallar con el mensaje del puerto Clock
rm src/app/_probe3.ts
```

### 15.4 Fuentes desde el bundle

```bash
npm run dev
```

Abre `http://localhost:5173/dev/tokens`. En DevTools, pestaña Network, filtro `Font`:

- Todas las peticiones deben ser locales.
- **Ninguna** a `fonts.gstatic.com` ni `fonts.googleapis.com`.
- Los números de `102.5` y `888.8` deben ocupar el mismo ancho.

### 15.5 PWA

```bash
npm run build && npm run preview
```

En Chrome DevTools:

- Application → Manifest: sin advertencias, tres iconos listados.
- Application → Service Workers: uno activo.
- Lighthouse, categoría Progressive Web App: instalable.

---

## 16. Qué reportar al terminar

1. Salida de `npm run check`.
2. Confirmación de que las tres pruebas de la sección 15.2 y 15.3 fallaron como se
   esperaba y luego pasaron limpio.
3. Versiones instaladas de Vite, React, TypeScript, ESLint y Dexie.
4. Si los iconos quedaron como marcadores de posición.
5. Cualquier desviación del documento, con su motivo.

No sigas a C4. La fase de dominio se planea aparte.
