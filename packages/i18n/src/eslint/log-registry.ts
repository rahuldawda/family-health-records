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

const LOGGER_SOURCE = /^@fhr\/core$|(?:^|\/)(?:logger|log)(?:\.ts)?$/;
const LOGGER_ONLY = new Set(['createLogger', 'formatLogLine', 'ALLOWED_LOG_FIELDS']);

interface Variable { defs: { type: string; node: Node; parent?: Node }[]; scope?: unknown }
interface Scope { set: Map<string, Variable>; upper: Scope | null }
interface Ctx extends Context { sourceCode: { getScope(n: Node): Scope } }

/** What an identifier is bound to when it is an import: the exported name and the module. Null for anything else (a local `log`, a parameter, a global). */
function importOf(context: Ctx, id: Node): { imported: string; source: string } | null {
  let scope: Scope | null = context.sourceCode.getScope(id);
  while (scope) {
    const v = scope.set.get(id.name as string);
    if (v) {
      const d = v.defs[0];
      if (!d || d.type !== 'ImportBinding' || d.node.type !== 'ImportSpecifier') return null;
      const imported = d.node.imported as Node;
      return { imported: (imported.name ?? imported.value) as string, source: (d.parent?.source as Node | undefined)?.value as string };
    }
    scope = scope.upper;
  }
  return null;
}
const isLoggerLog = (b: { imported: string; source: string } | null): boolean => b !== null && b.imported === 'log' && LOGGER_SOURCE.test(b.source);

export default {
  meta: { type: 'problem', schema: [], messages: {
    event: 'The log event must be a string literal listed in packages/core/src/log-codes.json (got {{what}}).',
    code: 'The errorCode must be a string literal listed in packages/core/src/log-codes.json (got {{what}}).',
    fields: 'The log fields must be an object literal with plain keys.',
    alias: 'Call log(...) directly: do not rename, copy or pass it around (STORY-096).',
    only: '{{name}} is for the logger modules and tests only; product code uses log(...).',
    member: 'Call log(...) as an imported name, not as a member of a module.',
  } },
  create(raw: Context) {
    const context = raw as Ctx;
    return {
      ImportDeclaration(node: Node) {
        if (!LOGGER_SOURCE.test((node.source as Node).value as string)) return;
        for (const sp of node.specifiers as Node[]) {
          if (sp.type === 'ImportNamespaceSpecifier') context.report({ node: sp, messageId: 'member' });
          else if (sp.type === 'ImportSpecifier') {
            const imported = (sp.imported as Node);
            const name = (imported.name ?? imported.value) as string;
            if (LOGGER_ONLY.has(name)) context.report({ node: sp, messageId: 'only', data: { name } });
            else if (name === 'log' && (sp.local as Node).name !== 'log') context.report({ node: sp, messageId: 'alias' });
          }
        }
      },
      Identifier(node: Node) {
        if (node.name !== 'log') return;
        const parent = (node as unknown as { parent: Node }).parent;
        if (['ImportSpecifier', 'ImportDefaultSpecifier'].includes(parent.type)) return;
        if (parent.type === 'CallExpression' && parent.callee === node) return;
        if ((parent.type === 'Property' || parent.type === 'MemberExpression' || parent.type === 'MethodDefinition' || parent.type === 'PropertyDefinition') && !parent.computed && (parent.key === node || parent.property === node)) return;
        if (isLoggerLog(importOf(context, node))) context.report({ node, messageId: 'alias' });
      },
      MemberExpression(node: Node) {
        const prop = node.property as Node;
        const name = node.computed ? prop.value : prop.name;
        if (name !== 'log') return;
        const o = node.object as Node;
        // require('@fhr/core').log(...) and (await import('@fhr/core')).log(...)
        const via = o.type === 'AwaitExpression' ? (o.argument as Node) : o;
        const src = via.type === 'ImportExpression' ? (via.source as Node) : via.type === 'CallExpression' && (via.callee as Node).name === 'require' ? (via.arguments as Node[])[0] : undefined;
        if (src && !(typeof src.value === 'string' && !LOGGER_SOURCE.test(src.value))) context.report({ node, messageId: 'member' });
      },
      CallExpression(node: Node) {
        const callee = node.callee as Node;
        if (callee.type !== 'Identifier' || !isLoggerLog(importOf(context, callee))) return;
        const [event, fields] = node.arguments as Node[];
        const ev = literals(event);
        if (!ev || ev.some((v) => !registry.events.includes(v))) context.report({ node: event ?? node, messageId: 'event', data: { what: ev ? ev.join(', ') : 'a computed value' } });
        if (!fields) return;
        if (fields.type !== 'ObjectExpression') { context.report({ node: fields, messageId: 'fields' }); return; }
        for (const p of fields.properties as Node[]) {
          const key = p.key as Node | undefined;
          if (p.type !== 'Property' || p.computed) { context.report({ node: p, messageId: 'fields' }); continue; }
          if (!key || (key.name !== 'errorCode' && key.value !== 'errorCode')) continue;
          const codes = literals(p.value as Node);
          if (!codes || codes.some((v) => !registry.errorCodes.includes(v))) context.report({ node: p, messageId: 'code', data: { what: codes ? codes.join(', ') : 'a computed value' } });
        }
      },
    };
  },
};
