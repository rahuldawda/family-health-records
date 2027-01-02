import { useRef, type ComponentRef } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from './text.tsx';
import { useTranslation } from 'react-i18next';
import type { UiMode } from '@fhr/core';
import { space, typeCalm } from '@fhr/ui';
import { AppearanceGroups } from './AppearanceChoice.tsx';
import { BackButton, Body, Button, Screen, Title, useColors } from './kit.tsx';
import { useFocusKey, useMissing } from './missing.ts';
import { asText, LookSizes, useRegular, useRadius } from './regular-sizes.tsx';
import { useWordsRoom } from './text-scale.tsx';
import { stillPress } from './still-press.ts';

export interface LookChoiceScreenProps {
  /** "setup": the step after About you, Standard scale, no Back and no way out. "settings": the same choice from Settings, with the current look selected. */
  variant: 'setup' | 'settings';
  selected: UiMode | null;
  /** Kept for the protected STORY-072 test that passes it; the screens never set it. */
  saving?: boolean;
  onSelect: (mode: UiMode) => void;
  onSubmit: () => void;
  /** Settings variant only: leave without changing. */
  onBack?: () => void;
  /** Settings variant only: the person's current look is Calm, so the cards use the Calm text size and height (setup always uses the Standard scale). */
  calm?: boolean;
}

const CARD_MIN_HEIGHT = 120;
const CARD_MIN_HEIGHT_CALM = 144;

/** CM-1 How would you like the app to look? (STORY-072, Android). Two radio cards, each drawn in the sizes of its own look; nothing is chosen until the person chooses; it only changes their own look. */
export function LookChoiceScreen(p: LookChoiceScreenProps) {
  const radius = useRadius();
  const { t } = useTranslation();
  const c = useColors();
  const setup = p.variant === 'setup';
  const missing = useMissing(p.selected === null ? { field: 'look', words: t('calm.look.reason') } : null);
  const firstCard = useRef<ComponentRef<typeof View>>(null);
  useFocusKey(firstCard, missing.key('look'));
  const big = !setup && (p.calm ?? false);
  const reg = useRegular(big);
  // Each card is a sample of its look (STORY-129): Calm's words have Calm's real size, so that a person who needs it sees it at once. Someone in Calm sees both cards in it, as before.
  const sample = {
    calm: { head: big ? typeCalm.body : typeCalm.title, text: typeCalm.body },
    standard: { head: big ? typeCalm.body : reg.type.title, text: big ? typeCalm.body : reg.type.body },
  };
  // at large text the words go under the picture and take the whole card, so none is split
  const under = useWordsRoom(7 * typeCalm.body.size);
  const room = big ? { flexGrow: 1, width: 0 } : under;
  const disabled = p.saving ?? false;
  const card = (mode: UiMode, name: string, hint: string | null) => {
    const on = p.selected === mode;
    const { head: words, text: line } = sample[mode];
    return (
      <Pressable
        key={mode} ref={mode === 'calm' ? firstCard : undefined} accessibilityRole="radio" accessibilityState={{ checked: on }} testID={`look-choice-${mode}`} {...stillPress(() => p.onSelect(mode))}
        style={{ minHeight: big ? CARD_MIN_HEIGHT_CALM : CARD_MIN_HEIGHT, flexDirection: 'row', flexWrap: big ? 'nowrap' : 'wrap', rowGap: space[3], alignItems: 'center', padding: space[4], marginBottom: space[3], borderRadius: radius.md, borderWidth: on ? 3 : 2, borderColor: on ? c.primary : 'transparent', backgroundColor: on ? c.primaryContainer : c.surfaceContainer }}
      >
        <View testID={`look-picture-${mode}`} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ width: 72, height: 96, marginRight: space[4], padding: space[1], borderRadius: radius.md, borderWidth: 2, borderColor: c.outline, backgroundColor: c.surface, justifyContent: 'flex-end' }}>
          {/* The same shape on web: a bar of tab blocks along the bottom; Calm has 3 large tabs and one big button above them, Standard has 4 small tabs. */}
          {mode === 'calm' ? <View style={{ flex: 1, marginBottom: space[1], borderRadius: radius.xs, backgroundColor: c.outline }} /> : null}
          <View style={{ flexDirection: 'row' }}>
            {(mode === 'calm' ? [0, 1, 2] : [0, 1, 2, 3]).map((i) => (
              <View key={i} style={{ flex: 1, height: mode === 'calm' ? 24 : 12, marginLeft: i === 0 ? 0 : space[1], borderRadius: radius.xs, backgroundColor: c.outline }} />
            ))}
          </View>
        </View>
        <View style={room}>
          {/* Calm keeps the phone's own font: its card shows that too */}
          <LookSizes calm={big || mode === 'calm'}>
          <Text style={{ color: c.onSurface, ...asText(words), fontWeight: '700' }}>{name}</Text>
          {hint ? <Text style={{ color: c.onSurfaceVariant, ...asText(line) }}>{hint}</Text> : null}
          {on ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: space[1] }}>
              <Text importantForAccessibility="no" accessibilityElementsHidden style={{ color: c.primary, fontSize: line.size, marginRight: space[2] }}>{t('common.iconTick')}</Text>
              <Text testID={`look-selected-${mode}`} importantForAccessibility="no" accessibilityElementsHidden style={{ color: c.primary, fontSize: line.size, fontWeight: '700' }}>{t('calm.look.selected')}</Text>
            </View>
          ) : null}
          </LookSizes>
        </View>
      </Pressable>
    );
  };
  return (
    <Screen
      header={!setup && p.onBack ? <BackButton testID="look-back" onPress={p.onBack} /> : undefined}
      footer={(
        <>
          {missing.words ? <Body testID="look-reason" muted live>{missing.words}</Body> : null}
          <Button kind="primary" testID="look-submit" label={p.saving ? t('family.saving') : setup ? t('common.continue') : t('calm.look.save')} disabled={disabled} onPress={() => { if (!missing.ask()) p.onSubmit(); }} />
        </>
      )}
    >
      {/* From Settings the screen is named like its row, and holds Colours and Mode too (STORY-102); the setup step asks its question and has neither. */}
      <Title testID="look-title">{setup ? t('calm.look.title') : t('calm.look.row')}</Title>
      {setup ? null : <Text style={{ color: c.onSurfaceVariant, ...asText(big ? typeCalm.bodySmall : reg.type.bodySmall), marginBottom: space[2] }}>{t('appearance.look.heading')}</Text>}
      <View accessibilityRole="radiogroup" accessibilityLabel={setup ? t('calm.look.title') : t('appearance.look.heading')}>
        {card('calm', t('calm.look.calm.name'), t('calm.look.calm.hint'))}
        {card('standard', t('calm.look.standard.name'), null)}
      </View>
      {setup ? <Body testID="look-note" muted>{t('calm.look.note')}</Body> : p.calm ? <AppearanceGroups calm={big} /> : null}
    </Screen>
  );
}
