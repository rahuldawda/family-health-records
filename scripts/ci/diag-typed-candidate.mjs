// DIAGNOSIS ONLY (never merged): the candidate fix under test. The reason field asks for focus itself, once, after it is laid out, instead of autoFocus (which focuses in onAttachedToWindow).
import { readFileSync, writeFileSync } from 'node:fs';

const file = 'apps/mobile/src/corrections/CorrectionSheet.tsx';
let s = readFileSync(file, 'utf8');
const sub = (from, to) => { if (s.split(from).length !== 2) throw new Error(`not once: ${from}`); s = s.replace(from, () => to); };
sub('  const reasonField = useRef<ComponentRef<typeof View>>(null);\n', `  const reasonField = useRef<ComponentRef<typeof View>>(null);
  const reasonInput = useRef<ComponentRef<typeof TextInput>>(null);
  const focusAsked = useRef(false);
  useEffect(() => { if (st.reasonCode !== 'other') focusAsked.current = false; }, [st.reasonCode]);
`);
sub('onChangeText={(x) => store.setReasonText(x)} autoFocus multiline', 'onChangeText={(x) => store.setReasonText(x)} ref={reasonInput} onLayout={() => { if (!focusAsked.current) { focusAsked.current = true; reasonInput.current?.focus(); } }} multiline');
writeFileSync(file, s);
