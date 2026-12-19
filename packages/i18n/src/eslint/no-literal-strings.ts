// ESLint rule: no user-facing string literals in JSX. Text goes through t().
// Typed structurally (no @types/estree dependency).
interface Node { type: string; [k: string]: unknown }
interface Context { report(d: { node: Node; messageId: string; data?: Record<string, string> }): void }

const USER_FACING_PROPS = new Set(['title', 'label', 'placeholder', 'accessibilityLabel', 'alt', 'aria-label']);

function literalsIn(expr: Node | null | undefined): Node[] {
  if (!expr) return [];
  switch (expr.type) {
    case 'Literal': return typeof expr.value === 'string' && expr.value !== '' ? [expr] : [];
    case 'TemplateLiteral':
      return (expr.expressions as Node[]).length === 0 && (expr.quasis as { value: { cooked: string } }[])[0]?.value.cooked !== '' ? [expr] : [];
    case 'ConditionalExpression':
      return [...literalsIn(expr.consequent as Node), ...literalsIn(expr.alternate as Node)];
    case 'LogicalExpression':
      return [...literalsIn(expr.left as Node), ...literalsIn(expr.right as Node)];
    default: return [];
  }
}

const rule = {
  meta: {
    type: 'problem' as const,
    docs: { description: 'Disallow string literals in JSX; use the i18n catalogue' },
    schema: [],
    messages: {
      text: 'User-facing text must come from the i18n catalogue, not a literal in JSX.',
      prop: 'The "{{name}}" prop must come from the i18n catalogue, not a literal.',
    },
  },
  create(context: Context) {
    return {
      JSXText(node: Node) {
        if (/\S/.test(node.value as string)) context.report({ node, messageId: 'text' });
      },
      JSXExpressionContainer(node: Node & { parent?: Node }) {
        // Props are handled in JSXAttribute so a prop reports once.
        if (node.parent?.type === 'JSXAttribute') return;
        for (const lit of literalsIn(node.expression as Node)) context.report({ node: lit, messageId: 'text' });
      },
      JSXAttribute(node: Node) {
        const name = node.name as Node;
        if (name.type !== 'JSXIdentifier' || !USER_FACING_PROPS.has(name.name as string)) return;
        const value = node.value as Node | null;
        if (!value) return;
        if (value.type === 'Literal') {
          if (typeof value.value === 'string' && value.value !== '') context.report({ node, messageId: 'prop', data: { name: name.name as string } });
        } else if (value.type === 'JSXExpressionContainer') {
          if (literalsIn(value.expression as Node).length > 0) context.report({ node, messageId: 'prop', data: { name: name.name as string } });
        }
      },
    };
  },
};

export default rule;
