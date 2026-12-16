// @ts-check
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';

// Module boundaries (ENGINEERING-STANDARDS §1, PHASE-1-PLAN "packages and layers"). Each rule names the
// structure it protects, so a violation explains itself.
const otherModuleRepositories = (own) =>
  ['identity', 'tenancy', 'staff', 'messaging', 'catalogue']
    .filter((module) => module !== own)
    .flatMap((module) => [`**/repositories/${module}/**`, `../${module}/**`]);

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/dev-dist/**',
      '**/.next/**',
      '**/node_modules/**',
      '**/coverage/**',
      '**/next-env.d.ts',
      '**/routeTree.gen.ts',
      'docs/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked.map((config) => ({
    ...config,
    files: ['**/*.{ts,tsx}'],
  })),
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-extraneous-class': ['error', { allowWithDecorator: true }],
    },
  },
  {
    // A module's repositories never import another module's repositories. Cross-module work goes through services.
    files: ['packages/db/src/repositories/identity/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: otherModuleRepositories('identity'),
              message: "Use the other module's service, not its repository (ENGINEERING §1).",
            },
          ],
        },
      ],
    },
  },
  {
    files: ['packages/db/src/repositories/tenancy/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: otherModuleRepositories('tenancy'),
              message: "Use the other module's service, not its repository (ENGINEERING §1).",
            },
          ],
        },
      ],
    },
  },
  {
    files: ['packages/db/src/repositories/staff/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: otherModuleRepositories('staff'),
              message: "Use the other module's service, not its repository (ENGINEERING §1).",
            },
          ],
        },
      ],
    },
  },
  {
    files: ['packages/db/src/repositories/catalogue/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: otherModuleRepositories('catalogue'),
              message: "Use the other module's service, not its repository (ENGINEERING §1).",
            },
          ],
        },
      ],
    },
  },
  {
    files: ['packages/db/src/repositories/messaging/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: otherModuleRepositories('messaging'),
              message: "Use the other module's service, not its repository (ENGINEERING §1).",
            },
          ],
        },
      ],
    },
  },
  {
    // Services hold business rules and depend on ports. They never touch Drizzle or the database package's values.
    files: ['apps/server/src/**/services/**/*.ts', 'apps/server/src/**/controllers/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['drizzle-orm', 'drizzle-orm/*'],
              message: 'Drizzle belongs in packages/db and database/adapters.',
            },
            {
              group: ['@lytronix/db'],
              allowTypeImports: true,
              message: 'Services use the database package only for types (ports and transactions).',
            },
            {
              group: ['**/database/adapters/**', '**/database/database.service'],
              message: 'Depend on the port, not the adapter (PHASE-1-PLAN §3).',
            },
          ],
        },
      ],
    },
  },
  {
    // Controllers stay thin: they never reach storage or messaging directly.
    files: ['apps/server/src/**/controllers/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/messaging/**'],
              message: 'Controllers call a service, which sends messages.',
            },
            { group: ['@lytronix/db'], message: 'Controllers never reach the database.' },
          ],
        },
      ],
    },
  },
  {
    files: ['**/*.{js,mjs,cjs}'],
    ...tseslint.configs.disableTypeChecked,
  },
  {
    // Phase 9 Slice 9.10: the load test's scripts run in k6, not Node, which gives each script these.
    files: ['deploy/load/k6/**/*.js'],
    languageOptions: {
      globals: {
        __ENV: 'readonly',
        __VU: 'readonly',
        __ITER: 'readonly',
        open: 'readonly',
        console: 'readonly',
      },
    },
  },
  {
    // CODING-CONVENTIONS.md §1: applications never import the database package except through the server; nor
    // do the packages they share.
    files: [
      'apps/dashboard/src/**/*.{ts,tsx}',
      'apps/operator/src/**/*.{ts,tsx}',
      'packages/ui/src/**/*.{ts,tsx}',
      'packages/api-client/src/**/*.ts',
    ],
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@lytronix/db', '@lytronix/db/*'],
              message:
                'Applications never import the database package directly (CODING-CONVENTIONS §1).',
            },
          ],
        },
      ],
    },
  },
  {
    // The owner, 2026-12-15 ("there is such character clipping issues in many places"): Android lays a line out a pixel
    // narrower than it measured it and drops its last word, so every text in the seller app goes through
    // src/ui/text.tsx, which ends it in a hanging space.
    files: ['apps/seller-app/src/**/*.{ts,tsx}'],
    ignores: ['apps/seller-app/src/ui/text.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'react-native',
              importNames: ['Text'],
              message:
                "Use Text from src/ui/text.tsx (or the kit's T): it keeps the last word Android would cut.",
            },
          ],
        },
      ],
    },
  },
  {
    // TanStack Router's own documented pattern (`throw redirect(...)`, `throw notFound()`) throws a plain
    // object, not an Error — the library's control-flow mechanism, not a mistake to flag here.
    files: ['apps/dashboard/src/routes/**/*.{ts,tsx}', 'apps/operator/src/routes/**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/only-throw-error': 'off',
    },
  },
);
