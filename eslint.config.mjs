// Root ESLint flat config. Not type-aware on purpose (fast); `pnpm typecheck` covers types.
import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';
import fhr from './packages/i18n/src/eslint/index.ts';

// Where printing is the job: tests, scripts, CLIs, e2e and ops. And the two logger modules, the only product files that may print.
const PRINT_OK = ['{**/test,**/tests,**/scripts,ops,e2e}/**/*.{ts,tsx,js,mjs,cjs}', '**/*.{test,spec,config}.{ts,tsx,js,mjs,cjs}'];
const LOGGER_FILES = ['packages/core/src/logger.ts', 'backend/supabase/functions/_shared/log.ts'];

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
      // CLAUDE.md, STORY-096 AC1: no health data in logs. App and package code logs through the logger, never `console`. Every use of the `console`
      // global is refused (an alias, a destructured method, a callback, an object value), and so is `globalThis.console` and its relatives.
      'no-console': 'error',
      'no-restricted-globals': ['error', { name: 'console', message: 'Log through the logger (packages/core/src/logger.ts), never console (STORY-096).' }],
      'no-restricted-properties': ['error', ...['globalThis', 'window', 'self', 'global'].map((object) => ({ object, property: 'console', message: 'Log through the logger, never console (STORY-096).' }))],
    },
  },
  {
    // In product code an inline comment cannot switch the console rules off (the processor blanks blanket and console directives before linting).
    // Other rules' directives (react-hooks and so on) still work.
    files: ['apps/**/*.{ts,tsx,js,jsx,mjs,cjs}', 'packages/**/*.{ts,tsx,js,jsx,mjs,cjs}', 'backend/supabase/functions/**/*.{ts,tsx,js,mjs,cjs}'],
    ignores: [...PRINT_OK, ...LOGGER_FILES],
    plugins: { fhr },
    processor: 'fhr/no-console-bypass',
    rules: { 'fhr/log-registry': 'error' },
  },
  {
    // Scripts, tests and CLIs may print, and so may the two logger modules (the only product files that do). Globs name code extensions so ESLint never
    // tries to parse the .sql, .yaml or .json files that sit in the same folders.
    files: [...PRINT_OK, ...LOGGER_FILES],
    rules: { 'no-console': 'off', 'no-restricted-globals': 'off', 'no-restricted-properties': 'off' },
  },
  {
    // Test doubles may use `any` for mocked shapes, and mocks keep the real signature's parameters.
    files: ['**/test/**/*.{ts,tsx}', '**/*.{test,spec}.{ts,tsx}', 'e2e/**/*.ts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { args: 'none', varsIgnorePattern: '^_' }],
    },
  },
  {
    // CommonJS config files (Metro needs metro.config.cjs).
    files: ['**/*.cjs'],
    languageOptions: { sourceType: 'commonjs', globals: { ...globals.node } },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  {
    // React hooks rules for app and UI code.
    files: ['apps/**/*.{ts,tsx,js,jsx}', 'packages/ui/**/*.{ts,tsx,js,jsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  {
    // ADR-007 / STORY-093: every user-facing string goes through the i18n catalogue. Tests are exempt.
    files: ['apps/**/*.{tsx,jsx}', 'packages/ui/**/*.{tsx,jsx}'],
    ignores: ['**/test/**', '**/*.test.*', '**/*.spec.*'],
    plugins: { fhr },
    rules: { 'fhr/no-literal-strings': 'error' },
  },
  {
    // Two protected S5-A5 tests (qa-lead, 08b43b7) carry a lint error each: a regular expression with a run of spaces and an unused helper. They may not be edited here; the rules are off for those two files only.
    files: ['scripts/ci/android-engines-ci.test.mjs', 'scripts/ci/check-pdfium-lock.test.mjs'],
    rules: { 'no-regex-spaces': 'off', '@typescript-eslint/no-unused-vars': 'off' },
  },
);
