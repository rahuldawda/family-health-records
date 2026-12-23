import { useEffect, useMemo } from 'react';
import { Modal } from 'react-native';
import type { FamilyApi } from '@fhr/core';
import { reviewApi } from '../review/api.ts';
import { createPictures, type Pictures } from '../review/pictures.ts';
import { ReportPageHost } from './ReportPageHost.tsx';

/**
 * DF-4 lies over the screen it was opened from (the report, or a chart) as a full-screen window, so that screen keeps its place; Back closes it. React Native gives the window the
 * activity's FLAG_SECURE. Over a chart it is its own visit: the file is dropped on close. On a report the host passes its own `pictures`, so later pages ask for nothing new.
 */
export function SeeOnReport(p: { documentId: string; pageNo: number; valueId: string | null; api: FamilyApi; token: () => Promise<string | null>; pictures?: Pictures; online: boolean; onClose: () => void }) {
  const given = p.pictures;
  const token = p.token;
  const own = useMemo(() => (given ? null : createPictures(reviewApi, token)), [given, token]);
  useEffect(() => () => { void own?.dispose(); }, [own]);
  return (
    <Modal visible animationType="none" onRequestClose={p.onClose}>
      <ReportPageHost documentId={p.documentId} pageNo={p.pageNo} rowId={p.valueId} api={p.api} token={token} pictures={given ?? own!} online={p.online} onBack={p.onClose} />
    </Modal>
  );
}
