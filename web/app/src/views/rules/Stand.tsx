/* How the provers stand on a rule: in the margin (a column a prover, or how many systems a reason holds), in the band
   of an opened rule (a row a prover), or in its grid (more provers than the margin has columns). */
import { A } from '../../frame/link';
import { Fig, Mark, Standing } from '../../frame/pieces';
import { assertNever } from '../../lib/assert';
import { vars } from '../../lib/vars';
import type { Band, Cells, StandVM } from './item';
import type { How } from './stands';

/* a model's ink, as the custom property --m */
export const inked = (ink: string): string => vars({ '--m': ink });
/* the row of the item's grid a piece stands on, and how many rows it spans */
export const gridRow = (n: number, span?: number): string =>
  vars(span ? { '--rules-gr': n, '--rules-gs': span } : { '--rules-gr': n });

function HowView({ how }: { how: How }) {
  switch (how.t) {
    case 'mark':
      return (
        <>
          <Mark word={how.word} ink={how.ink} />
          {how.note ? <small>{how.note}</small> : null}
        </>
      );
    case 'fig':
      return <Fig text={how.text} />;
    case 'figU':
      return (
        <span className="fig is-u">
          <b>{how.num}</b>
          <i>{how.unit}</i>
        </span>
      );
    case 'count':
      return (
        <span className="rules-count">
          <b className="rules-count-n">{how.n}</b> of {how.of}
        </span>
      );
    case 'nil':
      return <span className="rules-nil">{how.text}</span>;
    case 'standing':
      return <Standing passed={how.passed} standing={how.text} />;
    default:
      return assertNever(how);
  }
}
/* how it stands, then what is always said under it */
function Stood({ vm }: { vm: StandVM }) {
  return (
    <>
      <HowView how={vm.stand.how} />
      {vm.stand.rest.map((m) => (
        <small key={m}>{m}</small>
      ))}
    </>
  );
}
function To({ vm }: { vm: StandVM }) {
  return vm.to ? (
    <A className="lnk rules-to" href={vm.to.href}>
      {vm.to.text}
    </A>
  ) : null;
}
function Tag({ vm }: { vm: StandVM }) {
  return <span className={`rules-tag ${inked(vm.who.ink)}`}>{vm.who.name}</span>;
}

export function CellsView({ cells, span }: { cells: Cells; span: number }) {
  if (cells.t === 'count')
    return (
      <div className="rules-cells is-one">
        <span className="rules-count">
          <b className="rules-count-n">{cells.n}</b> of {cells.of}
        </span>
      </div>
    );
  return (
    <div className={span ? `rules-cells ${gridRow(1, span)}` : 'rules-cells'}>
      {cells.cols.map((c) => (
        <div key={c.who.id} className={`rules-c ${inked(c.who.ink)}`} data-col={c.col}>
          {c.stand ? (
            <>
              <span className="rules-who">{c.who.name}</span>
              <Stood vm={c.stand} />
              {cells.full ? (
                <>
                  {c.stand.more.map((m) => (
                    <small key={m} className="is-more">
                      {m}
                    </small>
                  ))}
                  <To vm={c.stand} />
                </>
              ) : null}
            </>
          ) : null}
        </div>
      ))}
    </div>
  );
}

export function BandView({ band, gr }: { band: Band; gr: number }) {
  if (band.t === 'rows')
    return (
      <div className={`rules-hb ${gridRow(gr)}`}>
        {band.rows.map(({ vm, lines }) => (
          <div key={vm.who.id} className={`rules-hr ${inked(vm.who.ink)}`}>
            <div className="rules-hw">
              <Tag vm={vm} />
              <Stood vm={vm} />
            </div>
            <div className="rules-ht">
              {lines.map((l) => (
                <p key={l} className="rules-hl">
                  {l}
                </p>
              ))}
              {vm.stand.pairs.length ? (
                <dl className="rules-hp">
                  {vm.stand.pairs.map((p) => (
                    <div key={p.k}>
                      <dt>{p.k}</dt>
                      <dd>{p.v}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}
              <To vm={vm} />
            </div>
          </div>
        ))}
      </div>
    );
  return (
    <div className={`rules-hb is-many ${gridRow(gr)}`}>
      {band.groups.map((g) => (
        <GroupView key={g.key} label={g.label} cells={g.cells} />
      ))}
    </div>
  );
}
function GroupView({ label, cells }: { label: string | null; cells: StandVM[] }) {
  return (
    <>
      {label ? <p className="label">{label}</p> : null}
      <div className="rules-hg">
        {cells.map((vm) => (
          <div key={vm.who.id} className={`rules-hc ${inked(vm.who.ink)}`}>
            <Tag vm={vm} />
            <Stood vm={vm} />
            <To vm={vm} />
          </div>
        ))}
      </div>
    </>
  );
}
