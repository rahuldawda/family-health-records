import { useEffect, useRef, type ComponentRef } from 'react';
import { AccessibilityInfo, findNodeHandle, Pressable, View } from 'react-native';
import { Text } from './text.tsx';
import { useTranslation } from 'react-i18next';
import { reportRow, todayInIndia, type ActivityDocumentView } from '@fhr/core';
import { REPORT_A_REPORT_KEY, REPORT_SENTENCE_KEY, REPORT_TYPE_PHRASE_KEY, space } from '@fhr/ui';
import { formatDate } from '@fhr/i18n';
import { IconLine } from './reports/IconLine.tsx';
import { Avatar, Body, Button, Group, Screen, Title, BackButton, useColors, useScale } from './kit.tsx';
import { useRegular } from './regular-sizes.tsx';
import { EndArrow } from './Icon.tsx';
import { LoadingRows, LoadState } from './LoadState.tsx';

// Decorative marks; the words beside them carry the meaning.
const CROSS = '\u2715';
const NEWLINE = '\n';
const DOT = '\u2022'; // someone without a name

export type ActivityActor = { kind: 'member'; name: string } | { kind: 'former' } | { kind: 'system' };
export type ActivitySubject = { name: string } | { hidden: true } | null;
export interface ActivityEntry {
  id: string; at: string; action: string; actor: ActivityActor; subject?: ActivitySubject; role?: 'owner' | 'caregiver' | 'member' | 'viewer';
  /** Set only on an entry that names a report (S5-B9): the report as the reader can read it now. The person is `subject`. */
  document?: ActivityDocumentView;
  /** The actor's own emergency card. */
  own?: true;
}
export interface ActivityScreenProps {
  /** Labelled Back, for a screen that is not a tab root. */
  onBack?: () => void;
  entries: ActivityEntry[];
  status?: 'idle' | 'loading' | 'error' | 'offline';
  hasMore?: boolean;
  onLoadMore: () => void;
  onRetry: () => void;
  /** Opens the report an entry names (S5-B9). Without it report rows are plain text. */
  onOpenReport?: (documentId: string, entryId: string) => void;
  /** The entry whose report was open: TalkBack goes back to it (contract section 6). */
  returnEntry?: string | null;
}

/** SC-4 Activity (STORY-071, Android): newest first, who did what, with the date. More entries load with the "Show more" button (`activity-more`). Rows are not links in slice 3. */
export function ActivityScreen(p: ActivityScreenProps) {
  const { t } = useTranslation();
  const status = p.status ?? 'idle';
  const sorted = [...p.entries].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const sentence = (e: ActivityEntry): string => {
    const actor = e.actor.kind === 'member' ? e.actor.name : e.actor.kind === 'former' ? t('activity.former') : t('activity.system');
    const subject = e.subject && 'name' in e.subject ? e.subject.name : t('activity.someone');
    if (e.action === 'invite') return t('activity.invite', { actor });
    if (e.action === 'join') return t('activity.join', { actor });
    if (e.action === 'consent_withdraw') return t('activity.consentWithdraw', { actor });
    if (e.action === 'consent_undo') return t('activity.consentUndo', { actor });
    if (e.action === 'emergency_edit') return e.own ? t('activity.emergencySavedOwn', { actor }) : t('activity.emergencySaved', { actor, name: subject });
    if (e.action === 'export') return t('activity.export', { actor }); // written before the file is made, so it says "started" (STORY-087)
    if (e.action === 'export_saved') return t('activity.exportSaved', { actor });
    if (e.action === 'handover') return t('activity.handover', { actor });
    if (e.action === 'leave') return t('activity.leave', { actor });
    if (e.action === 'remove') return t('activity.remove', { actor });
    if (e.action === 'role_change' && e.role) {
      return { owner: t('activity.role.owner', { actor, name: subject }), caregiver: t('activity.role.caregiver', { actor, name: subject }), member: t('activity.role.member', { actor, name: subject }), viewer: t('activity.role.viewer', { actor, name: subject }) }[e.role];
    }
    return t('activity.other', { actor });
  };
  const c = useColors();
  const sc = useScale();
  const reg = useRegular(sc.calm);
  const links = useRef(new Map<string, ComponentRef<typeof Pressable> | null>());
  const back = useRef(p.returnEntry ?? null);
  useEffect(() => {
    if (status !== 'idle' || !back.current) return;
    const n = links.current.get(back.current);
    back.current = null;
    const h = n ? findNodeHandle(n) : null;
    if (h) setTimeout(() => AccessibilityInfo.setAccessibilityFocus(h), 100);
  }, [status, sorted.length]);
  /** The date on a line of its own, muted, in the same Text as the sentence: TalkBack has one stop for the entry. */
  const dated = (date: string) => <Text style={{ color: c.onSurfaceVariant }}>{NEWLINE}{date}</Text>;
  const actorOf = (e: ActivityEntry): string => (e.actor.kind === 'member' ? e.actor.name : e.actor.kind === 'former' ? t('activity.former') : t('activity.system'));
  /** The look: who it was as initials, the sentence, and the date under it; a report that can be opened ends in a chevron. TalkBack reads the same words as before. */
  const lookRow = (e: ActivityEntry, words: string, o: { open?: () => void; gone?: boolean } = {}) => {
    const date = formatDate(todayInIndia(new Date(e.at)));
    const inner = (
      <>
        <View style={{ flexGrow: 1, flexShrink: 1, paddingLeft: 52 }}>
          <Text style={{ ...sc.body, color: c.ink }}>{words}{dated(date)}</Text>
          {o.gone ? <Text testID={`activity-deleted-${e.id}`} style={{ ...sc.small, color: c.ink2 }}>{t('activity.deleted')}</Text> : null}
        </View>
        {/* drawn after the words, so the words are what the entry starts with */}
        <View style={{ position: 'absolute', left: 0, top: space[3] }}><Avatar name={e.actor.kind === 'member' ? e.actor.name : ''} {...(e.actor.kind === 'member' ? {} : { mark: DOT })} /></View>
        {o.open ? <EndArrow testID="row-chevron" /> : null}
      </>
    );
    const box = { minHeight: 64, flexDirection: 'row', alignItems: 'center', paddingVertical: space[2] } as const;
    return (
      <View key={e.id} testID={`activity-entry-${e.id}`}>
        {o.open ? <Pressable ref={(n) => { links.current.set(e.id, n); }} testID={`activity-link-${e.id}`} accessibilityRole="button" accessibilityLabel={`${words} ${date}`} onPress={o.open} style={box}>{inner}</Pressable> : <View style={box}>{inner}</View>}
      </View>
    );
  };
  const reportEntry = (e: ActivityEntry, doc: ActivityDocumentView) => {
    const person = e.subject && 'name' in e.subject ? e.subject.name : null;
    const row = reportRow({ action: e.action, documentId: doc.id, at: e.at, actor: e.actor }, { docs: doc.state === 'present' && doc.type ? { [doc.id]: { type: doc.type, inTrash: false } } : {}, personName: person });
    const type = row.typeKey ? t(REPORT_TYPE_PHRASE_KEY[row.typeKey]) : t(REPORT_A_REPORT_KEY);
    const r = { link: row.link, text: row.sentence === 'other' ? t('activity.other', { actor: actorOf(e) }) : t(REPORT_SENTENCE_KEY[row.sentence], { actor: actorOf(e), type, person: person ?? t('activity.someone') }) };
    const openReport = p.onOpenReport;
    if (sc.look) return lookRow(e, r.text, { ...(r.link === 'report' && openReport ? { open: () => openReport(doc.id, e.id) } : {}), gone: r.link === 'deleted' });
    const date = formatDate(todayInIndia(new Date(e.at)));
    if (r.link === 'report' && p.onOpenReport) {
      const open = p.onOpenReport;
      return (
        <View key={e.id} testID={`activity-entry-${e.id}`}>
          <Pressable ref={(n) => { links.current.set(e.id, n); }} testID={`activity-link-${e.id}`} accessibilityRole="button" accessibilityLabel={`${r.text} ${date}`} onPress={() => open(doc.id, e.id)} style={{ minHeight: reg.row, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space[4], paddingVertical: space[3] }}>
            <Text style={[sc.body, { flex: 1 }]}><Text style={{ color: c.primary, textDecorationLine: 'underline' }}>{r.text}</Text>{dated(date)}</Text>
            <View testID="row-chevron" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ width: 10, height: 10, marginLeft: space[3], borderTopWidth: 2, borderRightWidth: 2, borderColor: c.onSurfaceVariant, transform: [{ rotate: '45deg' }] }} />
          </Pressable>
        </View>
      );
    }
    return (
      <View key={e.id} testID={`activity-entry-${e.id}`} style={{ minHeight: reg.row, justifyContent: 'center', paddingHorizontal: space[4], paddingTop: space[4] }}>
        <Body>{r.text}{dated(date)}</Body>
        {r.link === 'deleted' ? <IconLine icon={CROSS} name="remove" testID={`activity-deleted-${e.id}`} style={[sc.body, { color: c.onSurfaceVariant, marginBottom: space[2] }]}>{t('activity.deleted')}</IconLine> : null}
      </View>
    );
  };
  return (
    <Screen header={p.onBack ? <BackButton onPress={p.onBack} /> : undefined}>
      <Title testID="activity-title">{t('activity.title')}</Title>
      {status === 'loading' ? sorted.length === 0 ? <LoadingRows words={t('common.loading')}><Body muted live>{t('common.loading')}</Body></LoadingRows> : <Body muted live>{t('common.loading')}</Body> : null}
      {status === 'offline' ? <Body muted live>{t('activity.offline')}</Body> : null}
      {status === 'error' ? <LoadState retryTestID="activity-retry" onRetry={p.onRetry}><Button kind="outlined" testID="activity-retry" label={t('common.tryAgain')} onPress={p.onRetry} /></LoadState> : null}
      {status === 'idle' && sorted.length === 0 ? <Body testID="activity-empty" muted>{t('activity.empty')}</Body> : null}
      {status === 'idle' || status === 'loading' ? <Group>{sorted.map((e) => e.document ? reportEntry(e, e.document) : sc.look ? lookRow(e, sentence(e)) : (
        <View key={e.id} testID={`activity-entry-${e.id}`} style={{ minHeight: reg.row, justifyContent: 'center', paddingHorizontal: space[4], paddingTop: space[4] }}>
          <Body>{sentence(e)}{dated(formatDate(todayInIndia(new Date(e.at))))}</Body>
        </View>
      ))}</Group> : null}
      {p.hasMore ? <Button kind="outlined" testID="activity-more" label={t('activity.more')} onPress={p.onLoadMore} /> : null}
      <Body testID="activity-footer" muted>{t('activity.footer')}</Body>
    </Screen>
  );
}
