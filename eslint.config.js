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
      // eslint-plugin-boundaries resuelve con eslint-import-resolver-node, que por
      // omisión no conoce .ts/.tsx ni el alias @/. Sin esto no clasifica destinos.
      'import/resolver': {
        node: { extensions: ['.ts', '.tsx', '.js', '.jsx', '.json'] },
      },
      'boundaries/include': ['src/**/*'],
      // container.ts es un archivo, no una carpeta: en v7 se clasifica con
      // 'boundaries/files', no como elemento.
      'boundaries/files': [{ category: 'container', pattern: 'src/app/container.ts' }],
      'boundaries/elements': [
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

      'boundaries/dependencies': [
        'error',
        {
          default: 'disallow',
          policies: [
            {
              from: { file: { categories: 'container' } },
              allow: { to: { element: { type: '*' } } },
            },
            {
              from: { element: { type: 'domain' } },
              allow: { to: { element: { type: 'domain' } } },
            },
            {
              from: { element: { type: 'ports' } },
              allow: { to: { element: { types: { anyOf: ['ports', 'domain'] } } } },
            },
            {
              from: { element: { type: 'app' } },
              allow: { to: { element: { types: { anyOf: ['app', 'ports', 'domain'] } } } },
            },
            {
              from: { element: { type: 'adapters' } },
              allow: {
                to: { element: { types: { anyOf: ['adapters', 'ports', 'domain', 'seed'] } } },
              },
            },
            {
              from: { element: { type: 'ui' } },
              allow: { to: { element: { types: { anyOf: ['ui', 'app', 'ports', 'domain'] } } } },
            },
            { from: { element: { type: 'testing' } }, allow: { to: { element: { type: '*' } } } },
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
    // boundaries/dependencies solo cubre dependencias entre elementos de src.
    // La prohibición de infraestructura externa se hace con no-restricted-imports.
    files: ['src/domain/**/*.ts', 'src/ports/**/*.ts', 'src/app/**/*.ts', 'src/seed/**/*.ts'],
    ignores: ['src/app/container.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['dexie', 'dexie-react-hooks', '**/adapters/**'],
              message: 'El dominio, los puertos y los casos de uso no conocen la infraestructura.',
            },
            {
              group: ['@supabase/*', '@supabase/**'],
              message: 'El dominio, los puertos y los casos de uso no conocen Supabase.',
            },
          ],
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
    // Los tests son el único lugar donde una capa alcanza a otra libremente: la suite
    // de casos de uso corre contra los adaptadores en memoria y contra Dexie sin
    // modificarse (documento 07 §5.2), y para eso tiene que poder importarlos.
    files: ['src/**/*.{test,spec}.{ts,tsx}', 'src/testing/**/*.ts'],
    rules: {
      '@typescript-eslint/no-non-null-assertion': 'off',
      'no-restricted-syntax': 'off',
      'no-restricted-imports': 'off',
      'boundaries/dependencies': 'off',
    },
  },

  prettier,
);
