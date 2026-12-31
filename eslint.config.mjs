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
const PURE_CORE = ['packages/core/src/{extraction,insights,pdf}/**/*.{ts,tsx,mts,js,mjs}'];
// The only files there that ask the server, and only through `apiFetch`. It adds time limits; the address, `credentials` and `referrerPolicy` are the caller's. A new file here needs the security review.
const PURE_CORE_ASKS_SERVER = ['packages/core/src/insights/chart-api.ts', 'packages/core/src/insights/document-info.ts'];
const NO_NETWORK = 'Report code runs on the device only: no network, disk or process here (docs/security/reviews/slice-5-6-plan.md, S5-0a).';
const REACH_GLOBALS = [
  'fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'WebTransport', 'RTCPeerConnection', 'navigator', 'importScripts', 'Worker', 'SharedWorker', 'Image', 'location', 'document',
  'localStorage', 'sessionStorage', 'indexedDB', 'caches', 'process', 'require', ...GLOBAL_OBJECTS,
];
// An allow-list: files of our own and the two libraries that open a zip and a PDF. Of our own files, the ones that ask the server may be imported for their types only.
const OTHER_PACKAGES = { regex: '^(?!\\.\\.?/|fflate$|@cantoo/pdf-lib$)', message: NO_NETWORK };
const API_FILES = 'backend-api|family-api|update|session|signin|review(?:/(?:api|index))?|corrections(?:/(?:api|index))?|export(?:/(?:sources|index))?';
const apiFiles = (names) => ({ regex: `^(?:\\.\\./)+(?:(?:index|${names})(?:\\.ts)?)?$`, allowTypeImports: true, message: NO_NETWORK });
const pureImports = (names) => ({ '@typescript-eslint/no-restricted-imports': ['error', { patterns: [OTHER_PACKAGES, apiFiles(names)] }] });
const pureSyntax = [
  { selector: 'ImportExpression:not([source.value=/^[.][.]?[\\/]/])', message: NO_NETWORK },
  { selector: `ImportExpression[source.value=/^([.][.][\\/])+((index|api-fetch|${API_FILES.replaceAll('?:', '').replaceAll('/', '\\/')})([.]ts)?)?$/]`, message: NO_NETWORK },
  { selector: 'TSTypeQuery[exprName.name="fetch"]', message: NO_NETWORK }, // a caller's own fetch, handed in
];

// PostgREST's `details` and `hint` can repeat the value that was refused, so core and the apps never read them (docs/security/S5-A9-plan.md, S5-A11-plan.md). This rule covers these two names only: that an
// error's `message` or the whole error is not shown or logged is held by the typed logger and the API clients. Edge Functions are left out: `_shared/storage.ts` reads PostgREST's `details` on purpose, and its one user takes it as a number only.
const POSTGREST_TEXT = 'PostgREST `details` and `hint` can repeat a health value: never read, log or show them. Use the status and the code. (If this is something else, give it another name.)';
const DETAILS = ['MemberExpression[computed=false][property.name="details"]', 'MemberExpression[computed=true][property.value="details"]'];
const HINT = ['MemberExpression[computed=false][property.name="hint"]', 'MemberExpression[computed=true][property.value="hint"]'];
const TAKEN_APART = 'ObjectPattern > Property:matches([key.name=/^(details|hint)$/], [key.value=/^(details|hint)$/])';
const guard = (selectors) => selectors.map((selector) => ({ selector, message: POSTGREST_TEXT }));
const postgrestText = guard([...DETAILS, ...HINT, TAKEN_APART]);
// In a component `p.hint`, `props.hint` and a parameter `({ hint })` are the words of a control, not an answer of the server. So a callback's parameter, `.catch(({ hint }) => ...)`, is not seen in a .tsx file.
const postgrestTextInComponents = guard([...DETAILS, ...HINT.map((s) => `${s}:not([object.name=/^(p|props)$/])`), `:matches(VariableDeclarator, Property) > ${TAKEN_APART}`]);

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
  { files: ['apps/**/*.{ts,mts}', 'packages/{core,ui}/src/**/*.{ts,mts}'], ignores: PRINT_OK, rules: { 'no-restricted-syntax': ['error', ...postgrestText] } },
  { files: ['{apps,packages}/**/*.tsx'], ignores: PRINT_OK, rules: { 'no-restricted-syntax': ['error', ...postgrestTextInComponents] } },
  {
    // Scripts, tests and CLIs may print, and so may the two logger modules (the only product files that do). Globs name code extensions so ESLint never
    // tries to parse the .sql, .yaml or .json files that sit in the same folders.
    files: [...PRINT_OK, ...LOGGER_FILES],
    rules: { 'no-console': 'off', 'no-restricted-globals': 'off', 'no-restricted-properties': 'off' },
  },
  {
    // After the exemption above, so that a file name like `chart.config.ts` does not switch it off.
    files: PURE_CORE,
    plugins: { fhr },
    processor: 'fhr/no-console-bypass',
    rules: {
      'fhr/log-registry': 'error',
      'no-console': 'error',
      'no-restricted-globals': ['error', CONSOLE_GLOBAL, ...REACH_GLOBALS.map((name) => ({ name, message: NO_NETWORK }))],
      'no-restricted-properties': ['error', ...CONSOLE_PROPERTIES],
      'no-restricted-syntax': ['error', ...postgrestText, ...pureSyntax],
      ...pureImports(`api-fetch|${API_FILES}`),
    },
  },
  { files: PURE_CORE_ASKS_SERVER, rules: pureImports(API_FILES) },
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
