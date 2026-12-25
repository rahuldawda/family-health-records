// STORY-028 / STORY-108 (developer test): Home's "nothing to show" words are true whatever was or was not read, and are the ones Trends uses. Web and Android share the files.
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';

const t = createI18n({ locale: 'en-IN' }).instance.t;

describe('STORY-028 reports are saved and Home has no result of theirs', () => {
  it('STORY-028 it does not claim that nothing was read; the same words as Trends', () => {
    expect(t('summary.emptyRead')).toBe('Your reports are saved. There are no results to show here.');
    expect(t('summary.emptyRead')).toBe(t('trends.emptyRead'));
  });
});
