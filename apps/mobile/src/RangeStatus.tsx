import { View } from 'react-native';
import { Text } from './text.tsx';
import { useTranslation } from 'react-i18next';
import { radius, rangeStatusLabel, rangeStatusSpec, space, STATUS_CHIPS, typeCalm, typeDoctor, type ColorRole, type TypeStyle } from '@fhr/ui';
import { useColors } from './kit.tsx';
import { useRegular } from './regular-sizes.tsx';
import { useLook } from './look.ts';
import { StatusWord } from './StatusMark.tsx';

/** Icons drawn from plain Views (no font glyph, no text), as the Calm icons are. One colour, hidden from TalkBack; the word beside them is the label. Names: contract S5-B6. */
function Glyph({ name, color, size, testID, cut }: { name: string; color: string; size: number; testID: string; /** The colour behind the glyph: "help" is then a filled disc with the mark cut out ("help_outline" stays a ring). */ cut?: string }) {
  const k = size / 24;
  const n = (v: number) => v * k;
  const abs = (left: number, top: number, w: number, h: number, extra: object = {}) => ({ position: 'absolute' as const, left: n(left), top: n(top), width: n(w), height: n(h), ...extra });
  const bw = n(2.5);
  let parts;
  if (name === 'arrow_upward') {
    parts = (<><View style={abs(11, 8, 2.5, 13, { backgroundColor: color })} /><View style={abs(6, 3, 12, 12, { borderTopWidth: bw, borderLeftWidth: bw, borderColor: color, transform: [{ rotate: '45deg' }] })} /></>);
  } else if (name === 'arrow_downward') {
    parts = (<><View style={abs(11, 3, 2.5, 13, { backgroundColor: color })} /><View style={abs(6, 9, 12, 12, { borderBottomWidth: bw, borderRightWidth: bw, borderColor: color, transform: [{ rotate: '45deg' }] })} /></>);
  } else if (name === 'check_circle') {
    parts = (<><View style={abs(2, 2, 20, 20, { borderWidth: bw, borderColor: color, borderRadius: n(10) })} /><View style={abs(8, 6.5, 6, 10, { borderBottomWidth: bw, borderRightWidth: bw, borderColor: color, transform: [{ rotate: '45deg' }] })} /></>);
  } else if (name === 'help' && cut !== undefined) {
    parts = (<><View style={abs(2, 2, 20, 20, { backgroundColor: color, borderRadius: n(10) })} /><View style={abs(9, 6, 6, 6, { borderWidth: bw, borderColor: cut, borderRadius: n(3) })} /><View style={abs(11, 11.5, 2.5, 3.5, { backgroundColor: cut })} /><View style={abs(11, 16.5, 2.5, 2.5, { backgroundColor: cut, borderRadius: n(1.5) })} /></>);
  } else if (name === 'help' || name === 'help_outline') {
    parts = (<><View style={abs(2, 2, 20, 20, { borderWidth: bw, borderColor: color, borderRadius: n(10) })} /><View style={abs(9, 6, 6, 6, { borderWidth: bw, borderColor: color, borderRadius: n(3) })} /><View style={abs(11, 14, 2.5, 3, { backgroundColor: color })} /><View style={abs(11, 18, 2.5, 2.5, { backgroundColor: color, borderRadius: n(1.5) })} /></>);
  } else if (name === 'link_off') {
    parts = (<><View style={abs(2, 8, 9, 8, { borderWidth: bw, borderColor: color, borderRadius: n(4) })} /><View style={abs(13, 8, 9, 8, { borderWidth: bw, borderColor: color, borderRadius: n(4) })} /><View style={abs(1, 11, 22, 2.5, { backgroundColor: color, transform: [{ rotate: '-45deg' }] })} /></>);
  } else if (name === 'edit') {
    parts = (<><View style={abs(9, 3, 6, 15, { borderWidth: bw, borderColor: color, transform: [{ rotate: '45deg' }] })} /><View style={abs(3, 20, 18, 2.5, { backgroundColor: color })} /></>);
  } else {
    parts = <View style={abs(4, 11, 16, 2.5, { backgroundColor: color })} />;
  }
  return <View testID={testID} accessibilityElementsHidden importantForAccessibility="no" style={{ width: size, height: size }}>{parts}</View>;
}

/** The pill's sizes (tokens.md 3): icon, word, and padding top/bottom and sides. */
const PILL = {
  standard: { icon: 18, text: null, v: 4, h: 12 }, // the word: the caption of the person's look (STORY-129)
  calm: { icon: 24, text: typeCalm.bodySmall, v: 6, h: 14 },
  doctor: { icon: 40, text: typeDoctor.label, v: 8, h: 16 },
} as const;
const pillBox = (size: keyof typeof PILL, fill: string) => ({ flexDirection: 'row' as const, flexWrap: 'wrap' as const, alignItems: 'flex-start' as const, alignSelf: 'flex-start' as const, flexShrink: 1, maxWidth: '100%' as const, backgroundColor: fill, borderRadius: radius.full, paddingVertical: PILL[size].v, paddingHorizontal: PILL[size].h });
const wordStyle = (word: TypeStyle, color: string) => ({ flexShrink: 1, marginLeft: space[2], color, fontSize: word.size, lineHeight: word.lineHeight, fontWeight: '700' as const });
const useWord = (size: keyof typeof PILL): TypeStyle => { const caption = useRegular().type.caption; return PILL[size].text ?? caption; };

export interface RangeStatusProps {
  /** The report prints a range that decides nothing (core `unreadRange`): no status at all, drawn or spoken; only "Source deleted" stays when it is true. */
  none?: boolean;
  /** 'high' | 'low' | 'in_range' | 'no_range' | 'unclear'. Any other value draws "No range on report" (never in range). */
  state: string;
  marker?: string; value?: string; unit?: string; low?: string | null; high?: string | null;
  label?: string;
  size?: 'standard' | 'calm' | 'doctor';
  testId?: string;
  /** The value's report was removed: said inside this pill, so there is no second one (STORY-106 AC1). */
  sourceDeleted?: boolean;
  /** Nobody checked the value: the look draws its mark hollow. The word "Unverified" stands beside it (StatusChip). */
  hollow?: boolean;
  /** The look: at the reading size. */
  large?: boolean;
  /** Test ids for those words, where a screen already has its own. */
  deletedIds?: { words?: string; chip?: string };
}

/** The range status (STORY-074): icon, colour and word together, one text group that wraps at any font scale (no line limit). No state, no network, nothing logged. */
export function RangeStatus({ state, marker, value, unit, low, high, label, size = 'standard', testId = 'range-status', sourceDeleted, deletedIds, none, hollow, large }: RangeStatusProps) {
  const look = useLook();
  const { t } = useTranslation();
  const c = useColors();
  const text = useWord(size);
  const spec = rangeStatusSpec(state);
  // one literal t() call per sentence, so the key checker sees each key
  const sentence = (key: string, vars: Record<string, string>): string =>
    key === 'status.label.range' ? t('status.label.range', vars) : key === 'status.label.under' ? t('status.label.under', vars) : t('status.label.over', vars);
  const word = spec.state === 'high' ? t('status.high') : spec.state === 'low' ? t('status.low') : spec.state === 'in_range' ? t('status.inRange') : spec.state === 'unclear' ? t('status.unclear') : t('status.noRange');
  const name = label ?? (marker !== undefined && value !== undefined && unit !== undefined ? rangeStatusLabel({ marker, value, unit, word, low, high }, sentence) : undefined);
  const fg = c[spec.colorRole];
  const onFill = c[`${spec.colorRole}OnContainer` as ColorRole];
  const fill = c[`${spec.colorRole}Container` as ColorRole];
  const gone = STATUS_CHIPS.sourceDeleted;
  const chipId = deletedIds?.chip ?? `${testId}-chip-sourceDeleted`;
  if (size !== 'doctor') {
    const own = look && size === 'standard' ? null : { text };
    if (none) return sourceDeleted ? <StatusChip kind="sourceDeleted" size={size} testId={chipId.replace(/-chip-sourceDeleted$/, '')} /> : null;
    return (
      <View testID={testId} accessible accessibilityLabel={sourceDeleted ? [name ?? word, t('status.sourceDeleted')].join(', ') : name ?? word} style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space[3] }}>
        <StatusWord {...own} large={large} state={spec.state} hollow={hollow} word={word} testID={`${testId}-word`} markID={`${testId}-icon-${spec.icon}`} />
        {sourceDeleted ? <View testID={chipId}><StatusWord {...own} state="" word={t('status.sourceDeleted')} testID={deletedIds?.words} /></View> : null}
      </View>
    );
  }
  if (none) return sourceDeleted ? <StatusChip kind="sourceDeleted" size={size} testId={chipId.replace(/-chip-sourceDeleted$/, '')} /> : null;
  const deleted = sourceDeleted ? (
    <View testID={chipId} style={{ flexDirection: 'row', alignItems: 'flex-start', flexShrink: 1, marginLeft: space[2] }}>
      <Glyph name={gone.icon} color={fg} size={PILL[size].icon} testID={`${chipId}-icon-${gone.icon}`} />
      <Text style={wordStyle(text, onFill)}>{t('status.sourceDeleted')}</Text>
    </View>
  ) : null;
  return (
    <View testID={testId} accessible accessibilityLabel={sourceDeleted ? [name ?? word, t('status.sourceDeleted')].join(', ') : name ?? word} style={pillBox(size, fill)}>
      <Glyph name={spec.icon} color={fg} size={PILL[size].icon} testID={`${testId}-icon-${spec.icon}`} />
      <Text testID={`${testId}-word`} style={wordStyle(text, onFill)}>{word}</Text>
      {deleted && deletedIds?.words ? <View testID={deletedIds.words} style={{ flexShrink: 1 }}>{deleted}</View> : deleted}
    </View>
  );
}

/** The "Unverified", "Source deleted", "Corrected" and "Typed by hand" chips (contract OPEN-1: same file). */
export function StatusChip({ kind, testId = 'range-status', size = 'standard', large }: { large?: boolean; kind: 'unverified' | 'sourceDeleted' | 'corrected' | 'typed'; testId?: string; size?: 'standard' | 'calm' | 'doctor' }) {
  const { t } = useTranslation();
  const c = useColors();
  const text = useWord(size);
  // STORY-114: "Corrected" is drawn in the neutral style of "Unverified", with the edit mark
  const look = useLook();
  const said = kind === 'unverified' ? t('status.unverified') : kind === 'corrected' ? t('changes.corrected') : kind === 'typed' ? t('checkAll.typed') : t('status.sourceDeleted');
  if (size !== 'doctor') return <View testID={kind === 'corrected' ? testId : `${testId}-chip-${kind}`}><StatusWord {...(look && size === 'standard' ? null : { text })} large={large} state="" word={said} /></View>;
  const spec = STATUS_CHIPS[kind];
  return (
    <View testID={kind === 'corrected' ? testId : `${testId}-chip-${kind}`} style={pillBox(size, c[spec.containerRole])}>
      <Glyph name={spec.icon} color={c[spec.colorRole]} cut={c[spec.containerRole]} size={PILL[size].icon} testID={`${testId}-chip-${kind}-icon-${spec.icon}`} />
      <Text style={wordStyle(text, c[spec.onContainerRole])}>{said}</Text>
    </View>
  );
}
