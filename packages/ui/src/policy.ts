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

export const policyShort: string[] = [t('policy.short.s1'), t('policy.short.s2'), t('policy.short.s3'), t('policy.short.s4'), t('policy.short.s5')];

const p = (key: string): PolicyBlock => ({ kind: 'p', key });

export const policySections: PolicySection[] = [
  { id: 'who', title: t('policy.who.title'), blocks: [p(t('policy.who.body'))] },
  {
    id: 'what', title: t('policy.what.title'),
    blocks: [
      p(t('policy.what.p1')), p(t('policy.what.p2')), p(t('policy.what.p3')), p(t('policy.what.p4')), p(t('policy.what.p5')),
      p(t('policy.what.p6')), p(t('policy.what.p7')), p(t('policy.what.p8')), p(t('policy.what.p9')),
      p(t('policy.what.why')), p(t('policy.what.never')), p(t('consent.what.promise')),
    ],
  },
  {
    id: 'family', title: t('policy.family.title'),
    blocks: [{ kind: 'strong', key: t('consent.family.title') }, p(t('policy.family.body')), { kind: 'roles' }, p(t('consent.family.leave'))],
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
      p(t('consent.where.noAiWeb')),
      p(t('consent.where.regions')),
    ],
  },
  {
    id: 'keep', title: t('policy.keep.title'),
    blocks: [p(t('policy.keep.p1')), p(t('policy.keep.p2')), p(t('policy.keep.p3')), p(t('policy.keep.p4')), p(t('policy.keep.p5')), p(t('policy.keep.p6')), p(t('policy.keep.p7'))],
  },
  { id: 'helpers', title: t('policy.helpers.title'), blocks: [p(t('policy.helpers.body'))] },
  {
    id: 'choices', title: t('policy.choices.title'),
    blocks: [
      { kind: 'ul', keys: [t('policy.choices.c1'), t('policy.choices.c2'), t('policy.choices.c3')] },
      { kind: 'deleteLink', key: t('policy.choices.delete') },
      p(t('policy.choices.complain')),
    ],
  },
  { id: 'children', title: t('policy.children.title'), blocks: [p(t('policy.children.body')), p(t('policy.children.adult'))] },
  { id: 'breach', title: t('policy.breach.title'), blocks: [p(t('policy.breach.body'))] },
  { id: 'device', title: t('policy.device.title'), blocks: [p(t('policy.device.body'))] },
  { id: 'changes', title: t('policy.changes.title'), blocks: [p(t('policy.changes.body'))] },
];

/** Role lines for the family section and the family-visibility consent screen. */
export const roleKeys: { name: string; meaning: string }[] = [
  { name: t('consent.role.owner.name'), meaning: t('consent.role.owner.meaning') },
  { name: t('consent.role.caregiver.name'), meaning: t('consent.role.caregiver.meaning') },
  { name: t('consent.role.member.name'), meaning: t('consent.role.member.meaning') },
  { name: t('consent.role.viewer.name'), meaning: t('consent.role.viewer.meaning') },
];

/** Keys for one role's name and meaning, by role word (the screens translate them with their own i18n instance). */
export type RoleWord = 'owner' | 'caregiver' | 'member' | 'viewer';
export const roleNameKey: Record<RoleWord, string> = {
  owner: t('consent.role.owner.name'), caregiver: t('consent.role.caregiver.name'), member: t('consent.role.member.name'), viewer: t('consent.role.viewer.name'),
};
export const roleMeaningKey: Record<RoleWord, string> = {
  owner: t('consent.role.owner.meaning'), caregiver: t('consent.role.caregiver.meaning'), member: t('consent.role.member.meaning'), viewer: t('consent.role.viewer.meaning'),
};
