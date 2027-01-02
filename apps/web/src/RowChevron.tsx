import { Icon } from './look/Icon.tsx';

/** The mark at the end of a row that opens something (STORY-104 AC3), not read: in Standard the arrow of the look with its point on the page's edge, in Calm the corner that styles.css draws. */
export function RowChevron() {
  return <span className="row-chevron" aria-hidden="true"><Icon name="chevron-right" small /></span>;
}
