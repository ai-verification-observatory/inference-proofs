/* The print of a small card, for a list (mini) and the chart (plate): the sheet cut down to its name and what stands
   beside it, flat ink with no light on it. */

import { assertNever } from '../../lib/assert';
import { cx } from '../../lib/cx';
import { vars } from '../../lib/vars';
import { NIL, type SmallSize } from '../model';
import { MINI_WIDE } from '../model/fit';
import type { SmallBody, SmallView } from '../model/small';
import { Chip } from './Chip';
import { Lines } from './Lines';
import { Ts } from './Ts';

function SmallName({ s }: { s: SmallView }) {
  const n = s.name;
  if (n.two)
    return (
      <span className={cx('ipc-name is-two', vars({ '--nf': n.size }))}>
        <Lines lines={n.lines} />
      </span>
    );
  return <span className={cx('ipc-name', vars({ '--nf': n.size }))}>{s.text}</span>;
}

/* a plate: an edge of the ink (bare for a prover not passed, none on dark stock), the name and what is under it */
function Plate({ s }: { s: SmallView }) {
  const b = s.body;
  return (
    <>
      <span className={cx('ipc-edge', b.at === 'prover' && !b.passed && 'is-open', b.at === 'dark' && 'is-dark')} />
      <span className="ipc-pb">
        <SmallName s={s} />
        <Under body={b} />
      </span>
    </>
  );
}
function Under({ body: b }: { body: SmallBody }) {
  switch (b.at) {
    case 'prover':
      return <Chip passed={b.passed} word={b.word} />;
    case 'model':
      return <span className="ipc-d">{b.params}</span>;
    case 'dark':
      return null;
    default:
      return assertNever(b);
  }
}

/* a mini: a block beside the name (a prover's figure, a model's ink, the cobalt mark on dark stock) */
function Block({ body: b }: { body: SmallBody }) {
  switch (b.at) {
    case 'prover':
      return (
        <span className={cx('ipc-mf', !b.passed && 'is-open', b.wide !== MINI_WIDE && vars({ '--mw': `${b.wide}px` }))}>
          {b.figure == null ? (
            <span className="ipc-mn is-nil">{NIL}</span>
          ) : (
            <span className="ipc-mn">
              {b.figure}
              <small>×</small>
            </span>
          )}
        </span>
      );
    case 'model':
      return <span className="ipc-mf is-model" />;
    case 'dark':
      return (
        <span className="ipc-mf is-dark">
          <Ts className="ipc-mmark" />
        </span>
      );
    default:
      return assertNever(b);
  }
}
function Mini({ s }: { s: SmallView }) {
  return (
    <>
      <Block body={s.body} />
      <span className="ipc-mb">
        <SmallName s={s} />
        <Under body={s.body} />
      </span>
    </>
  );
}

export function SmallPrint({ s, size }: { s: SmallView; size: SmallSize }) {
  return size === 'plate' ? <Plate s={s} /> : <Mini s={s} />;
}
