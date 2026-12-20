import rule from './no-literal-strings.ts';
import { noConsoleBypass } from './no-console-bypass.ts';

export default { rules: { 'no-literal-strings': rule }, processors: { 'no-console-bypass': noConsoleBypass } };
