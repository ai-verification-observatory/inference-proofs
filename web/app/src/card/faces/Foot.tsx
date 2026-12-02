/* The imprint, the one line of the card set in the mono: the release and the day its runs go up to, then what the card
   rests on. A build that carries a note (a preview) prints the note's tag in place of the release its figures are not. */
import type { ReactNode } from 'react';
import { edition } from '../model';
import { Part, type Print } from './Part';
import { Ts } from './Ts';

export function Foot({ p, right, date }: { p: Print; right: ReactNode; date: boolean }) {
  return (
    <Part p={p} name="imprint" className="ipc-foot">
      <span className="ipc-lab">
        <Ts className="ipc-ts" />
        {edition(p.w)}
        {date ? <span className="ipc-date">{`data through ${p.w.ip.release.date}`}</span> : null}
      </span>
      <span className="ipc-lab">{right}</span>
    </Part>
  );
}
