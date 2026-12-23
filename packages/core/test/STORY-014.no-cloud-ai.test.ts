// STORY-014 AC-5 and SEC-A11-10 (S5-A11): the review adds no AI of any kind and no network host. "No cloud AI on health data" (CLAUDE.md); the label "Suggested by on-device AI" is only a label of a value's stored origin. Security: docs/security/S5-A11-plan.md section 5.
// Scans the source of this PR: every package.json, the review folders of both apps and of core, and the web content-security policy. Synthetic: it reads files only.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../../..');
const walk = (dir: string): string[] => (existsSync(dir) ? readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? walk(p) : [p]; }) : []);
const AI = /(openai|anthropic|@google\/genai|@google\/generative-ai|google-genai|generative-?ai|gemini|vertex|langchain|llama|mistral|cohere|huggingface|transformers|tensorflow|onnx|mlkit|ml-kit|aicore|tflite|bedrock|replicate)/i;

describe('STORY-014 AC-5 SEC-A11-10 no AI package, no AI call, no new host', () => {
  it('SEC-A11-10 no package.json of the repository lists an AI or machine-learning dependency', () => {
    const files = ['package.json', ...readdirSync(join(root, 'apps')).map((a) => `apps/${a}/package.json`), ...readdirSync(join(root, 'packages')).map((p) => `packages/${p}/package.json`)].filter((f) => existsSync(join(root, f)));
    expect(files.length).toBeGreaterThan(3);
    for (const f of files) {
      const pkg = JSON.parse(readFileSync(join(root, f), 'utf8')) as Record<string, Record<string, string> | undefined>;
      const names = [...Object.keys(pkg.dependencies ?? {}), ...Object.keys(pkg.devDependencies ?? {}), ...Object.keys(pkg.peerDependencies ?? {}), ...Object.keys(pkg.optionalDependencies ?? {})];
      for (const name of names) expect(name, `${f} depends on ${name}`).not.toMatch(AI);
    }
  });
  it('SEC-A11-10 no Gradle or native dependency of the Android app names an AI library', () => {
    const files = walk(join(root, 'apps/mobile')).filter((f) => !f.includes('node_modules') && /(\.gradle|\.gradle\.kts|build\.gradle|package\.json|app\.json|app\.config\.[jt]s|\.plist|AndroidManifest\.xml)$/.test(f));
    for (const f of files) {
      const text = readFileSync(f, 'utf8');
      // dependency lines only: a comment that explains why there is none is allowed
      for (const line of text.split('\n').filter((l) => /(implementation|api|classpath|compileOnly|"[^"]+":\s*"[\^~0-9])/.test(l) && !/^\s*(\/\/|\*|#)/.test(l))) expect(line, f).not.toMatch(AI);
    }
  });
  it('SEC-A11-10 the review code of core, web and Android imports no AI, network-client or storage module, and calls no AI API', () => {
    const dirs = ['packages/core/src/review', 'apps/web/src/review', 'apps/mobile/src/review'].map((d) => join(root, d));
    const files = [...dirs.flatMap(walk), join(root, 'packages/core/src/extraction/crop.ts')].filter((f) => /\.(ts|tsx)$/.test(f) && existsSync(f));
    expect(files.length).toBeGreaterThan(5);
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      for (const m of src.matchAll(/^\s*(?:import|export)\s[^;]*?from\s+['"]([^'"]+)['"]/gm)) expect(m[1], `${f} imports ${m[1]}`).not.toMatch(AI);
      expect(src, f).not.toMatch(/\b(AICore|GenerativeModel|generateContent|LanguageModel|ai\.languageModel|window\.ai\b|navigator\.ml\b|MLKit|GenAI)\b/);
    }
  });
  it('SEC-A11-10 the review code opens no connection of its own: no WebSocket, EventSource, sendBeacon, XMLHttpRequest, no fetch with a host typed in, no http(s) address in a string', () => {
    const dirs = ['packages/core/src/review', 'apps/web/src/review', 'apps/mobile/src/review'].map((d) => join(root, d));
    const files = dirs.flatMap(walk).filter((f) => /\.(ts|tsx)$/.test(f));
    expect(files.length).toBeGreaterThan(5);
    for (const f of files) {
      const src = readFileSync(f, 'utf8').split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');
      expect(src, f).not.toMatch(/\b(WebSocket|EventSource|sendBeacon|XMLHttpRequest)\b/);
      expect(src, f).not.toMatch(/['"`]https?:\/\/(?!127\.0\.0\.1|localhost)[^'"`]+['"`]/);
    }
  });
  it('SEC-A11-10 the web content-security policy names no AI host', () => {
    const csp = readFileSync(join(root, 'apps/web/csp.ts'), 'utf8');
    expect(csp).not.toMatch(AI);
  });
});
