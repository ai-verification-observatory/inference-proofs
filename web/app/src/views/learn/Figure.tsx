/* A figure as Learn prints it (lines.ts figParts): its numeral in bold, its unit after it; "not measured" in the
   numeral's place where the record has none. */
import { figParts } from './lines';

export function Figure({ text }: { text: string | null }) {
  if (text == null)
    return (
      <span className="fig">
        <b>not measured</b>
      </span>
    );
  const f = figParts(text);
  return (
    <span className="fig">
      <b>{f.num}</b>
      {f.unit?.k === 'x' ? <i className="x">×</i> : null}
      {f.unit?.k === 'unit' ? <i>{f.unit.t}</i> : null}
    </span>
  );
}
