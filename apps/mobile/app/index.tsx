import { AppRoot } from '../src/AppRoot.tsx';
import { useUpdateCheck } from '../src/update/useUpdateCheck.ts';

export default function Index() {
  useUpdateCheck(); // STORY-089: on app start and on every return to the front
  return <AppRoot />;
}
