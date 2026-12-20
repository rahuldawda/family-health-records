// STORY-065: the email the owner types for a handover invite is checked only for shape before it is sent (the server checks it for real and never shows it again).
// Malformed means: a space, no "@", nothing before it, or no dot after it with something on both sides. The text is never echoed in an error.
export type EmailProblem = 'empty' | 'invalid';

export function checkEmail(text: string): EmailProblem | null {
  const v = text.trim();
  if (v === '') return 'empty';
  if (/\s/.test(v)) return 'invalid';
  const at = v.indexOf('@');
  if (at < 1 || at !== v.lastIndexOf('@')) return 'invalid';
  const domain = v.slice(at + 1);
  const dot = domain.lastIndexOf('.');
  return dot < 1 || dot === domain.length - 1 ? 'invalid' : null;
}
