// Root ESLint flat config. Not type-aware on purpose (fast); `pnpm typecheck` covers types.
import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';
import fhr from './packages/i18n/src/eslint/index.ts';

// Where printing is the job: tests, scripts, CLIs, e2e and ops. And the two logger modules, the only product files that may print.
const PRINT_OK = ['{**/test,**/tests,**/scripts,ops,e2e}/**/*.{ts,tsx,js,mjs,cjs}', '**/*.{test,spec,config}.{ts,tsx,js,mjs,cjs}'];
const LOGGER_FILES = ['packages/core/src/logger.ts', 'backend/supabase/functions/_shared/log.ts'];

const CONSOLE_GLOBAL = { name: 'console', message: 'Log through the logger (packages/core/src/logger.ts), never console (STORY-096).' };
const GLOBAL_OBJECTS = ['globalThis', 'window', 'self', 'global'];
const CONSOLE_PROPERTIES = GLOBAL_OBJECTS.map((object) => ({ object, property: 'console', message: 'Log through the logger, never console (STORY-096).' }));

// Reading, charting and rewriting a report happens on this device (security review of slices 5 and 6, S5-0a): these three folders of core cannot reach the network, the disk or a process.
const PURE_CORE = ['packages/core/src/{extraction,insights,pdf}/**/*.ts'];
// The only files there that ask the server, and only through `apiFetch` (our own origin, no cookie, no referrer). A new one needs the security review.
const PURE_CORE_ASKS_SERVER = ['packages/core/src/insights/chart-api.ts', 'packages/core/src/insights/document-info.ts'];
const NO_NETWORK = 'Report code runs on the device only: no network, disk or process here (docs/security/reviews/slice-5-6-plan.md, S5-0a).';
const NETWORK_GLOBALS = ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'WebTransport', 'RTCPeerConnection', 'navigator', 'importScripts', 'process', 'require'];
const NODE_REACH = '^(?:node:)?(?:http|https|http2|net|tls|dgram|dns|fs|child_process|worker_threads|undici)(?:/.*)?$';
// PostgREST's `details` and `hint` can repeat the value that was refused, so the apps never read them (docs/security/S5-A9-plan.md, S5-A11-plan.md).
const POSTGREST_TEXT = 'PostgREST `details` and `hint` can repeat a health value: never read, log or show them. Use the status and the code. (If this is something else, give it another name.)';
const postgrestText = [
  { selector: 'MemberExpression[computed=false][property.name=/^(details|hint)$/]', message: POSTGREST_TEXT },
  { selector: 'MemberExpression[computed=true][property.value=/^(details|hint)$/]', message: POSTGREST_TEXT },
];
// In a component, `p.hint` and `props.hint` are the words of a control, not an answer of the server.
const postgrestTextInComponents = postgrestText.map((r) => ({ ...r, selector: `${r.selector}:not([object.name=/^(p|props)$/])` }));
const postgrestTextInCore = [...postgrestText, { selector: 'ObjectPattern > Property[key.name=/^(details|hint)$/]', message: POSTGREST_TEXT }];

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
      'no-restricted-globals': ['error', CONSOLE_GLOBAL],
      'no-restricted-properties': ['error', ...CONSOLE_PROPERTIES],
    },
  },
  {
    // In product code an inline comment cannot switch the console rules or the `no-restricted-*` rules off (the processor blanks those directives and blanket ones before linting).
    // Other rules' directives (react-hooks and so on) still work.
    files: ['apps/**/*.{ts,tsx,js,jsx,mjs,cjs}', 'packages/**/*.{ts,tsx,js,jsx,mjs,cjs}', 'backend/supabase/functions/**/*.{ts,tsx,js,mjs,cjs}'],
    ignores: [...PRINT_OK, ...LOGGER_FILES],
    plugins: { fhr },
    processor: 'fhr/no-console-bypass',
    rules: { 'fhr/log-registry': 'error' },
  },
  { files: ['apps/*/src/**/*.ts'], rules: { 'no-restricted-syntax': ['error', ...postgrestText] } },
  { files: ['apps/*/src/**/*.tsx', 'apps/mobile/app/**/*.tsx'], rules: { 'no-restricted-syntax': ['error', ...postgrestTextInComponents] } },
  { files: ['packages/core/src/**/*.ts'], rules: { 'no-restricted-syntax': ['error', ...postgrestTextInCore] } },
  {
    files: PURE_CORE,
    rules: {
      'no-restricted-globals': ['error', CONSOLE_GLOBAL, ...NETWORK_GLOBALS.map((name) => ({ name, message: NO_NETWORK }))],
      'no-restricted-properties': ['error', ...CONSOLE_PROPERTIES, ...GLOBAL_OBJECTS.flatMap((object) => NETWORK_GLOBALS.map((property) => ({ object, property, message: NO_NETWORK })))],
      'no-restricted-syntax': ['error', ...postgrestTextInCore, { selector: `ImportExpression[source.value=/${NODE_REACH.replaceAll('/', '\\/')}/]`, message: NO_NETWORK }, { selector: 'ImportExpression[source.type!="Literal"]', message: NO_NETWORK }],
      '@typescript-eslint/no-restricted-imports': ['error', { patterns: [
        { regex: NODE_REACH, message: NO_NETWORK },
        { regex: '^@supabase/|(?:^|/)(?:api-fetch|backend-api|family-api)(?:\\.ts)?$', allowTypeImports: true, message: NO_NETWORK },
      ] }],
    },
  },
  {
    files: PURE_CORE_ASKS_SERVER,
    rules: { '@typescript-eslint/no-restricted-imports': ['error', { patterns: [{ regex: NODE_REACH, message: NO_NETWORK }, { regex: '^@supabase/|(?:^|/)(?:backend-api|family-api)(?:\\.ts)?$', allowTypeImports: true, message: NO_NETWORK }] }] },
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
);
