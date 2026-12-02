/* A rule, a part of Who runs it or of an article: its name (the link that opens or closes it), the label under it, the
   sentence of a card it rules, its links onward; then the pieces of its body on the rows of its grid. */
import { A } from '../../frame/link';
import { assertNever } from '../../lib/assert';
import type { ItemVM, Piece, Say } from './item';
import { Rich } from './Opened';
import { RowView } from './RowView';
import { SmallCards } from './SmallCard';
import { BandView, CellsView, gridRow } from './Stand';

function SayView({ say }: { say: Say }) {
  switch (say.t) {
    case 'count':
      return (
        <span className="rules-count">
          <b className="rules-count-n">{say.n}</b> {say.what}
        </span>
      );
    case 'ask':
      return <p>{say.text}</p>;
    case 'html':
      return <Rich p={say.p} />;
    default:
      return assertNever(say);
  }
}

function PieceView({ p }: { p: Piece }) {
  switch (p.t) {
    case 'row':
      return <RowView row={p.row} gr={p.gr} />;
    case 'on':
      return <SmallCards cards={p.cards} className={`rules-on is-cards ${gridRow(p.gr)}`} />;
    case 'say':
      return (
        <div className="rules-say">
          <SayView say={p.say} />
        </div>
      );
    case 'cells':
      return <CellsView cells={p.cells} span={p.span} />;
    case 'toggle':
      return (
        <A className="rules-pmb" href={p.href} tabIndex={-1} aria-hidden="true">
          <i className="rules-pm" />
        </A>
      );
    case 'band':
      return <BandView band={p.band} gr={p.gr} />;
    default:
      return assertNever(p);
  }
}

export function Pieces({ rest }: { rest: Piece[] }) {
  return rest.map((p) => <PieceView key={p.key} p={p} />);
}

const itemClass = (vm: ItemVM): string =>
  `rules-item ${vm.form === 'flat' ? 'is-flat' : 'is-fold'}${vm.open ? ' is-open' : ''}${vm.bare ? ' is-bare' : ''}${vm.at ? ' is-at' : ''}`;

export function ItemView({ vm }: { vm: ItemVM }) {
  return (
    <section className={itemClass(vm)} data-item={vm.id} aria-label={vm.label ?? undefined}>
      <div className="rules-nm">
        {vm.name ? (
          <h2 className="h3">
            {vm.form === 'flat' ? (
              <A href={vm.name.href}>{vm.name.text}</A>
            ) : (
              <A className="rules-tg" href={vm.name.href} aria-expanded={vm.open}>
                {vm.name.text}
              </A>
            )}
          </h2>
        ) : null}
        {vm.sub ? <p className="label">{vm.sub}</p> : null}
        {vm.card ? <p className="rules-oncard">{`Card label: ${vm.card}`}</p> : null}
        {vm.onward.length ? (
          <p className="rules-onward">
            {vm.onward.map((o) => (
              <span key={o.href}>
                <A className="lnk" href={o.href}>
                  {o.text}
                </A>
              </span>
            ))}
          </p>
        ) : null}
      </div>
      <div className="rules-rest">
        <Pieces rest={vm.rest} />
      </div>
    </section>
  );
}
