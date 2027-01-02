import { useRef, type ComponentRef, type Ref } from 'react';
import { Pressable, View, type TextStyle } from 'react-native';
import { Text } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import { keepSign, cardLabel, changeSentence, lineRowOf, newerSentence, rangeLine, type SummaryCard as Card, type TextEnv } from '@fhr/core';
import { formatDate } from '@fhr/i18n';
import { size as targets, space, summaryWords, typeCalm } from '@fhr/ui';
import { Button, useColors } from '../kit.tsx';
import { RangeLine } from '../RangeLine.tsx';
import { RangeStatus, StatusChip } from '../RangeStatus.tsx';
import { SummaryGlyph } from './Glyph.tsx';
import { asText, useRegular, useRadius } from '../regular-sizes.tsx';

const CHANGE_ICON = { up: 'trending_up', down: 'trending_down', same: 'trending_flat' } as const;
const weight = (w: number) => String(w) as TextStyle['fontWeight'];

/** The words of a card come from the app's own `t` (a translation can reorder them) and the app's date format. */
export function useTextEnv(): TextEnv {
  const { t } = useTranslation();
  return { t: summaryWords((key, vars) => t(key, vars ?? {}) as string), formatDate };
}

/**
 * One test on Home (STORY-028 AC-1 to AC-5, AC-7). The card is ONE accessibility stop with the contract's label; what is inside it is hidden from TalkBack by one wrapper.
 * No line limit, no shrinking and no fixed height on any text: the value uses `type.value` (Calm `type.calm.value`) in sp, so the system font scale applies and the unit wraps under it.
 */
export type CardNode = ComponentRef<typeof View>;
export function SummaryCardView({ card, look, onOpen, onSee, online = true, cardRef, onLayout }: { card: Card; look: 'standard' | 'calm'; onOpen?: () => void; /** "See on report" (AC-8): a second target under the card, never inside it; `node` takes TalkBack focus back. */ onSee?: (node: unknown) => void; online?: boolean; cardRef?: Ref<CardNode>; onLayout?: () => void }) {
  const radius = useRadius();
  const seeNode = useRef<unknown>(null);
  const env = useTextEnv();
  const { t } = useTranslation();
  const c = useColors();
  const k = card.code;
  const calm = look === 'calm';
  const reg = useRegular(calm);
  const ts = calm ? typeCalm : reg.type;
  const words = rangeLine(card, env);
  const range = words === null ? null : keepSign(words);
  const change = changeSentence(card, env);
  const line = lineRowOf(card);
  const label = cardLabel(card, env);
  const newer = newerSentence(card, env);
  const small = { color: c.onSurface, fontSize: ts.bodySmall.size, lineHeight: ts.bodySmall.lineHeight, fontWeight: weight(ts.bodySmall.weight) } as const;
  const body = { color: c.onSurface, fontSize: ts.body.size, lineHeight: ts.body.lineHeight, fontWeight: weight(ts.body.weight) } as const;
  const mid = { color: c.onSurface, fontSize: ts.title.size, lineHeight: ts.title.lineHeight, fontWeight: weight(ts.title.weight) } as const;
  const inner = (
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ alignItems: 'flex-start' }}>
      <Text testID={`summary-name-${k}`} style={mid}>{card.name}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', marginTop: space[1] }}>
        <Text testID={`summary-value-${k}`} style={{ color: c.onSurface, fontSize: ts.value.size, lineHeight: ts.value.lineHeight, fontWeight: weight(ts.value.weight), fontVariant: ['tabular-nums'], marginRight: space[1] }}>{card.valueText}</Text>
        <Text testID={`summary-unit-${k}`} style={mid}>{card.unit}</Text>
      </View>
      {card.reportedText !== null ? <Text testID={`summary-reported-${k}`} style={[small, { marginTop: space[1] }]}>{t('summary.reportedAs', { value: card.reportedText, unit: card.reportedUnit ?? '' })}</Text> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', marginTop: space[2], gap: space[2] }}>
        <RangeStatus none={!!card.unread} hollow={card.unverified} state={card.status} size={calm ? 'calm' : 'standard'} testId={`summary-status-${k}`} sourceDeleted={card.sourceDeleted} deletedIds={{ words: `summary-deleted-${k}`, chip: `summary-chip-${k}-chip-sourceDeleted` }} />
        {card.unverified ? <View testID={`summary-unverified-${k}`}><StatusChip kind="unverified" size={calm ? 'calm' : 'standard'} testId={`summary-chip-${k}`} /></View> : null}
      </View>
      {line !== null ? <View style={{ alignSelf: 'stretch', marginTop: space[2] }}><RangeLine {...line} unverified={card.unverified} look={look} testId={`summary-rangeline-${k}`} /></View> : null}
      {range !== null ? <Text testID={`summary-range-${k}`} style={[body, { marginTop: space[2] }]}>{range}</Text> : null}
      <Text testID={`summary-date-${k}`} style={[small, asText(ts.caption), { marginTop: space[1] }]}>{env.formatDate(card.date)}</Text>
      {change !== null ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', marginTop: space[1] }}>
          {card.change && card.change.kind !== 'first' ? <View style={{ marginRight: space[2] }}><SummaryGlyph name={CHANGE_ICON[card.change.kind]} color={c.onSurface} size={calm ? 28 : 24} testID={`summary-change-${k}-icon-${CHANGE_ICON[card.change.kind]}`} /></View> : null}
          <Text testID={`summary-change-${k}`} style={[body, { flexShrink: 1 }]}>{change}</Text>
        </View>
      ) : null}
      {newer !== null ? <Text testID={`summary-newer-${k}`} style={[body, { marginTop: space[1] }]}>{newer}</Text> : null}
    </View>
  );
  const panel = { borderRadius: radius.md, backgroundColor: c.surfaceContainer, marginBottom: space[3] } as const;
  const see = onSee && card.source ? onSee : null;
  // with "See on report" the panel is drawn round both, and the card keeps only its own padding
  const style = { minHeight: calm ? 96 : targets.target, padding: calm ? space[5] : space[4], ...(see ? { borderRadius: radius.md } : panel) };
  const main = onOpen
    ? <Pressable ref={cardRef} accessible accessibilityRole="button" accessibilityLabel={label} testID={`summary-card-${k}`} onPress={onOpen} onLayout={onLayout} style={style}>{inner}</Pressable>
    : <View ref={cardRef} accessible accessibilityLabel={label} testID={`summary-card-${k}`} onLayout={onLayout} style={style}>{inner}</View>;
  if (!see) return main;
  return (
    <View style={panel}>
      {main}
      <View style={{ alignItems: 'flex-start', paddingHorizontal: (calm ? space[5] : space[4]) - 2, paddingBottom: space[2] }}>
        <Button
          kind="text" flush testID={`summary-see-${k}`} label={t('trends.details.see')} hint={t('reports.values.seeName', { test: card.name, date: env.formatDate(card.date) })}
          disabled={!online} focusRef={(node) => { seeNode.current = node; }} onPress={() => see(seeNode.current)}
        />
        {online ? null : <Text style={[small, { marginHorizontal: 2 }]}>{t('family.needsConnection')}</Text>}
      </View>
    </View>
  );
}
