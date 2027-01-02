// STORY-132 AC7 (docs/design/look/components.md section 6): the emergency card as a card. Short: the blood group stands in the rosette. Long (three or more allergies, a long one, a long name or contact, or large text): a small
// rosette at the top right, the blood group in large words, and the card grows. With large text the letters stand in the card itself, never smaller than at normal text. Nothing is cut, scrolled inside or counted away. Calm draws the same card in its own sizes and the phone's own font (section 8).
import { useMemo, type ReactNode } from 'react';
import { useWindowDimensions, View, type TextStyle } from 'react-native';
import { Path, Svg } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import type { EmergencyCardInput } from '@fhr/core';
import { cardSize, fontFamily, radius, radiusInCalm, space, typeCalm, typeLook, type TypeStyle } from '@fhr/ui';
import { useColors } from '../kit.tsx';
import { useStacked, useSide } from '../look.ts';
import { asText } from '../regular-sizes.tsx';
import { useWordCut } from '../text-scale.tsx';
import { Text, textFamily } from '../text.tsx';
import { CardFace } from './CardFace.tsx';
import { rosettePath } from './rosette.ts';

const AB0 = /^(AB|A|B|O)([+-])$/;
/** "B positive", "AB negative"; anything else ("Unknown", an older entry) as it is. */
function useBloodWords(): (group: string) => string {
  const { t } = useTranslation();
  return (group) => { const m = AB0.exec(group); return !m ? group : m[2] === '+' ? t('look.phone.bloodPositive', { group: m[1]! }) : t('look.phone.bloodNegative', { group: m[1]! }); };
}

/** The engraving, `r` its radius (its outer curve goes 5% beyond the one it is given); the same drawing twice, dark a little lower right, then light. */
function Rosette({ r }: { r: number }) {
  const c = useColors();
  const box = 2 * r + 2;
  const mid = box / 2;
  const fine = r > 80;
  const d = useMemo(() => rosettePath(mid, mid, r / 1.05, fine), [mid, r, fine]);
  return (
    <Svg width={box} height={box} viewBox={`0 0 ${box} ${box}`} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Path d={d} transform="translate(0.8 0.8)" fill="none" stroke={c.cardDark} strokeWidth={0.7} />
      <Path d={d} fill="none" stroke={c.cardPrint} strokeWidth={0.7} />
    </Svg>
  );
}

/** The blood group of the long card at least, in text that follows the text size (STORY-051 AC4). */
const WORDS_LOOK: TextStyle = { ...asText(typeLook.bloodSmall), fontFamily: fontFamily.android.display };
const WORDS_CALM: TextStyle = { ...asText(typeCalm.value), fontWeight: '700' };
const LEAST = { look: typeLook.bloodSmall.size, calm: typeCalm.value.size } as const;
/** The letters as drawn for normal text, and larger once text of the least size would be: large text never makes them smaller. The phone does not scale them a second time. */
export function lettersAt(group: string, calm: boolean, fontScale: number): TypeStyle {
  const drawn = group.startsWith('AB') ? typeLook.bloodPhoneAb : typeLook.bloodPhone;
  const size = Math.max(drawn.size, Math.round((calm ? LEAST.calm : LEAST.look) * fontScale));
  return { ...drawn, size, lineHeight: size };
}

/** The letters with a drawn plus or minus: the font's own signs are too thin to be told apart at a glance. The element round it says them in words. */
function BloodLetters({ group, style }: { group: string; style: TypeStyle }) {
  const c = useColors();
  const [, letters, sign] = AB0.exec(group)!;
  const s = style.size * 0.5;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      {/* the size given is the size drawn: in the rosette it is the drawing's, in the card of large text lettersAt() has grown it already */}
      <Text maxFontSizeMultiplier={1} style={{ ...asText(style), fontFamily: fontFamily.android.display, color: c.cardInk }}>{letters}</Text>
      <Svg width={s} height={s} viewBox="0 0 1 1" style={{ marginLeft: style.size * 0.07, marginTop: style.size * -0.2 }}><Path d={sign === '+' ? 'M0 .5H1M.5 0V1' : 'M0 .5H1'} stroke={c.cardInk} strokeWidth={0.19} fill="none" /></Svg>
    </View>
  );
}

/** "500 mg" stays together. */
const together = (s: string): string => s.replace(/(\d) (mg|mcg|units?|ml|g|IU)\b/gi, '$1\u00a0$2');

/** Words that are drawn smaller once the phone had to cut one of them in two (large text on a narrow phone). */
function Whole({ children, style, small, testID, header }: { children: string; style: TextStyle; small: TextStyle; testID?: string; header?: boolean }) {
  const word = useWordCut(children);
  return <Text testID={testID} accessibilityRole={header ? 'header' : undefined} onTextLayout={word.onTextLayout} style={word.cut ? { ...style, ...small, fontWeight: '500' } : style}>{children}</Text>;
}

const COMMA = ', ';
interface Styles { name: TextStyle; quiet: TextStyle; entry: TextStyle; text: TextStyle; phone: TextStyle; words: TextStyle }
const LOOK: Styles = { name: asText(typeLook.title), quiet: asText(typeLook.quiet), entry: asText(typeLook.title), text: asText(typeLook.text), phone: { ...asText(typeLook.phoneNumber), ...textFamily }, words: { ...asText(typeLook.bloodWordsPhone), fontWeight: '500' } };
const CALM: Styles = { name: { ...asText(typeCalm.headline), fontWeight: '700' }, quiet: asText(typeCalm.bodySmall), entry: { ...asText(typeCalm.title), fontWeight: '700' }, text: asText(typeCalm.body), phone: asText(typeCalm.titleLarge), words: asText(typeCalm.body) };

/** Two allergies of one line each, and a name and a contact of one line, fit the short card. */
const isLong = (name: string, card: EmergencyCardInput, calm: boolean) =>
  card.allergies.length > 2 || card.allergies.some((a) => a.length > 24) || name.length > (calm ? 32 : 17) || card.contact.name.length + card.contact.relationship.length > 38;
const SMALL = 56;

export function EmergencyCard({ name, about, card, calm }: { name: string; /** Under or beside the name: the date of birth, in Calm the age. */ about: string | null; card: EmergencyCardInput; calm: boolean }) {
  const { t } = useTranslation();
  const c = useColors();
  const blood = useBloodWords();
  const stacked = useStacked();
  const { width: windowWidth, fontScale } = useWindowDimensions();
  const side = useSide();
  const width = Math.min(windowWidth - 2 * side, 480);
  const inside = width < 340 ? space[4] : cardSize.tall.inside;
  const s = calm ? CALM : LOOK;
  const long = stacked || isLong(name, card, calm);
  const group = card.bloodGroup ?? '';
  const drawn = AB0.test(group);
  const notRecorded = t('emergency.notRecorded');
  const ink = { color: c.cardInk } as const;
  const quiet = { ...s.quiet, color: c.cardInk2 } as const;
  const head = (words: string, count: number) => <Text accessibilityRole="header" style={quiet}>{count > 2 ? t('look.phone.counted', { heading: words, count }) : words}</Text>;
  const R = Math.min(calm ? 124 : 150, (width - 2 * inside) / 2);
  const entry = { ...s.entry, ...ink } as const;
  const many = card.allergies.length > 2;
  const who = card.contact;
  const noContact = who.name === '' && who.relationship === '' && who.phone === '';
  const said = (label: string, value: string) => t('common.labelValue', { label, value });
  const gap = (label: string, id: string) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space[2], marginTop: 2 }}><Text style={quiet}>{label}</Text><Text testID={id} accessibilityLabel={said(label, notRecorded)} style={{ ...s.text, ...ink }}>{notRecorded}</Text></View>;

  const nameText = <Whole testID="ec-title" header style={{ ...s.name, ...ink, flexShrink: 1 }} small={s.text}>{name}</Whole>;
  const aboutText = about === null ? null : <Text style={quiet}>{about}</Text>;
  const bloodSpoken = t('common.labelValue', { label: t('emergency.bloodGroup'), value: group === '' ? notRecorded : blood(group) });

  const rest: ReactNode = (
    <>
      {head(t('emergency.allergies'), card.allergies.length)}
      <View testID="ec-allergies">
        {(card.allergies.length === 0 ? [notRecorded] : card.allergies).map((x, n) => <Whole key={`${n}-${x}`} style={many ? { ...entry, paddingVertical: 3 } : entry} small={s.text}>{together(x)}</Whole>)}
      </View>
      <View testID="ec-contact" style={{ marginTop: calm ? space[4] : 20 }}>
        {head(t('emergency.contactHeading'), 0)}
        {noContact ? <Text testID="ec-contact-name" style={entry}>{notRecorded}</Text> : (
          <>
            {/* "Ravi, son" and the number need no label to be understood, so TalkBack alone hears their labels; a part that is missing keeps its label before "Not recorded" (STORY-122) */}
            {who.name || who.relationship ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 2 }}>
                {/* the comma belongs to the name: a relationship that goes to the next line does not begin with it */}
                {who.name ? (
                  <View style={{ flexDirection: 'row', flexShrink: 1 }}>
                    <Text testID="ec-contact-name" accessibilityLabel={said(t('emergency.contactName'), who.name)} style={{ ...s.text, ...ink, flexShrink: 1 }}>{who.name}</Text>
                    {who.relationship ? <Text importantForAccessibility="no" accessibilityElementsHidden style={{ ...s.text, ...ink, alignSelf: 'flex-end' }}>{COMMA}</Text> : null}
                  </View>
                ) : null}
                {who.relationship ? <Text testID="ec-contact-relationship" accessibilityLabel={said(t('emergency.relationship'), who.relationship)} style={{ ...s.text, ...ink }}>{who.relationship}</Text> : null}
              </View>
            ) : null}
            {who.name ? null : gap(t('emergency.contactName'), 'ec-contact-name')}
            {who.relationship ? null : gap(t('emergency.relationship'), 'ec-contact-relationship')}
            {who.phone ? <Text testID="ec-contact-phone" accessibilityLabel={said(t('emergency.phone'), who.phone)} style={{ ...s.phone, ...ink, marginTop: space[1] }}>{who.phone}</Text> : gap(t('emergency.phone'), 'ec-contact-phone')}
          </>
        )}
      </View>
    </>
  );

  return (
    <CardFace testID="ec-face" width={width} radius={calm ? radiusInCalm.surface : radius.surface} style={{ alignSelf: 'center', marginTop: space[1] }}>
      <View style={{ paddingHorizontal: inside, paddingTop: calm ? space[5] : 20, paddingBottom: 28 }}>
        {long ? (
          <>
            <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ position: 'absolute', top: space[5], right: inside, width: 2 * SMALL, height: 2 * SMALL, alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ position: 'absolute', left: -1, top: -1 }}><Rosette r={SMALL} /></View>
              {drawn && !stacked ? <BloodLetters group={group} style={typeLook.bloodTiny} /> : null}
            </View>
            <View style={stacked || calm ? { paddingTop: 2 * SMALL + space[4] } : { paddingRight: 2 * SMALL + space[3], minHeight: 2 * SMALL + space[2] }}>{nameText}{aboutText}</View>
            <View testID="ec-blood-group" accessible accessibilityLabel={bloodSpoken} style={{ marginVertical: 20 }}>
              <Text style={quiet}>{t('emergency.bloodGroup')}</Text>
              {drawn && stacked ? <View style={{ marginVertical: space[2] }}><BloodLetters group={group} style={lettersAt(group, calm, fontScale || 1)} /></View> : null}
              {drawn && !stacked ? <Whole style={{ ...(calm ? WORDS_CALM : WORDS_LOOK), ...ink }} small={s.entry}>{blood(group)}</Whole> : <Text style={entry}>{group === '' ? notRecorded : blood(group)}</Text>}
            </View>
            {rest}
          </>
        ) : (
          <>
            <View style={calm ? null : { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space[4] }}>{nameText}{aboutText}</View>
            <View testID="ec-blood-group" accessible accessibilityLabel={bloodSpoken} style={{ height: 2 * R, marginTop: calm ? space[4] : space[5], alignItems: 'center', justifyContent: 'center' }}>
              <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center' }}><Rosette r={R} /></View>
              <Text style={quiet}>{t('emergency.bloodGroup')}</Text>
              {/* the letter fills its line at the top and has room below it: moved down, it stands clear of the words above and the whole stays as high */}
              {drawn ? <View testID="ec-blood-letters" style={calm ? null : { marginTop: space[2], marginBottom: -space[2] }}><BloodLetters group={group} style={AB0.exec(group)![1] === 'AB' ? typeLook.bloodPhoneAb : typeLook.bloodPhone} /></View> : null}
              <Text style={{ ...(drawn ? s.words : s.entry), ...ink, textAlign: 'center', maxWidth: R * 1.04 }}>{group === '' ? notRecorded : blood(group)}</Text>
            </View>
            <View style={{ marginTop: calm ? space[3] : 6 }}>{rest}</View>
          </>
        )}
      </View>
    </CardFace>
  );
}

/** Conditions and medicines below the card: beside each other only while every entry is short. */
export function CardLists({ card, calm }: { card: EmergencyCardInput; calm: boolean }) {
  const { t } = useTranslation();
  const c = useColors();
  const stacked = useStacked();
  const { width } = useWindowDimensions();
  const two = !calm && !stacked && width >= 340 && [...card.conditions, ...card.medicines].every((x) => x.length <= 24);
  const list = (heading: string, id: string, items: string[]) => (
    <View style={calm ? { backgroundColor: c.surfaceContainer, borderRadius: radiusInCalm.surface, padding: space[5], marginTop: space[3] } : { width: two ? '46%' : '100%', flexGrow: two ? 1 : 0, marginTop: two ? 0 : space[5] }}>
      <Text accessibilityRole="header" style={calm ? { ...asText(typeCalm.title), fontWeight: '700', color: c.ink } : { ...asText(typeLook.quiet), color: c.ink3, marginBottom: 2 }}>{!calm && items.length > 2 ? t('look.phone.counted', { heading, count: items.length }) : heading}</Text>
      <View testID={id}>{(items.length === 0 ? [t('emergency.notRecorded')] : items).map((x, n) => <Text key={`${n}-${x}`} style={{ ...asText(calm ? typeCalm.body : typeLook.text), color: c.ink }}>{together(x)}</Text>)}</View>
    </View>
  );
  return (
    <View style={two ? { flexDirection: 'row', gap: space[4], marginTop: space[6] } : { marginTop: calm ? space[3] : space[2] }}>
      {list(t('emergency.conditions'), 'ec-conditions', card.conditions)}
      {list(t('emergency.medicines'), 'ec-medicines', card.medicines)}
    </View>
  );
}
