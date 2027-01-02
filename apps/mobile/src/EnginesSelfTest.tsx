// CI-only screen of the engine self-test (S5-A5): runs the PDFium service and the Hermes strip over synthetic files and writes the report the CI step checks. Required by AppRoot only when the E2E flag
// is set, so no other build contains it. It shows no content, only two markers for Maestro.
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Text } from './text.tsx';

export function EnginesSelfTest() {
  const [state, setState] = useState<'running' | 'done' | 'failed'>('running');
  useEffect(() => {
    let live = true;
    // A module that cannot even load must show as failed, not as a screen that never finishes: the require is inside the promise chain.
    Promise.resolve()
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      .then(() => (require('../modules/fhr-pdf/selftest.ts') as typeof import('../modules/fhr-pdf/selftest.ts')).runSelfTest())
      .then(() => { if (live) setState('done'); }, () => { if (live) setState('failed'); });
    return () => { live = false; };
  }, []);
  return (
    <View style={{ flex: 1, justifyContent: 'center', padding: 24 }}>
      <Text testID="engines-selftest-state">{state}</Text>
      {state === 'done' ? <View testID="engines-selftest-wrote-report" style={{ height: 24, width: 24 }} /> : null}
      {state !== 'running' ? <View testID="engines-selftest-done" style={{ height: 24, width: 24 }} /> : null}
    </View>
  );
}
