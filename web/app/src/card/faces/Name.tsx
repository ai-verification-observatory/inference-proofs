/* the name at the head of a side, set to fit (--ns, in hundredths of the card) */

import { cx } from '../../lib/cx';
import { vars } from '../../lib/vars';
import type { FittedName } from '../model/prover';
import { Part, type Print } from './Part';

export function Name({ p, name }: { p: Print; name: FittedName }) {
  const className = cx('ipc-name', name.fit.long && 'is-long', vars({ '--ns': name.fit.ns }));
  return (
    <Part p={p} name="name" k="name" className={className}>
      {name.text}
    </Part>
  );
}
