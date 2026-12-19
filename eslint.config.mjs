// Root ESLint flat config. Not type-aware on purpose (fast); `pnpm typecheck` covers types.
// Package-specific rules (the i18n no-literal-strings rule, React hooks) are added below as
// those packages land.
import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import { createRequire } from 'node:module';
import fhr from './packages/i18n/src/eslint/index.ts';

// eslint-plugin-react-hooks is a devDependency of @fhr/web until the root package.json lists it; then
// replace this with a plain `import reactHooks from 'eslint-plugin-react-hooks'`.
const reactHooks = createRequire(new URL('./apps/web/package.json', import.meta.url))('eslint-plugin-react-hooks');

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/build/**',
      '**/coverage/**',
      '**/.expo/**',
      '**/.turbo/**',
      '**/playwright-report/**',
      '**/test-results/**',
      'apps/mobile/android/**',
      'apps/mobile/ios/**',
      '**/*.sql',
      'fixtures/**',
      'private-fixtures/**',
      '.claude/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: { ...globals.node, ...globals.browser },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      // CLAUDE.md: no health data in logs. App and package code log through a logger, not console.
      'no-console': 'error',
    },
  },
  {
    // Scripts, tests and CLIs may print.
    files: ['**/test/**', '**/*.test.*', '**/*.spec.*', 'ops/**', '**/scripts/**', 'e2e/**', '**/*.config.*'],
    // Test code also uses loose types for fakes and fixtures.
    rules: { 'no-console': 'off', '@typescript-eslint/no-explicit-any': 'off' },
  },
  {
    // JSX: React hooks rules for app and UI code.
    files: ['apps/**/*.{ts,tsx,js,jsx}', 'packages/ui/**/*.{ts,tsx,js,jsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  {
    // ADR-007: every user-facing string goes through the i18n catalogue. Test files are exempt.
    files: ['apps/**/*.{tsx,jsx}', 'packages/ui/**/*.{tsx,jsx}'],
    ignores: ['**/test/**', '**/*.test.*', '**/*.spec.*'],
    plugins: { fhr },
    rules: { 'fhr/no-literal-strings': 'error' },
  },
);
