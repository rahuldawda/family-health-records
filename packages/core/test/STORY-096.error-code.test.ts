// STORY-096 AC4 (S5-0b): an error that reaches the error boundary is logged as a CODE only. The message, the name, the stack and every property of the error may hold record data
// ("Hemoglobin 13.2 g/dL for Test Patient A"), so none of them is ever read into the log.
// Module under test: packages/core/src/error-code.ts
//   appErrorCode(e: unknown): string      always matches /^[a-z0-9_]{1,64}$/; 'render_error' unless e is an object with an own string `code` of that shape (a database or network code of ours); never throws
//   renderErrorLog(e: unknown): { event: 'render_failed', fields: { errorCode: string } }     exactly what the boundary hands to log()
// The two literals are registered in log-codes.json (events: render_failed; errorCodes: render_error). Contract: docs/testing/s5/S5-0b.md. Synthetic strings only.
import { describe, expect, it } from 'vitest';
import { appErrorCode, renderErrorLog } from '../src/error-code.ts';
import { formatLogLine } from '../src/logger.ts';
import codes from '../src/log-codes.json' with { type: 'json' };

const SECRET = 'Hemoglobin 13.2 g/dL for Test Patient A';
const SHAPE = /^[a-z0-9_]{1,64}$/;
const boom = (over: Record<string, unknown> = {}) => Object.assign(new Error(SECRET), over);

describe('STORY-096 AC4 the code of an error never carries its text', () => {
  it('STORY-096 AC4 an error whose message holds record data gives the generic code, and the log line has no trace of the message', () => {
    expect(appErrorCode(boom())).toBe('render_error');
    const { event, fields } = renderErrorLog(boom());
    const line = formatLogLine(event, fields);
    expect(JSON.parse(line)).toEqual({ event: 'render_failed', errorCode: 'render_error' });
    expect(line).not.toMatch(/Hemoglobin|Patient|13\.2/);
  });

  it.each([
    ['a string thrown', SECRET], ['null', null], ['undefined', undefined], ['a number', 13.2], ['an array', [SECRET]], ['an object with a message', { message: SECRET }],
    ['an object with a stack', { stack: `Error: ${SECRET}\n at x` }], ['a name that holds data', Object.assign(new Error('x'), { name: SECRET })], ['a cause chain', new Error('x', { cause: new Error(SECRET) })],
  ])('STORY-096 AC4 %s: generic code, nothing from the value in the line', (_n, value) => {
    const { event, fields } = renderErrorLog(value);
    expect(fields.errorCode).toBe('render_error');
    expect(formatLogLine(event, fields)).not.toMatch(/Hemoglobin|Patient|13\.2/);
  });

  it.each([['Test Patient A', 'has spaces and capitals'], ['hb_13.2', 'has a dot'], ['x'.repeat(65), 'too long'], ['', 'empty'], [42, 'not a string']])(
    'STORY-096 AC4 a `code` of %j is %s: only a code of the shape [a-z0-9_]{1,64} is kept', (code, _why) => {
      const got = appErrorCode(boom({ code }));
      expect(got).toMatch(SHAPE);
      if (typeof code !== 'string' || !SHAPE.test(code)) expect(got).toBe('render_error');
    });

  it('STORY-096 AC4 a code of that shape is kept, so a network or database error can be told apart in the log', () => {
    expect(appErrorCode(boom({ code: 'network' }))).toBe('network');
    expect(appErrorCode(boom({ code: 'rate_limited' }))).toBe('rate_limited');
    expect(appErrorCode(boom({ code: '23505' }))).toBe('23505'); // a SQLSTATE has the shape too
  });

  it('STORY-096 AC4 a code is read only from an OWN property: a prototype or a getter that throws cannot break or steer the boundary', () => {
    const inherited = Object.create({ code: 'inherited_code' }) as object;
    expect(appErrorCode(inherited)).toBe('render_error');
    const trap = { get code(): string { throw new Error(SECRET); } };
    expect(() => appErrorCode(trap)).not.toThrow();
    expect(appErrorCode(trap)).toBe('render_error');
    const proxy = new Proxy({}, { get() { throw new Error(SECRET); }, has() { throw new Error(SECRET); }, getOwnPropertyDescriptor() { throw new Error(SECRET); } });
    expect(() => renderErrorLog(proxy)).not.toThrow();
    expect(renderErrorLog(proxy).fields.errorCode).toBe('render_error');
  });

  it('STORY-096 AC4 no toString, toJSON or valueOf of the error is called', () => {
    let called = 0;
    const e = { toString() { called++; return SECRET; }, toJSON() { called++; return SECRET; }, valueOf() { called++; return SECRET; } };
    renderErrorLog(e); appErrorCode(e);
    expect(called).toBe(0);
  });
});

describe('STORY-096 AC4 the two literals are registered, as every log code must be', () => {
  it('STORY-096 AC4 render_failed is a registered event and render_error a registered error code', () => {
    expect(codes.events).toContain('render_failed');
    expect(codes.errorCodes).toContain('render_error');
    expect(renderErrorLog(boom()).event).toBe('render_failed');
  });
});
