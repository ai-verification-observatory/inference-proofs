/* The front of the card of a system not run: the unprinted side faces up, the cobalt mark, the name, the imprint. */
import type { NotRun } from '../../data/ip';
import { cx } from '../../lib/cx';
import { vars } from '../../lib/vars';
import { notRunFront } from '../model';
import { Foot } from './Foot';
import { Lines } from './Lines';
import type { Print } from './Part';
import { Tex } from './Tex';
import { Ts } from './Ts';

export function NotRunFront({ p, d }: { p: Print; d: NotRun }) {
  const f = notRunFront(d);
  return (
    <>
      <Tex texture={f.texture} />
      <Ts className="ipc-mark" />
      <span className="ipc-id">
        <span className={cx('ipc-name', vars({ '--ns': f.name.size }))}>
          <span>
            <Lines lines={f.name.lines} />
          </span>
        </span>
        <span className="ipc-on">
          <span className="ipc-onl ipc-d">Not run</span>
        </span>
      </span>
      <Foot p={p} right="" date />
    </>
  );
}
