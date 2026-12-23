// The health-disclaimer step (STORY-090 AC2, S5-B5; compliance Decision 8). Pure rules plus one small controller over injected ports, shared by the web and Android apps.
// The acknowledgement is not health data: an account id, the text version shown and the time of the tap. It is queued on the device and sent when there is a connection.
// Rules (docs/security/S5-B5-plan.md 3.2): the version sent is the one the step displayed; the queue is one item keyed to the account and never sent for another;
// the time kept is the earliest tap and is for the screen only (never sent: the record's time is the server's); the item is removed as soon as the server answers
// (true, false or a version refusal) and on every way out of the account. Nothing here logs a value: the only event is the registered code `disclaimer.ack`.

export const DISCLAIMER_QUEUE_KEY = 'fhr.disclaimerAck';
/** The queued item: exactly these three fields. `ackedAt` is an ISO instant, for the screen only. */
export interface QueuedAck { accountId: string; textVersion: string; ackedAt: string }

/**
 * Is the catch-up step due? `acknowledged` is the list of disclaimer text versions the server holds for the person, or null when it could not be read.
 * `localAck` is Android's own memory of a confirmed acknowledgement of the current version (set only after the server confirmed). When the app cannot tell,
 * the step shows: it never skips and never blocks (Decision 8).
 */
export function needsDisclaimerStep(i: { currentVersion: string; acknowledged: readonly string[] | null; localAck: boolean }): boolean {
  if (i.acknowledged !== null && i.acknowledged.includes(i.currentVersion)) return false;
  // the memory only stands in when the server could not be read: a readable list without the current version means the step is due
  return !(i.acknowledged === null && i.localAck);
}

/** The instant shown after "Agreed on": the server's time, else the queued tap time while it waits to be sent, else nothing. */
export function agreedOnDate(i: { granted: string | null; queued: { ackedAt: string } | null }): string | null {
  return i.granted ?? i.queued?.ackedAt ?? null;
}

const FIELDS = ['accountId', 'ackedAt', 'textVersion'];
function readItem(raw: string | null): QueuedAck | null {
  if (!raw) return null;
  try {
    const v: unknown = JSON.parse(raw);
    if (typeof v !== 'object' || v === null || Array.isArray(v)) return null;
    const o = v as Record<string, unknown>;
    if (Object.keys(o).sort().join() !== FIELDS.join()) return null;
    if (typeof o.accountId !== 'string' || typeof o.textVersion !== 'string' || typeof o.ackedAt !== 'string' || Number.isNaN(Date.parse(o.ackedAt))) return null;
    return { accountId: o.accountId, textVersion: o.textVersion, ackedAt: o.ackedAt };
  } catch { return null; }
}

/** The value to store. A valid item for the same account and version keeps its EARLIER time; anything else (another account, another version, damage) is replaced. */
export function queueAck(raw: string | null, a: QueuedAck): string {
  const old = readItem(raw);
  const keepOld = old !== null && old.accountId === a.accountId && old.textVersion === a.textVersion && Date.parse(old.ackedAt) <= Date.parse(a.ackedAt);
  const t = keepOld ? old.ackedAt : a.ackedAt;
  return JSON.stringify({ accountId: a.accountId, textVersion: a.textVersion, ackedAt: t });
}

/** The stored item for the signed-in account and the current wording, or null; `discard` is true for anything else that is stored. */
export function parseQueued(raw: string | null, o: { accountId: string; currentVersion: string }): { item: QueuedAck | null; discard: boolean } {
  if (raw === null) return { item: null, discard: false };
  const it = readItem(raw);
  if (it && it.accountId === o.accountId && it.textVersion === o.currentVersion) return { item: it, discard: false };
  return { item: null, discard: true };
}

/** Sends what is queued: the version only. `call` answers true (recorded) or false (a repeat), and rejects with `{ code: 'disclaimer_version' }` when the wording changed. */
export async function flushQueued(d: { read(): string | null; remove(): void; accountId: string; currentVersion: string; call(textVersion: string): Promise<boolean> }): Promise<'none' | 'sent' | 'kept' | 'refused'> {
  const { item, discard } = parseQueued(d.read(), { accountId: d.accountId, currentVersion: d.currentVersion });
  if (!item) { if (discard) d.remove(); return 'none'; }
  try {
    await d.call(item.textVersion);
    d.remove();
    return 'sent';
  } catch (e) {
    if (typeof e === 'object' && e !== null && (e as { code?: unknown }).code === 'disclaimer_version') { d.remove(); return 'refused'; }
    return 'kept';
  }
}

/** What the server said to one send. `recorded` = true, `already` = false (a repeat), `version` = `disclaimer_version`, `offline` = no answer, `failed` = any other answer. */
export type AckSendResult = 'recorded' | 'already' | 'version' | 'offline' | 'failed';
/** What the server holds: the versions the person acknowledged, and the time of the current one when known. Null when it could not be read. */
export interface AckRows { versions: string[]; agreedAt: string | null }

export interface DisclaimerAckPorts {
  /** The text version this build displays (CONSENT_VERSIONS.disclaimer). Never read from the server. */
  version: string;
  /** The device's one queue entry as text (the web: browser storage under `fhr.disclaimerAck`; Android: secure storage). None of these throws. */
  readQueue(): Promise<string | null>;
  writeQueue(raw: string): Promise<void>;
  removeQueue(): Promise<void>;
  /** Android only: the local memory of a confirmed acknowledgement, per account and version. */
  localFlag?: { get(accountId: string, version: string): Promise<boolean>; set(accountId: string, version: string): Promise<void> };
  token(): Promise<string | null>;
  read(token: string, accountId: string, version: string): Promise<AckRows | null>;
  /** Sends the version only: the server stamps its own time. */
  send(token: string, version: string): Promise<AckSendResult>;
  now(): string;
  /** Called once per acknowledgement the server confirmed; the caller logs the registered code `disclaimer.ack` and nothing else. */
  log?(): void;
}

export type StepCheck = { needed: boolean; agreedAt: string | null };

export function createDisclaimerAck(p: DisclaimerAckPorts) {
  const safe = async <T>(f: () => Promise<T>, d: T): Promise<T> => { try { return await f(); } catch { return d; } };

  /** Sends what is queued for this account; anything queued for another account or an old wording is deleted, never sent. */
  async function flush(accountId: string): Promise<AckSendResult | 'none'> {
    const raw = await safe(() => p.readQueue(), null);
    const token = await safe(() => p.token(), null);
    let last: AckSendResult | 'none' = 'none';
    let removed = false;
    const out = await flushQueued({
      read: () => raw, remove: () => { removed = true; }, accountId, currentVersion: p.version,
      call: async (v) => {
        if (!token) { last = 'offline'; throw new Error('offline'); }
        const r = await safe(() => p.send(token, v), 'failed' as AckSendResult);
        last = r;
        if (r === 'recorded') return true;
        if (r === 'already') return false;
        throw r === 'version' ? Object.assign(new Error('version'), { code: 'disclaimer_version' }) : new Error(r);
      },
    });
    if (removed) await safe(() => p.removeQueue(), undefined);
    if (out === 'sent') {
      await safe(async () => p.localFlag?.set(accountId, p.version), undefined);
      try { p.log?.(); } catch { /* logging never breaks the flow */ }
    }
    return out === 'none' ? 'none' : last;
  }

  return {
    version: p.version,
    flush,
    /** Asked before Home. A phone that holds the server's confirmation for this account and wording is not due, and is answered at once with no request: an app start must not wait on a network
     *  that may never answer (STORY-051). A recorded acknowledgement is never taken back, so the server has nothing to add. Without the confirmation it is the full check. */
    async due(accountId: string): Promise<boolean> {
      if (await safe(async () => (await p.localFlag?.get(accountId, p.version)) ?? false, false)) return false;
      return (await this.check(accountId)).needed;
    },
    /** Is the step due? Anything queued is sent first. A read that fails or answers nothing means the step shows. */
    async check(accountId: string): Promise<StepCheck> {
      await flush(accountId);
      const localAck = await safe(async () => (await p.localFlag?.get(accountId, p.version)) ?? false, false);
      const token = await safe(() => p.token(), null);
      const rows = token ? await safe(() => p.read(token, accountId, p.version), null) : null;
      const needed = needsDisclaimerStep({ currentVersion: p.version, acknowledged: rows ? rows.versions : null, localAck });
      // the server confirmed the acknowledgement (made on this phone or on another device): remember it here, so an offline start does not show the step again (Decision 8)
      if (rows && rows.versions.includes(p.version) && !localAck) await safe(async () => p.localFlag?.set(accountId, p.version), undefined);
      const queued = parseQueued(await safe(() => p.readQueue(), null), { accountId, currentVersion: p.version }).item;
      return { needed, agreedAt: needed ? null : agreedOnDate({ granted: rows && rows.versions.includes(p.version) ? rows.agreedAt : null, queued }) };
    },
    /**
     * "I understand". The tap is queued first (so a closed app keeps it), then sent. `done`: the step may close (recorded, repeated, or no connection: it stays queued).
     * `failed`: the server answered with an error or a refused version: the step stays and says so.
     */
    async acknowledge(accountId: string): Promise<'done' | 'failed'> {
      try { await p.writeQueue(queueAck(await safe(() => p.readQueue(), null), { accountId, textVersion: p.version, ackedAt: p.now() })); } catch { return 'failed'; }
      const r = await flush(accountId);
      return r === 'failed' || r === 'version' ? 'failed' : 'done';
    },
    /** The queue entry of every way out of the account (the stores' own clear removes it too). */
    async clear(): Promise<void> { await safe(() => p.removeQueue(), undefined); },
  };
}
export type DisclaimerAck = ReturnType<typeof createDisclaimerAck>;
