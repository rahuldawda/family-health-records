// STORY-102 (Android): the Colours and Mode groups of "How the app looks" (docs/design/appearance.md section 2). A choice applies at once; there is
// no Save for them. Each group is a radiogroup named by its heading; the whole row is the target.
import { Pressable, View } from 'react-native';
import { Text } from './text.tsx';
import { useTranslation } from 'react-i18next';
import { PALETTE_CHOICES, type ColourMode, type PaletteChoice } from '@fhr/core';
import { cardSize, palettes, radius, size, space, typeCalm } from '@fhr/ui';
import { useAppearance } from './appearance.tsx';
import { useColors, useScale } from './kit.tsx';
import { CardFace } from './emergency/CardFace.tsx';
import { useLook } from './look.ts';
import { stillPress } from './still-press.ts';
import { useWordsRoom } from './text-scale.tsx';
import { useRegular, useRadius } from './regular-sizes.tsx';

const paletteNames = (t: ReturnType<typeof useTranslation>['t']): Record<PaletteChoice, string> =>
  ({ green: t('appearance.colours.green'), wine: t('appearance.colours.wine'), blue: t('appearance.colours.blue'), graphite: t('appearance.colours.graphite') });

/** A drawn sample of one palette in the mode now in effect: no words, no data, hidden from TalkBack. */
function Preview({ palette, big }: { palette: PaletteChoice; big: boolean }) {
  const radius = useRadius();
  const { resolved } = useAppearance();
  const p = palettes[palette][resolved];
  return (
    <View testID={`appearance-preview-${palette}`} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ width: big ? 112 : 96, height: big ? 64 : 56, padding: space[2], borderWidth: 1, borderColor: p.outline, borderRadius: radius.sm, backgroundColor: p.surface }}>
      <View style={{ flex: 1, justifyContent: 'space-around', paddingHorizontal: space[2], borderRadius: radius.xs, backgroundColor: p.surfaceContainer }}>
        <View style={{ height: 12, justifyContent: 'center' }}>
          <View style={{ height: 2, backgroundColor: p.outline }} />
          <View style={{ position: 'absolute', left: '25%', width: '50%', height: 12, borderWidth: 1.5, borderColor: p.outline, backgroundColor: p.chartBandFill }} />
        </View>
        <View style={{ width: '50%', height: 8, borderRadius: radius.full, backgroundColor: p.accent }} />
      </View>
    </View>
  );
}

/** The look: each theme as a small real card, and light or dark as one bar of three (docs/design/look/components.md section 3). A choice works at once. */
function LookAppearance() {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const a = useAppearance();
  const names = paletteNames(t);
  const heading = (words: string) => <Text accessibilityRole="header" style={{ ...sc.label, fontWeight: '500', color: c.ink, marginTop: sc.gap.section, marginBottom: space[3] }}>{words}</Text>;
  const failed = (on: boolean) => <View accessibilityLiveRegion="polite">{on ? <Text style={{ ...sc.body, color: c.ink, marginTop: space[2] }}>{t('appearance.saveFailed')}</Text> : null}</View>;
  const modes: [ColourMode, string][] = [['system', t('appearance.mode.system')], ['light', t('appearance.mode.light')], ['dark', t('appearance.mode.dark')]];
  const { width, height } = cardSize.choice;
  return (
    <View>
      {heading(t('appearance.colours.heading'))}
      <View accessibilityRole="radiogroup" accessibilityLabel={t('appearance.colours.heading')} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2], marginLeft: -6 }}>
        {PALETTE_CHOICES.map((v) => {
          const on = a.palette === v;
          return (
            <Pressable key={v} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={names[v]} testID={`appearance-palette-${v}`} {...stillPress(() => a.choose('palette', { palette: v }))} style={{ alignItems: 'center', minHeight: size.target }}>
              <View testID={on ? `appearance-selected-${v}` : undefined} style={{ padding: 4, borderWidth: 2, borderColor: on ? c.ink : 'transparent', borderRadius: radius.control + 6 }}>
                <CardFace testID={`appearance-preview-${v}`} small theme={v} width={width} drawn={height} at={[width * 0.75, height * 0.28, height * 0.52]} radius={radius.control}><View style={{ height: height - cardSize.sideCorner }} /></CardFace>
              </View>
              <Text importantForAccessibility="no" style={{ ...sc.body, color: on ? c.ink : c.ink2, fontWeight: on ? '500' : '400', marginTop: space[1] }}>{names[v]}</Text>
            </Pressable>
          );
        })}
      </View>
      {failed(a.unsaved === 'palette')}
      {heading(t('appearance.mode.heading'))}
      <View accessibilityRole="radiogroup" accessibilityLabel={t('appearance.mode.heading')} style={{ flexDirection: 'row', flexWrap: 'wrap', padding: space[1], borderRadius: radius.control, backgroundColor: c.hover }}>
        {modes.map(([v, words]) => {
          const on = a.mode === v;
          return (
            <Pressable key={v} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={words} testID={`appearance-mode-${v}`} {...stillPress(() => a.choose('mode', { mode: v }))} style={{ flexGrow: 1, minHeight: size.target, paddingHorizontal: space[2], alignItems: 'center', justifyContent: 'center', borderRadius: 6, backgroundColor: on ? c.surfaceContainer : 'transparent' }}>
              <Text testID={on ? `appearance-selected-${v}` : undefined} style={{ ...sc.body, color: on ? c.ink : c.ink2, fontWeight: on ? '500' : '400' }}>{words}</Text>
            </Pressable>
          );
        })}
      </View>
      {failed(a.unsaved === 'mode')}
      <Text testID="appearance-note" style={{ ...sc.small, color: c.ink3, marginTop: space[2] }}>{t('appearance.note')}</Text>
    </View>
  );
}

export function AppearanceGroups({ calm }: { calm: boolean }) {
  const look = useLook() && !calm;
  return look ? <LookAppearance /> : <CalmAppearance calm={calm} />;
}

function CalmAppearance({ calm }: { calm: boolean }) {
  const radius = useRadius();
  const { t } = useTranslation();
  const c = useColors();
  const a = useAppearance();
  const words120 = useWordsRoom(120);
  const mark = calm ? 28 : 24;
  const reg = useRegular(calm);
  const scale = calm ? typeCalm : reg.type;
  const body = { fontSize: scale.body.size, lineHeight: scale.body.lineHeight };
  const small = { fontSize: scale.bodySmall.size, lineHeight: scale.bodySmall.lineHeight };

  const row = (value: string, words: string, on: boolean, pick: () => void, group: 'palette' | 'mode', first: boolean, preview?: PaletteChoice) => (
    <Pressable
      key={value} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={words} testID={`appearance-${group}-${value}`} {...stillPress(pick)}
      // the preview moves under the words when the text is large
      style={{ minHeight: calm ? 72 : reg.row, flexDirection: 'row', flexWrap: 'wrap', rowGap: space[2], alignItems: 'center', paddingVertical: space[3], borderTopWidth: first ? 0 : 1, borderTopColor: c.outlineVariant }}
    >
      <View style={{ ...words120, width: words120.width + mark + space[3], flexDirection: 'row', alignItems: 'center' }}>
        <View importantForAccessibility="no" style={{ width: mark, height: mark, marginRight: space[3], borderRadius: radius.full, borderWidth: 2, borderColor: on ? c.primary : c.outline, alignItems: 'center', justifyContent: 'center' }}>
          {on ? <View style={{ width: calm ? 14 : 12, height: calm ? 14 : 12, borderRadius: radius.full, backgroundColor: c.accent }} /> : null}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.onSurface, ...body }}>{words}</Text>
          {on ? <Text testID={`appearance-selected-${value}`} importantForAccessibility="no" accessibilityElementsHidden style={{ color: c.primary, ...body, fontWeight: '700' }}>{t('appearance.selected')}</Text> : null}
        </View>
      </View>
      {preview ? <Preview palette={preview} big={calm} /> : null}
    </Pressable>
  );
  const group = (heading: string, rows: React.ReactNode, failed: boolean) => (
    <View>
      <Text style={{ color: c.onSurfaceVariant, ...small, marginTop: reg.gap.section, marginBottom: space[2] }}>{heading}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={heading} style={{ paddingHorizontal: space[4], borderRadius: radius.md, backgroundColor: c.surfaceContainer }}>{rows}</View>
      {/* The live region is there before the message, so TalkBack reads it when it arrives. */}
      <View accessibilityLiveRegion="polite">
        {failed ? <Text style={{ color: c.onSurface, ...body, marginTop: space[2] }}>{t('common.iconInfo')} {t('appearance.saveFailed')}</Text> : null}
      </View>
    </View>
  );

  const names = paletteNames(t);
  const paletteRows = PALETTE_CHOICES.map((p): [PaletteChoice, string] => [p, names[p]]);
  const modeRows: [ColourMode, string][] = [['system', t('appearance.mode.system')], ['light', t('appearance.mode.light')], ['dark', t('appearance.mode.dark')]];
  return (
    <View>
      {group(t('appearance.colours.heading'), paletteRows.map(([v, words], i) => row(v, words, a.palette === v, () => a.choose('palette', { palette: v }), 'palette', i === 0, v)), a.unsaved === 'palette')}
      {group(t('appearance.mode.heading'), modeRows.map(([v, words], i) => row(v, words, a.mode === v, () => a.choose('mode', { mode: v }), 'mode', i === 0)), a.unsaved === 'mode')}
      <Text testID="appearance-note" style={{ color: c.onSurfaceVariant, ...small, marginTop: space[3] }}>{t('appearance.note')}</Text>
    </View>
  );
}

/** Line 3 of the Settings row: "Green, same as device". */
export function useAppearanceLine(): string {
  const { t } = useTranslation();
  const { palette, mode } = useAppearance();
  return t('appearance.row.value', {
    palette: paletteNames(t)[palette],
    mode: mode === 'light' ? t('appearance.mode.light') : mode === 'dark' ? t('appearance.mode.dark') : t('appearance.mode.systemInline'),
  });
}
