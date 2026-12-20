import rule from './no-literal-strings.ts';
import logRegistry from './log-registry.ts';
import { noConsoleBypass } from './no-console-bypass.ts';

export default { rules: { 'no-literal-strings': rule, 'log-registry': logRegistry }, processors: { 'no-console-bypass': noConsoleBypass } };
