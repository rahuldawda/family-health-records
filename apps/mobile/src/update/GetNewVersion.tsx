// STORY-110 design contract 2c: "Download the new version" goes where STORY-089's "Download" goes, and is drawn only while the app has that address.
import { useSyncExternalStore } from 'react';
import { Linking, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Body, Button } from '../kit.tsx';
import { updateStore } from './store.ts';

const useUpdate = () => useSyncExternalStore(updateStore.subscribe, updateStore.view, updateStore.view);

/** The main button, with the STORY-089 words for what follows it. */
export function NewVersionButton({ online }: { online: boolean }) {
  const { t } = useTranslation();
  const view = useUpdate();
  const url = view.available?.downloadUrl;
  if (!url) return null;
  return (
    <>
      {online ? null : <Body muted>{t('family.needsConnection')}</Body>}
      <Button kind="primary" testID="update-needed-get" label={t('consent.update.get')} disabled={!online} onPress={() => { void updateStore.download(url, (u) => Linking.openURL(u)); }} />
      {/* always mounted, so that TalkBack announces the words that appear in it */}
      <View accessibilityLiveRegion="polite" collapsable={false}>
        {view.download === 'started' ? <Body testID="update-next">{t('update.next')}</Body> : null}
        {view.download === 'failed' ? <Body testID="update-failed">{t('update.failed')}</Body> : null}
      </View>
    </>
  );
}

/** The button and the help line under it. Without the address the line says whom to ask, and the owner has nobody to ask. */
export function NewVersion({ online, isOwner, ownerSeesHelp }: { online: boolean; isOwner?: boolean; /** With the button: section 2 shows the line to everybody, 2a not to the owner. */ ownerSeesHelp?: boolean }) {
  const { t } = useTranslation();
  const has = useUpdate().available !== null;
  const help = !isOwner || (has && ownerSeesHelp);
  return (
    <>
      <NewVersionButton online={online} />
      {help ? <Body testID="update-needed-help" muted>{has ? t('consent.update.help') : t('consent.update.askNew')}</Body> : null}
    </>
  );
}

/** "Back" beside a notice: it gives up the filled look to "Download the new version", so that there is one main action. */
export function NoticeBack({ testID, label, onPress }: { testID: string; label: string; onPress: () => void }) {
  return <Button kind={useUpdate().available ? 'text' : 'primary'} testID={testID} label={label} onPress={onPress} />;
}
