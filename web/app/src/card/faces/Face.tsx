/* The print of one side of a full card printed on both sides. */
import { assertNever } from '../../lib/assert';
import { ModelBack } from './ModelBack';
import { ModelFront } from './ModelFront';
import { NotRunBack } from './NotRunBack';
import { NotRunFront } from './NotRunFront';
import type { Print } from './Part';
import { ProverBack } from './ProverBack';
import { ProverFront } from './ProverFront';

export function Face({ p }: { p: Print }) {
  const it = p.item;
  const front = p.side === 'front';
  switch (it.kind) {
    case 'prover':
      return front ? <ProverFront p={p} s={it.data} /> : <ProverBack p={p} s={it.data} />;
    case 'model':
      return front ? <ModelFront p={p} r={it.data} /> : <ModelBack p={p} r={it.data} />;
    case 'notrun':
      return front ? <NotRunFront p={p} d={it.data} /> : <NotRunBack p={p} d={it.data} />;
    default:
      return assertNever(it);
  }
}
