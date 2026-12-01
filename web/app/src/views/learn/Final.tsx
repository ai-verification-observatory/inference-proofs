/* The last step: the card whole, and one row a thing printed on its side up, each saying where it comes from. A row
   pointed at marks its part on the card; its rule thickens in the model's ink. */
import type { Ref } from 'react';
import { A } from '../../frame/link';
import { Arrow } from '../../frame/pieces';
import { Rich } from './Rich';
import type { Source } from './sources';

type Props = {
  side: 'front' | 'back';
  rows: readonly Source[];
  pointed: string | null;
  hrefOf(step: string): string;
  point(part: string | null): void;
  ref?: Ref<HTMLDivElement>;
};

export function Final({ side, rows, pointed, hrefOf, point, ref }: Props) {
  return (
    <div className="learn-below" ref={ref}>
      <p className="learn-pre learn-finalp">
        {side === 'back'
          ? 'The other side of this card: where each line on it comes from'
          : 'Where each line of this card comes from'}
      </p>
      <ol
        className="learn-srcs"
        onPointerLeave={(e) => {
          if (!e.currentTarget.contains(document.activeElement)) point(null);
        }}
        onBlur={(e) => {
          if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) point(null);
        }}
      >
        {rows.map((r) => (
          <li key={r.part}>
            <A
              className={pointed === r.part ? 'learn-src is-on' : 'learn-src'}
              data-part={r.part}
              data-step=""
              href={hrefOf(r.step)}
              onPointerEnter={() => point(r.part)}
              onFocus={() => point(r.part)}
            >
              <b>{r.label}</b>
              <span>
                <Rich r={r.r} />
              </span>
              <Arrow />
            </A>
          </li>
        ))}
      </ol>
    </div>
  );
}
