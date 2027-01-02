// S5-B8 (STORY-028): the apps' own `t` for the words of a summary card. The sentences are built in @fhr/core (insights/summary-text.ts) from catalogue keys; this keeps one literal
// t() call per key, in a package the key checker reads, so a key cannot be dropped from the catalogue unseen and no key is built from pieces.
type Vars = Record<string, string | number>;
export type SummaryT = (key: string, vars?: Vars) => string;

/** Wraps the app's `t`: every summary sentence key has its own literal call. Any other key (the status words) passes through unchanged. */
export function summaryWords(t: SummaryT): SummaryT {
  return (key, vars = {}) => {
    switch (key) {
      case 'summary.firstResult': return t('summary.firstResult', vars);
      case 'summary.changeSame': return t('summary.changeSame', vars);
      case 'summary.changeUp': return t('summary.changeUp', vars);
      case 'summary.changeDown': return t('summary.changeDown', vars);
      case 'summary.reportRange': return t('summary.reportRange', vars);
      case 'summary.reportRangeUnder': return t('summary.reportRangeUnder', vars);
      case 'summary.reportRangeUpTo': return t('summary.reportRangeUpTo', vars);
      case 'summary.reportRangeAbove': return t('summary.reportRangeAbove', vars);
      case 'summary.reportRangeOrOver': return t('summary.reportRangeOrOver', vars);
      case 'summary.printedRange': return t('summary.printedRange', vars);
      case 'summary.printedUnder': return t('summary.printedUnder', vars);
      case 'summary.printedUpTo': return t('summary.printedUpTo', vars);
      case 'summary.printedAbove': return t('summary.printedAbove', vars);
      case 'summary.printedOrOver': return t('summary.printedOrOver', vars);
      case 'summary.rangeConverted': return t('summary.rangeConverted', vars);
      case 'summary.reportNumber': return t('summary.reportNumber', vars);
      case 'summary.labelRange': return t('summary.labelRange', vars);
      case 'summary.labelUnder': return t('summary.labelUnder', vars);
      case 'summary.labelUpTo': return t('summary.labelUpTo', vars);
      case 'summary.labelAbove': return t('summary.labelAbove', vars);
      case 'summary.labelOrOver': return t('summary.labelOrOver', vars);
      case 'summary.labelUnverified': return t('summary.labelUnverified', vars);
      case 'summary.labelSourceDeleted': return t('summary.labelSourceDeleted', vars);
      case 'status.high': return t('status.high', vars);
      case 'status.low': return t('status.low', vars);
      case 'status.inRange': return t('status.inRange', vars);
      case 'status.noRange': return t('status.noRange', vars);
      case 'status.unclear': return t('status.unclear', vars);
      case 'summary.newerResult': return t('summary.newerResult', vars);
      case 'summary.labelNewer': return t('summary.labelNewer', vars);
      case 'trends.words.under': return t('trends.words.under', vars);
      case 'trends.words.over': return t('trends.words.over', vars);
      case 'trends.words.orUnder': return t('trends.words.orUnder', vars);
      case 'trends.words.orOver': return t('trends.words.orOver', vars);
      case 'trends.words.reportRange': return t('trends.words.reportRange', vars);
      case 'trends.words.asPrinted': return t('trends.words.asPrinted', vars);
      case 'trends.details.range': return t('trends.details.range', vars);
      default: return key;
    }
  };
}
