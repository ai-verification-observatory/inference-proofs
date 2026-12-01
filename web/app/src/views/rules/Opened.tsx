/* A term opened in place, under the text that links it: the texts of the page (Rich) read from the context which one
   of them it opens under, and draw it there. */
import { createContext, type ReactNode, useContext, useEffect, useLayoutEffect, useRef } from 'react';
import { Html } from '../../frame/Html';
import { A } from '../../frame/link';
import { CloseIcon } from '../../frame/pieces';
import { defArrives, defInSight } from './moves';
import type { DefVM } from './page';
import { expand } from './place';
import type { Para } from './rows';

export type Opened = { def: DefVM; slot: string; close(): void };
export const DefContext = createContext<Opened | null>(null);

export function Def({ o }: { o: Opened }) {
  const el = useRef<HTMLElement>(null);
  const { def, slot } = o;
  useLayoutEffect(() => {
    const d = el.current;
    if (d) defArrives(d);
  }, []);
  /* once the view has placed the page */
  useEffect(() => {
    const d = el.current;
    if (d) defInSight(d);
  }, []);
  useLayoutEffect(() => {
    expand(document, slot, def.id, true);
    return () => expand(document, slot, def.id, false);
  }, [slot, def.id]);
  return (
    <aside className="rules-def" data-def={def.id} ref={el}>
      <span className={def.letter ? 'd is-letter' : 'd'}>{def.dn}</span>
      {def.body.t === 'text' ? <p>{def.body.text}</p> : <Html as="p" html={def.body.html} />}
      <A className="lnk" href={def.link.href}>
        {def.link.text}
      </A>
      <button className="rules-defx" type="button" aria-label={`Close ${def.dn}`} onClick={o.close}>
        <CloseIcon />
      </button>
    </aside>
  );
}

/* the definition opened under this text, if it is this one's */
export function useDefAt(slot: string): Opened | null {
  const o = useContext(DefContext);
  return o && o.slot === slot ? o : null;
}

/* a text of the page as a paragraph (or a list item, a span), with the definition opened under it */
export function Rich({ p, as = 'p', className }: { p: Para; as?: 'p' | 'span'; className?: string }) {
  const o = useDefAt(p.slot);
  return (
    <>
      <Html as={as} html={p.html} className={className} data-slot={p.slot} />
      {o ? <Def o={o} /> : null}
    </>
  );
}

/* a list whose items are texts: a definition opens under the list */
export function RichList({ slot, className, children }: { slot: string; className: string; children: ReactNode }) {
  const o = useDefAt(slot);
  return (
    <>
      <ul className={className} data-slot={slot}>
        {children}
      </ul>
      {o ? <Def o={o} /> : null}
    </>
  );
}
