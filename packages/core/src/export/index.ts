// STORY-087 (S4-9): "Download my data" and the owner's "Export the family's records". Built on the device from reads the account may already make (RLS decides what
// the ports return; this module narrows further, never widens) and signed links, one file at a time, as a stream. It makes no request of its own: every read,
// link, download, log entry and byte written goes through a port. Nothing here logs a name, id or value: only registered event codes. Contract: docs/testing/s4/S4-9.md.
import { todayInIndia } from '../age.ts';
import { CONTACT_LABEL } from '../insights/emergency-card.ts';
import { correctionEntry, type ChangeRow } from './corrections.ts';
import type { ArchiveWriter } from './zip.ts';

export type { ArchiveWriter } from './zip.ts';
export { createZipArchive, ZipError } from './zip.ts';

export type ExportScope = 'mine' | 'family';
export type ExportErrorCode = 'offline' | 'owner_only' | 'log_failed' | 'archive_too_large' | 'unavailable' | 'failed';

export class ExportError extends Error {
  readonly code: ExportErrorCode;
  constructor(code: ExportErrorCode) { super(code); this.name = 'ExportError'; this.code = code; }
}

/** The family export is offered to the owner only. Anything else, including an unknown role, is not. The routine checks the role again from the server. */
export const ownerExportOffered = (role: unknown): boolean => role === 'owner';

export interface ExportMe { accountId: string; role: string; groupId: string; ownProfileId: string | null; displayName: string; email: string }
interface Profile { id: string; group_id: string; full_name: string; [k: string]: unknown }
interface Doc { id: string; profile_id: string; uploaded_by: string | null; doc_type: string; doc_date: string | null; mime_type: string; deleted_at: string | null; object_key?: unknown; storage_provider?: unknown; sha256?: unknown; [k: string]: unknown }
interface Value { id: string; profile_id: string; [k: string]: unknown }
interface CardRow { profile_id: string; blood_group: string | null; allergies: string[]; conditions: string[]; medicines: string[]; contact_name: string | null; contact_relationship: string | null; contact_phone: string | null; contact_told_at: string | null; updated_at: string; [k: string]: unknown }
interface Activity { id: string; group_id: string; actor_account_id: string | null; [k: string]: unknown }

export interface ExportPorts {
  source: {
    me(): Promise<ExportMe>;
    profiles(): Promise<Profile[]>;
    documents(): Promise<Doc[]>;
    labValues(): Promise<Value[]>;
    activity(): Promise<Activity[]>;
    // Every read is required here, so that no real source can leave one out: the file would say "none" for something that was never read. At run time `runExport` still takes a source
    // without the next three, only for the fakes of older tests.
    emergencyCards(): Promise<CardRow[]>;
    /** The history of corrections (change_history). */
    changeHistory(): Promise<ChangeRow[]>;
    /** The ids of the people whose consent is withdrawn and who wait for deletion. Asked for the family export only, which leaves them out (OD-049). It throws when that cannot be read, or not in full: never an empty list. */
    withdrawnProfiles(): Promise<string[]>;
    fileLink(documentId: string): Promise<string | null>;
  };
  openFile(url: string): Promise<AsyncIterable<Uint8Array>> | AsyncIterable<Uint8Array>;
  writer: ArchiveWriter;
  onProgress(p: { done: number; total: number }): void;
  /** Optional: the number of files that will be fetched, known once the scope is applied and before the first file (so a screen can say "Adding report 1 of N" at once). */
  onTotal?(total: number): void;
  recordExport(scope: 'family'): Promise<void>;
  log(event: string, fields?: Record<string, unknown>): void;
  now(): Date;
}

export interface ExportResult { files: number; missing: { document_id: string }[] }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EXT: Record<string, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const MAX_ENTRIES = 65_535;
const enc = new TextEncoder();
const json = (v: unknown) => enc.encode(`${JSON.stringify(v, null, 2)}\n`);

function readme(scope: ExportScope, date: string, missing: number): string {
  const lines = [
    scope === 'family' ? 'Family Health Records: the family export' : 'Family Health Records: your data',
    `Made on ${date}, on your own device. It was not stored on our servers.`,
    '',
    scope === 'family'
      ? 'This file holds your family\'s health records. Keep it private: store it in a safe place, ideally encrypted, and share it with no one.'
      : 'This file holds your own health records. Keep it private.',
    '',
    'Files',
    '- README.txt: this page.',
    '- account.json: your account details.',
    '- membership.json: your place in the family and your role.',
    scope === 'family' ? '- profiles.json: the people in this copy.' : '- profile.json: your own profile.',
    ...(scope === 'mine' ? ['- documents-for-others.json: reports you added for other people: only the type, the date and the person\'s name.'] : []),
    '- documents.json: the details of each report (type, date, lab or hospital, doctor).',
    '- documents/<profile id>/<document id>.<pdf|jpg|png|webp>: each report as it was stored.',
    '- lab_values.json: the test results. verification_status says whether a person confirmed it. source_deleted is true when the report it came from was deleted; the result was kept.',
    '- emergency_cards.json: ' + (scope === 'family' ? 'the emergency cards of the people in this copy.' : 'your emergency card.') + ' A card may name an emergency contact, a person who is not a user of this app.',
    '- activity.json: ' + (scope === 'family' ? 'the family\'s activity log, at most the last 12 months.' : 'your entries in the activity log, at most the last 12 months.'),
    '- corrections.json: ' + (scope === 'family' ? 'the corrections of results of the people in this copy' : 'every correction of your results') + ', newest first: the old and the new value, who changed it, when and why.',
    '- missing.json: reports whose file could not be fetched' + (missing > 0 ? ` (${missing} missing this time; try again).` : ' (none this time).'),
    '',
    'Not everything the app keeps is in this file. Not included are, for example: reports in the Trash, the words the app read from each page, the record of who agreed to what, storage details, other families, and what the app needs to run (sign-in details, settings).',
    scope === 'family' ? 'People whose consent was withdrawn are not in this copy.' : 'Reports other people added for themselves are not in this file.',
  ];
  return lines.join('\n') + '\n';
}

// STORY-112 AC7: a value removed on request (docs/ops/REMOVAL.md) is left as an empty `rejected` row, and is in no download. A signed-in writer can insert
// a row with empty text, so the value, marker and date must be empty too. A person's own "Not a test result" keeps what was read and stays.
const removedOnRequest = (v: Value) => v['verification_status'] === 'rejected' && v['raw_text'] === '' && [v['value_original'], v['marker_code'], v['taken_on']].every((x) => x == null);

const isOffline = (e: unknown) => e instanceof TypeError;

export async function runExport(scope: ExportScope, ports: ExportPorts): Promise<ExportResult> {
  const { source, writer } = ports;
  const started = ports.now().getTime();
  const fail = async (code: ExportErrorCode): Promise<never> => {
    ports.log('export.failed', { errorCode: code });
    try { await writer.abort(); } catch { /* the archive is already unusable */ }
    throw new ExportError(code);
  };
  const reading = async <T>(p: Promise<T>): Promise<T> => { try { return await p; } catch (e) { return fail(isOffline(e) ? 'offline' : 'failed'); } };

  const me = await reading(source.me());
  if (scope === 'family' && !ownerExportOffered(me.role)) return fail('owner_only');

  const [allProfiles, allDocs, allValues, allActivity, allCards, allChanges] = await reading(Promise.all([source.profiles(), source.documents(), source.labValues(), source.activity(), source.emergencyCards ? source.emergencyCards() : Promise.resolve([] as CardRow[]), source.changeHistory ? source.changeHistory() : Promise.resolve([] as ChangeRow[])]));
  // OD-049 (STORY-087 AC13): nobody whose consent is withdrawn is in a new family copy. Every list below goes through `inGroup`, so leaving the person out of `profiles` leaves out all that is theirs.
  // Asked only when there is somebody it can be about: a person with a sign-in is never on that list.
  const withdrawnAmong = async (people: Profile[]): Promise<ReadonlySet<string>> =>
    new Set(scope === 'family' && people.some((p) => typeof p['account_id'] !== 'string') && typeof source.withdrawnProfiles === 'function' ? await source.withdrawnProfiles() : []);
  const family = allProfiles.filter((p) => p.group_id === me.groupId);
  const withdrawn = await reading(withdrawnAmong(family)); // after the rows, so that a withdrawal during those reads counts
  const profiles = family.filter((p) => !withdrawn.has(p.id));
  const inGroup = new Set(profiles.map((p) => p.id));
  const own = me.ownProfileId;
  // an upload that never finished is not a report (the nightly job removes it): neither it nor a value read from it is exported
  const unfinished = new Set(allDocs.filter((d) => d['status'] === 'uploading').map((d) => d.id));
  const live = allDocs.filter((d) => inGroup.has(d.profile_id) && !d.deleted_at && !unfinished.has(d.id));
  const docs = scope === 'family' ? live : live.filter((d) => d.profile_id === own);
  const values = allValues.filter((v) => !removedOnRequest(v) && inGroup.has(v.profile_id) && (scope === 'family' || v.profile_id === own) && !(typeof v['document_id'] === 'string' && unfinished.has(v['document_id'])));
  const theirDocs = new Set(allDocs.filter((d) => withdrawn.has(d.profile_id)).map((d) => d.id));
  const actors = new Map(profiles.flatMap((p) => (typeof p.account_id === 'string' ? [[p.account_id, p.full_name] as const] : [])));
  // Somebody with a sign-in who asked for deletion has withdrawn too, and is on no list: the row rules hide their profile, not the log's ids of it. So an entry about anybody who is not in the copy stays out.
  const aboutSomeoneLeftOut = (a: Activity) => (typeof a['profile_id'] === 'string' && !inGroup.has(a['profile_id'])) || (typeof a['target_account_id'] === 'string' && !actors.has(a['target_account_id'])) || theirDocs.has(String(a['document_id']));
  const activity = allActivity.filter((a) => a.group_id === me.groupId && (scope === 'family' ? !aboutSomeoneLeftOut(a) : a.actor_account_id === me.accountId));
  const names = new Map(profiles.map((p) => [p.id, p.full_name]));
  // the card of each person in scope, only the listed fields; the contact is labelled and the account that saved the card is not named (compliance 5)
  const cards = allCards.filter((c) => inGroup.has(c.profile_id) && (scope === 'family' || c.profile_id === own)).map((c) => ({
    profile_id: c.profile_id, profile_name: names.get(c.profile_id) ?? '', blood_group: c.blood_group, allergies: c.allergies, conditions: c.conditions, medicines: c.medicines,
    contact: { label: CONTACT_LABEL, name: c.contact_name, relationship: c.contact_relationship, phone: c.contact_phone, told_at: c.contact_told_at }, updated_at: c.updated_at,
  }));

  const corrections = allChanges.filter((c) => inGroup.has(c.profile_id) && (scope === 'family' || c.profile_id === own))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .map((c) => correctionEntry(c, names.get(c.profile_id) ?? '', c.actor_account_id ? actors.get(c.actor_account_id) : undefined));

  if (docs.length + 11 > MAX_ENTRIES) return fail('archive_too_large');

  if (scope === 'family') {
    try { await ports.recordExport('family'); } catch { return fail('log_failed'); }
  }
  ports.log('export.started', { count: docs.length });

  const strip = ({ object_key: _k, storage_provider: _p, sha256: _h, ...rest }: Doc) => rest;
  const missing: { document_id: string }[] = [];
  let files = 0;
  try {
    await writer.add('account.json', json({ id: me.accountId, display_name: me.displayName, email: me.email }));
    await writer.add('membership.json', json({ group_id: me.groupId, role: me.role, own_profile_id: own }));
    if (scope === 'family') await writer.add('profiles.json', json(profiles));
    else {
      await writer.add('profile.json', json(profiles.find((p) => p.id === own) ?? null));
      const others = live.filter((d) => d.uploaded_by === me.accountId && d.profile_id !== own)
        .map((d) => ({ doc_type: d.doc_type, doc_date: d.doc_date, profile_name: names.get(d.profile_id) ?? '' }));
      await writer.add('documents-for-others.json', json(others));
    }
    await writer.add('documents.json', json(docs.map(strip)));
    await writer.add('lab_values.json', json(values));
    await writer.add('activity.json', json(activity));
    await writer.add('emergency_cards.json', json(cards));
    await writer.add('corrections.json', json(corrections));

    let done = 0;
    ports.onTotal?.(docs.length);
    for (const d of docs) {
      const ext = EXT[d.mime_type];
      let stream: AsyncIterable<Uint8Array> | null = null;
      if (ext && UUID.test(d.id) && UUID.test(d.profile_id)) {
        try {
          const url = await source.fileLink(d.id);
          if (url) stream = await ports.openFile(url);
        } catch (e) { if (e instanceof ExportError) throw e; stream = null; }
      }
      if (stream) {
        await writer.add(`documents/${d.profile_id}/${d.id}.${ext}`, stream);
        files += 1;
      } else {
        missing.push({ document_id: d.id });
        ports.log('export.file_missing');
      }
      done += 1;
      ports.onProgress({ done, total: docs.length });
    }

    await writer.add('missing.json', json(missing));
    await writer.add('README.txt', enc.encode(readme(scope, todayInIndia(ports.now()), missing.length)));
    // A consent withdrawn while the file was being made: what is written cannot be taken out of it, so there is no file. The next one leaves the person out.
    // Somebody with a sign-in is then no longer among the profiles that can be read.
    const since = await withdrawnAmong(profiles);
    const still = scope === 'family' ? new Set((await source.profiles()).map((p) => p.id)) : inGroup;
    if (profiles.some((p) => since.has(p.id) || !still.has(p.id))) throw new ExportError('failed');
    await writer.close();
  } catch (e) {
    return fail(e instanceof ExportError ? e.code : isOffline(e) ? 'offline' : 'failed');
  }
  ports.log('export.finished', { count: files, durationMs: Math.max(0, ports.now().getTime() - started) });
  return { files, missing };
}
