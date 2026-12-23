// STORY-089 (ADR-009 decision 4): is there a newer signed APK on this repository's GitHub Releases?
// A plain GET that says nothing about the person or the phone. Every failure is silent. Only this repository's own release download is ever offered.

const REPO_URL = 'https://github.com/rahuldawda/family-health-records';
export const LATEST_RELEASE_URL = 'https://api.github.com/repos/rahuldawda/family-health-records/releases/latest';
export const UPDATE_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;
const TIMEOUT_MS = 10_000;

/** The version the installed app itself carries (Android: the APK's versionName), or null when it cannot be read. Implemented by the fhr-app-info module. */
export interface AppInfoPort {
  versionName(): string | null;
}

export interface UpdateOffer {
  version: string;
  downloadUrl: string;
}

export interface UpdateCheck {
  /** Never rejects. Asks GitHub at most once in UPDATE_CHECK_INTERVAL_MS; between asks it answers with what it found. */
  check(): Promise<UpdateOffer | null>;
  /** Hides the offer of this version (and of any older one). Never rejects. */
  dismiss(version: string): Promise<void>;
}

export interface UpdateCheckDeps {
  installedVersion: string;
  fetchFn: typeof fetch;
  now: () => number;
  /** One small string that survives a restart. It holds no personal data. */
  store: { get(): Promise<string | null>; set(value: string): Promise<void> };
  online?: () => boolean;
  timeoutMs?: number;
  apiUrl?: string;
}

interface State {
  checkedAt: number | null;
  offer: UpdateOffer | null;
  dismissed: string | null;
}

type Version = [number, number, number];
const VERSION = /^(\d+)\.(\d+)\.(\d+)$/;

function parse(v: unknown): Version | null {
  const m = typeof v === 'string' ? VERSION.exec(v) : null;
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

function compare(a: Version, b: Version): number {
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

/** True only for `<this repository>/releases/download/<the tag of this version>/<a plain .apk file name>`: no other host, repository, tag, path, query or fragment. */
function isOwnDownload(url: unknown, tag: string): url is string {
  const prefix = `${REPO_URL}/releases/download/${tag}/`;
  return typeof url === 'string' && url.startsWith(prefix) && /^[A-Za-z0-9_-][A-Za-z0-9._-]*\.apk$/.test(url.slice(prefix.length));
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** What a "latest release" answer offers: null for a draft, a pre-release, a tag that is not MAJOR.MINOR.PATCH, or no APK of its own. */
function offerIn(release: Record<string, unknown>): UpdateOffer | null {
  const { tag_name: tag, draft, prerelease, assets } = release;
  if (draft === true || prerelease === true || typeof tag !== 'string') return null;
  const version = tag.startsWith('v') ? tag.slice(1) : tag;
  if (!parse(version) || !Array.isArray(assets)) return null;
  for (const a of assets) {
    const url = isObject(a) ? a.browser_download_url : null;
    if (isOwnDownload(url, tag)) return { version, downloadUrl: url };
  }
  return null;
}

/** What was saved, checked again: anything unreadable or altered counts as never saved. */
function restore(raw: string | null): State {
  const state: State = { checkedAt: null, offer: null, dismissed: null };
  try {
    const v: unknown = raw ? JSON.parse(raw) : null;
    if (!isObject(v)) return state;
    if (typeof v.checkedAt === 'number' && Number.isFinite(v.checkedAt)) state.checkedAt = v.checkedAt;
    if (typeof v.dismissed === 'string' && parse(v.dismissed)) state.dismissed = v.dismissed;
    const o = v.offer;
    if (isObject(o) && typeof o.version === 'string' && parse(o.version)) {
      const url = [`v${o.version}`, o.version].some((tag) => isOwnDownload(o.downloadUrl, tag)) ? (o.downloadUrl as string) : null;
      if (url) state.offer = { version: o.version, downloadUrl: url };
    }
  } catch { /* rubbish: ask again */ }
  return state;
}

export function createUpdateCheck(deps: UpdateCheckDeps): UpdateCheck {
  const installed = parse(deps.installedVersion);
  let loading: Promise<State> | null = null;
  const load = () => (loading ??= (async () => restore(await deps.store.get().catch(() => null)))());
  const save = async (state: State) => {
    try { await deps.store.set(JSON.stringify(state)); } catch { /* kept in memory until the app closes */ }
  };

  /** The answered release, or undefined when there was no answer to trust (offline, rate limit, error, time out): the next call asks again. */
  async function ask(): Promise<{ offer: UpdateOffer | null } | undefined> {
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<undefined>((resolve) => {
      timer = setTimeout(() => { abort.abort(); resolve(undefined); }, deps.timeoutMs ?? TIMEOUT_MS);
    });
    const answer = (async () => {
      const r = await deps.fetchFn(deps.apiUrl ?? LATEST_RELEASE_URL, {
        method: 'GET',
        headers: { accept: 'application/vnd.github+json', 'user-agent': `family-health-records/${deps.installedVersion}` },
        credentials: 'omit',
        signal: abort.signal,
      });
      if (r.status === 404) return { offer: null }; // no published release
      if (!r.ok) return undefined;
      const body: unknown = await r.json();
      return isObject(body) && 'tag_name' in body ? { offer: offerIn(body) } : undefined;
    })().catch(() => undefined);
    try {
      return await Promise.race([answer, late]);
    } finally {
      clearTimeout(timer);
    }
  }

  let running: Promise<UpdateOffer | null> | null = null;
  async function run(): Promise<UpdateOffer | null> {
    if (!installed || deps.online?.() === false) return null;
    const state = await load();
    const now = deps.now();
    // a clock set back (now before the last check) counts as due
    if (state.checkedAt === null || now < state.checkedAt || now - state.checkedAt >= UPDATE_CHECK_INTERVAL_MS) {
      const answered = await ask();
      if (answered) {
        state.offer = answered.offer;
        state.checkedAt = now;
        await save(state);
      }
    }
    if (deps.online?.() === false) return null; // the connection went while asking
    const offered = parse(state.offer?.version);
    if (!offered || compare(offered, installed) <= 0) return null;
    const dismissed = parse(state.dismissed);
    return dismissed && compare(offered, dismissed) <= 0 ? null : state.offer;
  }

  return {
    check: () => (running ??= run().catch(() => null).finally(() => { running = null; })),
    async dismiss(version) {
      if (!parse(version)) return;
      const state = await load();
      state.dismissed = version;
      await save(state);
    },
  };
}
