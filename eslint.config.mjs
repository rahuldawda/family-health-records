// Root ESLint flat config. Not type-aware on purpose (fast); `pnpm typecheck` covers types.
import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';
import fhr from './packages/i18n/src/eslint/index.ts';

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
    // Scripts, tests and CLIs may print. Globs name code extensions so ESLint never tries to
    // parse the .sql, .yaml or .json files that sit in the same folders.
    files: ['{**/test,**/scripts,ops,e2e}/**/*.{ts,tsx,js,mjs,cjs}', '**/*.{test,spec,config}.{ts,tsx,js,mjs,cjs}'],
    rules: { 'no-console': 'off' },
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
);
