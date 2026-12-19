// The structure of the privacy policy, shared by the web page and the in-app screen so the words exist once (the catalogue).
// `t` here is only a key marker: it returns the key, so packages/i18n/src/check-keys.ts sees the key as used, and the apps
// translate it with their own i18n instance.
const t = (key: string): string => key;

export type PolicyBlock =
  | { kind: 'p' | 'strong'; key: string }
  | { kind: 'ul'; keys: string[] }
  | { kind: 'roles' }
  | { kind: 'defs'; items: { title: string; body: string }[] }
  | { kind: 'deleteLink'; key: string };

export interface PolicySection { id: string; title: string; blocks: PolicyBlock[] }

export const policyShort: string[] = [t('policy.short.s1'), t('policy.short.s2'), t('policy.short.s3'), t('policy.short.s4')];

export const policySections: PolicySection[] = [
  {
    id: 'what', title: t('policy.what.title'),
    blocks: [
      { kind: 'ul', keys: [t('consent.what.b1'), t('consent.what.b2'), t('consent.what.b3'), t('consent.what.b4')] },
      { kind: 'p', key: t('consent.what.why') },
      { kind: 'p', key: t('consent.what.promise') },
    ],
  },
  {
    id: 'family', title: t('policy.family.title'),
    blocks: [
      { kind: 'strong', key: t('consent.family.title') },
      { kind: 'p', key: t('consent.family.body') },
      { kind: 'roles' },
      { kind: 'p', key: t('consent.family.leave') },
    ],
  },
  {
    id: 'where', title: t('policy.where.title'),
    blocks: [
      {
        kind: 'defs',
        items: [
          { title: t('consent.where.files.title'), body: t('consent.where.files.body') },
          { title: t('consent.where.db.title'), body: t('consent.where.db.body') },
          { title: t('consent.where.phone.title'), body: t('consent.where.phone.body') },
          { title: t('consent.where.browser.title'), body: t('consent.where.browser.body') },
          { title: t('consent.where.backup.title'), body: t('consent.where.backup.body') },
          { title: t('consent.where.noAi.title'), body: t('consent.where.noAi.body') },
        ],
      },
      { kind: 'p', key: t('consent.where.noAiWeb') },
      { kind: 'p', key: t('consent.where.regions') },
    ],
  },
  {
    id: 'keep', title: t('policy.keep.title'),
    blocks: [{ kind: 'p', key: t('policy.keep.p1') }, { kind: 'p', key: t('policy.keep.p2') }, { kind: 'p', key: t('policy.keep.p3') }],
  },
  { id: 'helpers', title: t('policy.helpers.title'), blocks: [{ kind: 'p', key: t('policy.helpers.body') }] },
  {
    id: 'choices', title: t('policy.choices.title'),
    blocks: [
      { kind: 'ul', keys: [t('policy.choices.c1'), t('policy.choices.c2'), t('policy.choices.c3')] },
      { kind: 'deleteLink', key: t('policy.choices.delete') },
      { kind: 'p', key: t('policy.choices.complain') },
    ],
  },
  { id: 'children', title: t('policy.children.title'), blocks: [{ kind: 'p', key: t('policy.children.body') }] },
  {
    id: 'device', title: t('policy.device.title'),
    blocks: [{ kind: 'p', key: t('consent.read.body') }, { kind: 'strong', key: t('consent.read.bold') }],
  },
  { id: 'changes', title: t('policy.changes.title'), blocks: [{ kind: 'p', key: t('policy.changes.body') }] },
];

/** Role lines for the family section and the family-visibility consent screen. */
export const roleKeys: { name: string; meaning: string }[] = [
  { name: t('consent.role.owner.name'), meaning: t('consent.role.owner.meaning') },
  { name: t('consent.role.caregiver.name'), meaning: t('consent.role.caregiver.meaning') },
  { name: t('consent.role.member.name'), meaning: t('consent.role.member.meaning') },
  { name: t('consent.role.viewer.name'), meaning: t('consent.role.viewer.meaning') },
];
