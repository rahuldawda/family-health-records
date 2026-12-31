import { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, findNodeHandle, Modal, View } from 'react-native';
import type { FamilyApi } from '@fhr/core';
import { useColors } from '../appearance.tsx';
import { reviewApi } from '../review/api.ts';
import { createPictures, type Pictures } from '../review/pictures.ts';
import { useStatusBarTop } from '../status-bar-top.ts';
import { focusNode } from '../upload/focus.ts';
import { ReportPageHost } from './ReportPageHost.tsx';

/**
 * DF-4 lies over the screen it was opened from (the report, or a chart) as a full-screen window, so that screen keeps its place; Back closes it. React Native gives the window the
 * activity's FLAG_SECURE. Over a chart it is its own visit: the file is dropped on close. On a report the host passes its own `pictures`, so later pages ask for nothing new.
 */
export function SeeOnReport(p: { documentId: string; pageNo: number; valueId: string | null; api: FamilyApi; token: () => Promise<string | null>; pictures?: Pictures; renew?: () => void; online: boolean; onClose: () => void; /** The pressed "See on report": TalkBack focus goes back to it on close. */ returnTo?: unknown }) {
  const given = p.pictures;
  const token = p.token;
  const [visit, setVisit] = useState(0);
  const own = useMemo(() => { void visit; return given ? null : createPictures(reviewApi, token); }, [given, token, visit]);
  useEffect(() => () => { void own?.dispose(); }, [own]);
  const barTop = useStatusBarTop();
  const c = useColors();
  const close = () => {
    p.onClose();
    if (p.returnTo) setTimeout(() => focusNode({ handleOf: (n) => findNodeHandle(n as never) ?? null, setFocus: (h) => AccessibilityInfo.setAccessibilityFocus(h) }, p.returnTo), 100);
  };
  return (
    <Modal visible animationType="none" onRequestClose={close}>
      <View style={{ flex: 1, paddingTop: barTop, backgroundColor: c.surface }}>
        <ReportPageHost documentId={p.documentId} pageNo={p.pageNo} rowId={p.valueId} api={p.api} token={token} pictures={given ?? own!} renew={p.renew ?? (() => setVisit((v) => v + 1))} online={p.online} onBack={close} />
      </View>
    </Modal>
  );
}
