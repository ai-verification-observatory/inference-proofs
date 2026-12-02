/* A row of figures, three or two: a value and its name each, at the one size of the row (--fs). A value that changes
   on a card already drawn rolls to its new numeral. Under the row, why the figures missing are, on one line (set as
   the field's cause). */

import { cx } from '../../lib/cx';
import { vars } from '../../lib/vars';
import type { Fig, FigRow, RowCause } from '../model/row';
import { Roll } from '../Roll';
import { Part, type Print, usePrinted } from './Part';

function Figure({ p, fig }: { p: Print; fig: Fig }) {
  const v = fig.value;
  if (v.at === 'nil')
    return (
      <Part p={p} name={fig.part} className="ipc-fig" k={fig.k}>
        <span className={cx('ipc-v is-nil', vars({ '--nw': v.size }))}>{v.words}</span>
        <span className="ipc-fl">{fig.label}</span>
      </Part>
    );
  return (
    <Part p={p} name={fig.part} className="ipc-fig">
      <span className="ipc-v">
        <Roll t={v.numeral} />
        {v.unit ? <small>{v.unit}</small> : null}
      </span>
      <span className="ipc-fl">{fig.label}</span>
    </Part>
  );
}

function Cause({ p, cause }: { p: Print; cause: RowCause }) {
  const { ref, on } = usePrinted(p, cause.parts);
  return (
    <span
      ref={ref}
      className={cx('ipc-lab ipc-cause', vars({ '--cs': cause.size }), !on && 'is-unprinted')}
      data-k="cause"
    >
      {cause.text}
    </span>
  );
}

export function Figs({ p, row, two }: { p: Print; row: FigRow; two: boolean }) {
  return (
    <span className={cx('ipc-figs', two && 'is-2', vars({ '--fs': row.size }))}>
      {row.items.map((f) => (
        <Figure key={f.k} p={p} fig={f} />
      ))}
      {row.cause ? <Cause p={p} cause={row.cause} /> : null}
    </span>
  );
}
