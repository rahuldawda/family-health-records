// Root ESLint flat config. Not type-aware on purpose (fast); `pnpm typecheck` covers types.
// Package-specific rules (the i18n no-literal-strings rule, React hooks) are added below as
// those packages land.
import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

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
    // Test doubles may use `any` for mocked shapes.
    files: ['**/test/**/*.{ts,tsx}', '**/*.{test,spec}.{ts,tsx}', 'e2e/**/*.ts'],
    rules: { '@typescript-eslint/no-explicit-any': 'off' },
  },
);
