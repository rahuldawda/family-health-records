// The module matrix of a QR code for `text` (true = dark), with the 4-module quiet zone the standard asks for already around it. The only use of the `qr` package (pinned 0.7.2, no dependencies); each app draws the matrix itself
// (an SVG on the web, plain Views on Android), so nothing here touches the network, the DOM or a canvas. The invite link is the value: it is not logged.
import encodeQR from 'qr';

export const QUIET_ZONE = 4;

export function qrMatrix(text: string): boolean[][] {
  return encodeQR(text, 'raw', { border: QUIET_ZONE });
}

/** Each row as runs of dark modules: [start, length] pairs, so a screen draws a few shapes per row instead of one per module. */
export function darkRuns(row: boolean[]): Array<[number, number]> {
  const runs: Array<[number, number]> = [];
  let start = -1;
  row.forEach((dark, i) => {
    if (dark && start < 0) start = i;
    if (!dark && start >= 0) { runs.push([start, i - start]); start = -1; }
  });
  if (start >= 0) runs.push([start, row.length - start]);
  return runs;
}
