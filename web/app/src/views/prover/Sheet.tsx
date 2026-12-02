/* The data sheet of a prover's page: the head, the rail, the six sections, the foot. The page draws it again only when
   what it shows changes (the element is kept, Page.tsx): a mark on the card, a part lit, the section read reach the
   pieces that show them through their contexts (Sec, Rail). Drawn afresh for another prover (keyed by the page). */
import type { Ref } from 'react';
import { Checks } from './Checks';
import { Cost } from './Cost';
import { Criteria } from './Criteria';
import type { Ctx } from './ctx';
import { Fidelity } from './Fidelity';
import { Head } from './Head';
import { Others } from './Others';
import { Rail } from './Rail';
import { Sessions } from './Sessions';
import { Statement } from './Statement';
import type { Crit } from './state';

/* the two hatches of the page's drawings: one-time work (as the Learn drawing prints it) and writing */
const DEFS = (
  <svg className="prover-defs" width="0" height="0" aria-hidden="true">
    <defs>
      <pattern id="prover-h-once" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="1" height="6" fill="#fff" opacity=".55" />
      </pattern>
      <pattern id="prover-h-gen" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect className="prover-h-gen" width="1" height="7" />
      </pattern>
    </defs>
  </svg>
);

export function Sheet({
  c,
  crit,
  onCrit,
  openOther,
  head,
  rail,
}: {
  c: Ctx;
  crit: Crit;
  onCrit: (slug: string, open: boolean) => void;
  openOther: (id: string, el: HTMLElement) => void;
  head: Ref<HTMLElement>;
  rail: Ref<HTMLDivElement>;
}) {
  return (
    <>
      {DEFS}
      <Head c={c} ref={head} />
      <Rail id={c.s.id} name={c.s.name} ref={rail} />
      <Criteria c={c} crit={crit} onCrit={onCrit} />
      <Statement c={c} />
      <Checks c={c} />
      <Cost c={c} />
      <Fidelity c={c} />
      <Sessions c={c} />
      <Others c={c} open={openOther} />
    </>
  );
}
