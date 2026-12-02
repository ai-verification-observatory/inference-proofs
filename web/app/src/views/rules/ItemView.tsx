/* A part of Who runs it or of an article: its name, then the pieces of its body on the rows of its grid. */
import { A } from '../../frame/link';
import { assertNever } from '../../lib/assert';
import { gridRow } from './grid';
import type { ItemVM, Piece } from './item';
import { RowView } from './RowView';
import { SmallCards } from './SmallCard';

function PieceView({ p }: { p: Piece }) {
  switch (p.t) {
    case 'row':
      return <RowView row={p.row} gr={p.gr} />;
    case 'on':
      return <SmallCards cards={p.cards} className={`rules-on is-cards ${gridRow(p.gr)}`} />;
    default:
      return assertNever(p);
  }
}

export function Pieces({ rest }: { rest: Piece[] }) {
  return rest.map((p) => <PieceView key={p.key} p={p} />);
}

export function ItemView({ vm }: { vm: ItemVM }) {
  return (
    <section
      className={`rules-item is-flat${vm.bare ? ' is-bare' : ''}${vm.at ? ' is-at' : ''}`}
      data-item={vm.id}
      aria-label={vm.label ?? undefined}
    >
      <div className="rules-nm">
        {vm.name ? (
          <h2 className="h3">
            <A href={vm.name.href}>{vm.name.text}</A>
          </h2>
        ) : null}
      </div>
      <div className="rules-rest">
        <Pieces rest={vm.rest} />
      </div>
    </section>
  );
}
