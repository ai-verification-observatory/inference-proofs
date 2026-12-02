/* The site's text with its marks (rich.ts), as markup: a term opens its entry of the glossary, a link of the site's
   pages is an address of the app, a link that leaves the site opens in another tab. */
import { term as termAddr } from '../../app/addr';
import { A } from '../../frame/link';
import { assertNever } from '../../lib/assert';
import type { Inline, Rich as Nodes } from './marks';

export function Rich({ r }: { r: Nodes }) {
  return r.map((n) => <Node key={n.key} n={n} />);
}

function Node({ n }: { n: Inline }) {
  switch (n.k) {
    case 'text':
      return n.t;
    case 'term':
      return (
        <A className="term" href={termAddr(n.name)}>
          <Rich r={n.kids} />
        </A>
      );
    case 'defined':
      return (
        <A className="term learn-term" href={termAddr(n.name)}>
          <Rich r={n.kids} />
        </A>
      );
    case 'link':
      return (
        <A className="lnk" href={n.to}>
          <Rich r={n.kids} />
        </A>
      );
    case 'out':
      return (
        <a className="lnk" href={n.to} target="_blank" rel="noopener">
          <Rich r={n.kids} />
        </a>
      );
    case 'b':
      return (
        <b>
          <Rich r={n.kids} />
        </b>
      );
    case 'em':
      return (
        <em>
          <Rich r={n.kids} />
        </em>
      );
    case 'code':
      return (
        <code>
          <Rich r={n.kids} />
        </code>
      );
    case 'sup':
      return (
        <sup>
          <Rich r={n.kids} />
        </sup>
      );
    default:
      return assertNever(n);
  }
}
