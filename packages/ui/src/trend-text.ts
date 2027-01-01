// SIGNED-VALUES.md section 3: the lines a chart says about results it does not draw, shared by both apps. The rule (which results, how many) is @fhr/core's `chartNotes`;
// this only chooses the sentence, with one literal t() call per key in a package the key checker reads.
type Vars = Record<string, string | number>;

export interface NewestLine {
  /** The marker code, for the line's id. */
  key: string;
  /** The test's name when two or more tests are on the chart, else null. */
  test: string | null;
  /** "<50 mg/dL", and the same said in words. */
  result: string; spoken: string;
  date: string; status: string;
}

export function newestLineTexts(t: (key: string, vars: Vars) => string, line: NewestLine): { visible: string; spoken: string } {
  const say = (result: string): string => {
    const vars = { result, date: line.date, status: line.status };
    return line.test === null ? t('trends.newest.notDrawn', vars) : t('trends.newest.notDrawnFor', { ...vars, test: line.test });
  };
  return { visible: say(line.result), spoken: say(line.spoken) };
}

/** `besides`: a "Newest result" line already names one. The button "Show as list" stands under this sentence. */
export function notDrawnText(t: (key: string, vars: Vars) => string, o: { count: number; besides: boolean }): string {
  return o.besides ? t('trends.notDrawn.other', { count: o.count }) : t('trends.notDrawn.count', { count: o.count });
}
