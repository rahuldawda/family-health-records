/** A few choices side by side, each a dot and a word (components.md section 3). The whole label is pressed. */
export function Choices<T extends string>({ name, value, options, onChoose, labelledBy }: { name: string; value: T; options: readonly (readonly [T, string])[]; onChoose: (v: T) => void; labelledBy: string }) {
  return (
    <div className="look-choices" role="radiogroup" aria-labelledby={labelledBy}>
      {options.map(([v, words]) => (
        <label key={v} className="look-choice"><input type="radio" className="look-choice__dot" name={name} value={v} checked={value === v} data-testid={`${name}-choice-${v}`} onChange={() => onChoose(v)} /><span>{words}</span></label>
      ))}
    </div>
  );
}
