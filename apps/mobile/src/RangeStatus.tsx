import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { rangeStatusLabel, rangeStatusSpec, space, STATUS_CHIPS, type, typeCalm, typeDoctor } from '@fhr/ui';
import { useColors } from './kit.tsx';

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

const ICON = { standard: 24, calm: 32, doctor: 40 } as const;
const TEXT = { standard: type.body, calm: typeCalm.body, doctor: typeDoctor.label } as const;
const weight = (w: number) => String(w) as '400';

export interface RangeStatusProps {
  /** 'high' | 'low' | 'in_range' | 'no_range' | 'unclear'. Any other value draws "No range on report" (never in range). */
  state: string;
  marker?: string; value?: string; unit?: string; low?: string | null; high?: string | null;
  label?: string;
  size?: 'standard' | 'calm' | 'doctor';
  testId?: string;
}

/** The range status (STORY-074): icon, colour and word together, one text group that wraps at any font scale (no line limit). No state, no network, nothing logged. */
export function RangeStatus({ state, marker, value, unit, low, high, label, size = 'standard', testId = 'range-status' }: RangeStatusProps) {
  const { t } = useTranslation();
  const c = useColors();
  const spec = rangeStatusSpec(state);
  // one literal t() call per sentence, so the key checker sees each key
  const sentence = (key: string, vars: Record<string, string>): string =>
    key === 'status.label.range' ? t('status.label.range', vars) : key === 'status.label.under' ? t('status.label.under', vars) : t('status.label.over', vars);
  const word = spec.state === 'high' ? t('status.high') : spec.state === 'low' ? t('status.low') : spec.state === 'in_range' ? t('status.inRange') : spec.state === 'unclear' ? t('status.unclear') : t('status.noRange');
  const name = label ?? (marker !== undefined && value !== undefined && unit !== undefined ? rangeStatusLabel({ marker, value, unit, word, low, high }, sentence) : undefined);
  const ts = TEXT[size];
  const fg = c[spec.colorRole];
  return (
    <View testID={testId} accessible accessibilityLabel={name ?? word} style={{ flexDirection: 'row', alignItems: 'flex-start', flexShrink: 1 }}>
      <Glyph name={spec.icon} color={fg} size={ICON[size]} testID={`${testId}-icon-${spec.icon}`} />
      <Text testID={`${testId}-word`} style={{ flexShrink: 1, marginLeft: space[2], color: fg, fontSize: ts.size, lineHeight: ts.lineHeight, fontWeight: weight(ts.weight) }}>{word}</Text>
    </View>
  );
}

/** The "Unverified" and "Source deleted" chips (contract OPEN-1: same file). */
export function StatusChip({ kind, testId = 'range-status', size = 'standard' }: { kind: 'unverified' | 'sourceDeleted' | 'corrected'; testId?: string; size?: 'standard' | 'calm' | 'doctor' }) {
  const { t } = useTranslation();
  const c = useColors();
  // STORY-114: "Corrected" is drawn in the neutral style of "Unverified", with the edit mark
  const spec = kind === 'corrected' ? { ...STATUS_CHIPS.unverified, icon: 'edit' } : STATUS_CHIPS[kind];
  const ts = TEXT[size];
  const fg = c[spec.onContainerRole];
  return (
    <View testID={kind === 'corrected' ? testId : `${testId}-chip-${kind}`} style={{ flexDirection: 'row', alignItems: 'flex-start', flexShrink: 1, backgroundColor: c[spec.containerRole], borderRadius: 999, paddingHorizontal: space[2], paddingVertical: space[1] }}>
      <Glyph name={spec.icon} color={fg} cut={c[spec.containerRole]} size={ICON[size]} testID={`${testId}-chip-${kind}-icon-${spec.icon}`} />
      <Text style={{ flexShrink: 1, marginLeft: space[2], color: fg, fontSize: ts.size, lineHeight: ts.lineHeight, fontWeight: weight(ts.weight) }}>{kind === 'unverified' ? t('status.unverified') : kind === 'corrected' ? t('changes.corrected') : t('status.sourceDeleted')}</Text>
    </View>
  );
}
