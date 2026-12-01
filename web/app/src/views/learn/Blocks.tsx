/* An article's blocks (article.ts Block) as markup: paragraphs, lists, tables, quoted passages and boxes. */
import { assertNever } from '../../lib/assert';
import type { Block } from './article';
import { Rich } from './Rich';

function BlockOf({ b }: { b: Block }) {
  switch (b.k) {
    case 'p':
      return (
        <p>
          <Rich r={b.r} />
        </p>
      );
    case 'ul':
      return (
        <ul>
          {b.items.map((x) => (
            <li key={x.key}>
              <Rich r={x.r} />
            </li>
          ))}
        </ul>
      );
    case 'table':
      return (
        <div className="scroll">
          <table className="ledger">
            <thead>
              <tr>
                {b.head.map((x) => (
                  <th key={x.key}>
                    <Rich r={x.r} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {b.rows.map((row) => (
                <tr key={row.key}>
                  {row.cells.map((x) => (
                    <td key={x.key}>
                      <Rich r={x.r} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'quote':
      return (
        <blockquote className="learn-quote">
          <Blocks blocks={b.blocks} />
          <cite>
            {b.cite.k === 'link' ? (
              <a className="lnk" href={b.cite.to} target="_blank" rel="noopener">
                {b.cite.label}
              </a>
            ) : (
              b.cite.text
            )}
          </cite>
        </blockquote>
      );
    case 'box':
      return (
        <div className={`learn-block is-${b.kind}`}>
          {b.label ? <p className="label">{b.label}</p> : null}
          <Blocks blocks={b.blocks} />
        </div>
      );
    default:
      return assertNever(b);
  }
}

export function Blocks({ blocks }: { blocks: readonly Block[] }) {
  return blocks.map((b) => <BlockOf key={b.key} b={b} />);
}
