import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Screen tests render to strings with react-dom/server (docs/testing/SLICE2_ACCEPTANCE.md section 8) and use the
// react-native test double in test/helpers. `react-dom` is not yet a dependency of this package, and the lockfile
// can only be updated online, so the web app's copy is aliased for now. TODO (team lead): add
// `"react-dom": "19.3.0"` to this package's devDependencies, update pnpm-lock.yaml, then delete the alias.
export default defineConfig({
  resolve: {
    alias: [{ find: /^react-dom\/server$/, replacement: fileURLToPath(new URL('../web/node_modules/react-dom/server.node.js', import.meta.url)) }],
  },
  oxc: { jsx: { runtime: 'automatic' } },
  test: { include: ['test/**/*.test.{ts,tsx}'] },
});
