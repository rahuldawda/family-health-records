// ESLint processor (STORY-096 AC1): an inline comment cannot switch off the console rules in product code. Before linting, every directive comment that is
// blanket (`/* eslint-disable */`), every rule-config comment (`/* eslint rule: "off" */`, which could turn the rule off for the file) or names console or a `no-restricted-*` rule (the network and PostgREST guards of eslint.config.mjs too) is replaced by spaces of the same length (newlines
// kept, so every line and column stays where it was). Directives for other rules (react-hooks and so on) are left alone. The processor changes only what
// ESLint sees; the file on disk is untouched. Typed structurally, like the other rules here.
const DIRECTIVE = /\/\*\s*eslint-(?:disable|disable-line|disable-next-line)\b[\s\S]*?\*\/|\/\*\s*eslint\s[\s\S]*?\*\/|\/\/\s*eslint-(?:disable|disable-line|disable-next-line)\b[^\n]*/g;
const NAMES_CONSOLE = /\bconsole\b|\bno-restricted-(?:globals|properties|imports|syntax)\b/;

function isBlanket(comment: string): boolean {
  const body = comment.replace(/^\/\*|\*\/$|^\/\//g, '').replace(/^\s*eslint-(?:disable|disable-line|disable-next-line)\b/, '').split(/\s--\s/)[0] ?? '';
  return body.trim() === '';
}

export function neutraliseConsoleDirectives(text: string): string {
  return text.replace(DIRECTIVE, (c) => (isBlanket(c) || NAMES_CONSOLE.test(c) || /^\/\*\s*eslint\s/.test(c) ? c.replace(/[^\r\n]/g, ' ') : c));
}

interface Message { [k: string]: unknown }
export const noConsoleBypass = {
  meta: { name: 'fhr-no-console-bypass' },
  preprocess: (text: string): string[] => [neutraliseConsoleDirectives(text)],
  postprocess: (messages: Message[][]): Message[] => messages.flat(),
  supportsAutofix: false,
};
