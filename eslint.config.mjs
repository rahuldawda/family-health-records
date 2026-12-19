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
      '**/*.sql',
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
    rules: { 'no-console': 'off' },
  },
  {
    // QA's protected ops tests use loose mock types.
    files: ['ops/test/**'],
    rules: { '@typescript-eslint/no-explicit-any': 'off' },
  },
);
