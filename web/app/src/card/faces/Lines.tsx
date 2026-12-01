/* words set on one line, or on two */
import type { Wrapped } from '../model/fit';

export function Lines({ lines }: { lines: Wrapped }) {
  if (lines.length === 1) return lines[0];
  return (
    <>
      {lines[0]}
      <br />
      {lines[1]}
    </>
  );
}
