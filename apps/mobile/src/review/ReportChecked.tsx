import type { ReactNode } from 'react';
import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { dayMonthYear, type ReviewState, type ReviewStore } from '@fhr/core';
import { Body, Button, Screen, Title } from '../kit.tsx';
import { Snack } from './Notices.tsx';
import { reportTitle } from './words.ts';

const CHECK = '\u2713';
/** VR-5 Report checked: shown after the last value of a report when more reports wait. */
export function ReportChecked(p: { state: ReviewState; store: ReviewStore; footer: ReactNode }) {
  const { t } = useTranslation();
  const rest = p.state.rest;
  const next = rest ? p.state.queue.reports.find((r) => r.documentId === rest.nextId) : undefined;
  const title = rest?.doneDate ? t('review.rest.title', { date: dayMonthYear(rest.doneDate) }) : t('review.rest.titleUndated');
  return (
    <Screen>
      <Title testID="review-rest-title" focus><Text importantForAccessibility="no" accessibilityElementsHidden>{CHECK} </Text>{title}</Title>
      <Body testID="review-rest-count">{t('review.rest.count', { checked: rest?.checked ?? 0, total: rest?.total ?? 0 })}</Body>
      {next ? <Body testID="review-rest-next">{t('review.rest.next', { report: reportTitle(t, next.date), count: next.waiting })}</Body> : null}
      <Button kind="primary" testID="review-rest-carry-on" label={t('review.rest.carryOn')} onPress={() => p.store.carryOn()} />
      <Button kind="outlined" testID="review-rest-stop" label={t('review.rest.stop')} onPress={() => void p.store.back()} />
      <Snack state={p.state} store={p.store} />
      {p.footer}
    </Screen>
  );
}
