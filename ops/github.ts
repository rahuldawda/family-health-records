// Minimal GitHub issue helper shared by usage.ts and bucket-private.ts. Only node: built-ins; fetch is injected.
export interface GithubTarget { repo: string; token: string }

const headers = (token: string): Record<string, string> => ({
  authorization: `Bearer ${token}`,
  accept: 'application/vnd.github+json',
  'x-github-api-version': '2022-11-28',
  'user-agent': 'fhr-ops',
  'content-type': 'application/json',
});

/** Opens the issue, or updates the open one that already has this title (one issue, not one per run). */
export async function raiseIssue(
  f: typeof globalThis.fetch,
  gh: GithubTarget,
  issue: { title: string; label: string; body: string },
): Promise<void> {
  const base = `https://api.github.com/repos/${gh.repo}/issues`;
  const list = await f(`${base}?state=open&labels=${encodeURIComponent(issue.label)}`, { method: 'GET', headers: headers(gh.token), signal: AbortSignal.timeout(20_000) });
  if (!list.ok) throw new Error('github_failed');
  const open = (await list.json()) as { number: number; title: string }[];
  const existing = open.find((i) => i.title === issue.title);
  const res = existing
    ? await f(`${base}/${existing.number}`, { method: 'PATCH', headers: headers(gh.token), body: JSON.stringify({ body: issue.body }), signal: AbortSignal.timeout(20_000) })
    : await f(base, { method: 'POST', headers: headers(gh.token), body: JSON.stringify({ title: issue.title, labels: [issue.label], body: issue.body }), signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error('github_failed');
}
