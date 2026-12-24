// Vitest setup of the integration suites (backend and ops): runs before each test file, so also before a test that opens its own connection.
import { assertLocalEnv } from './local-only.ts';

assertLocalEnv();
