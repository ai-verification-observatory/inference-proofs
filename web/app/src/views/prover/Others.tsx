/* The foot of a prover's page: the other provers on this model as small cards (six at most), then the two ways out of
   a card. A small card opens its prover's page at the section the reader is in. */
import { href, rule as ruleAddr } from '../../app/addr';
import { Card } from '../../card';
import { A } from '../../frame/link';
import { T } from './bits';
import type { Ctx } from './ctx';

const SHOWN = 6;

export function Others({ c, open }: { c: Ctx; open: (id: string, el: HTMLElement) => void }) {
  const { s, b } = c;
  const list = s.rungRef.systems.filter((x) => x.id !== s.id);
  const show = list.slice(0, SHOWN).flatMap((x) => b.system(x.id) ?? []);
  return (
    <>
      {list.length ? (
        <footer className="prover-others">
          <p className="label">{T(`Other provers on ${s.rungRef.model}`)}</p>
          <div
            className="prover-minis"
            data-minis={list
              .slice(0, SHOWN)
              .map((x) => x.id)
              .join(',')}
          >
            {show.map((o) => (
              <Card key={o.id} kind="prover" data={o} size="mini" onClick={(e) => open(o.id, e.currentTarget)} />
            ))}
          </div>
          {list.length > SHOWN ? (
            <A className="lnk" href={href('')}>
              {T(`and ${list.length - SHOWN} more`)}
            </A>
          ) : null}
        </footer>
      ) : null}
      <p className="prover-ends">
        <A className="lnk" href={href(['about', 'changes-and-corrections'])}>
          Dispute a result
        </A>
        <A className="lnk" href={ruleAddr('compare', 'getting-a-row')}>
          Submit a prover
        </A>
      </p>
    </>
  );
}
