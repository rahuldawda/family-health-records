import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { size, space } from '@fhr/ui';
import { Icon } from './Icon.tsx';
import { Button, Sheet, useColors, useScale } from './kit.tsx';
import { Text } from './text.tsx';

/** The "?" beside the first heading of a page with bars, and what it opens (docs/clinical/range-bar.md, point 2; components.md section 4). `id` begins the ids: "summary" gives "summary-bars-help". */
export function AboutBars({ id }: { id: string }) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable testID={`${id}-bars-help`} accessibilityRole="button" accessibilityLabel={t('look.about')} onPress={() => setOpen(true)} style={{ width: size.target, height: size.target, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="help" color={c.ink3} />
      </Pressable>
      {open ? (
        <Sheet onClose={() => setOpen(false)}>
          <Text testID={`${id}-bars-title`} accessibilityRole="header" style={{ ...sc.label, color: c.ink, fontWeight: '500', marginBottom: space[2] }}>{t('look.about')}</Text>
          <Text testID={`${id}-bars-text`} style={{ ...sc.body, color: c.ink }}>{t('look.bars')}</Text>
          <Button kind="outlined" testID={`${id}-bars-close`} label={t('person.sheet.close')} onPress={() => setOpen(false)} />
        </Sheet>
      ) : null}
    </>
  );
}

/** A heading of a group with the "?" beside it: 32 above its words and 8 below, as every heading, though the "?" is 48 high. */
export function BarsHeading({ id, words, testID }: { id: string; words: string; testID?: string }) {
  const c = useColors();
  const sc = useScale();
  const air = (size.target - sc.label.lineHeight) / 2;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: size.target, marginTop: sc.gap.section - air, marginBottom: space[2] - air }}>
      <Text testID={testID} accessibilityRole="header" style={{ ...sc.label, color: c.ink, fontWeight: '500', flexShrink: 1 }}>{words}</Text>
      <AboutBars id={id} />
    </View>
  );
}
