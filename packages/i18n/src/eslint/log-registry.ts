// ESLint rule (STORY-096 AC2): a call to `log(...)` in product code names its event and its errorCode with string literals from the registry
// packages/core/src/log-codes.json, so a computed code (a template or a variable that could carry a value) cannot reach the log. Adding a code is a change to
// that file, reviewed by the security-engineer. Typed structurally. Only calls to an identifier named `log` are checked (the logger's own export).
import { readFileSync } from 'node:fs';

interface Node { type: string; [k: string]: unknown }
interface Context { report(d: { node: Node; messageId: string; data?: Record<string, string> }): void }
const registry = JSON.parse(readFileSync(new URL('../../../core/src/log-codes.json', import.meta.url), 'utf8')) as { events: string[]; errorCodes: string[] };

/** The string literals a value can take, or null when it is not made only of literals (a variable, a template with parts, a call). */
function literals(n: Node | undefined): string[] | null {
  if (!n) return null;
  if (n.type === 'Literal') return typeof n.value === 'string' ? [n.value] : null;
  if (n.type === 'TemplateLiteral' && (n.expressions as Node[]).length === 0) return [((n.quasis as { value: { cooked: string } }[])[0]?.value.cooked) ?? ''];
  if (n.type === 'ConditionalExpression') {
    const a = literals(n.consequent as Node);
    const b = literals(n.alternate as Node);
    return a && b ? [...a, ...b] : null;
  }
  return null;
}

export default {
  meta: { type: 'problem', schema: [], messages: {
    event: 'The log event must be a string literal listed in packages/core/src/log-codes.json (got {{what}}).',
    code: 'The errorCode must be a string literal listed in packages/core/src/log-codes.json (got {{what}}).',
    fields: 'The log fields must be an object literal.',
  } },
  create(context: Context) {
    return {
      CallExpression(node: Node) {
        const callee = node.callee as Node;
        if (callee.type !== 'Identifier' || callee.name !== 'log') return;
        const [event, fields] = node.arguments as Node[];
        const ev = literals(event);
        if (!ev || ev.some((v) => !registry.events.includes(v))) context.report({ node: event ?? node, messageId: 'event', data: { what: ev ? ev.join(', ') : 'a computed value' } });
        if (!fields) return;
        if (fields.type !== 'ObjectExpression') { context.report({ node: fields, messageId: 'fields' }); return; }
        for (const p of fields.properties as Node[]) {
          const key = p.key as Node | undefined;
          if (p.type !== 'Property' || !key || (key.name !== 'errorCode' && key.value !== 'errorCode')) {
            if (p.type !== 'Property') context.report({ node: p, messageId: 'fields' });
            continue;
          }
          const codes = literals(p.value as Node);
          if (!codes || codes.some((v) => !registry.errorCodes.includes(v))) context.report({ node: p, messageId: 'code', data: { what: codes ? codes.join(', ') : 'a computed value' } });
        }
      },
    };
  },
};
