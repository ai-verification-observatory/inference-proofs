/* A section of a prover's page, and what the page tells every part of it: which sections have come into view (their
   drawings draw themselves then: prover.css .is-in), and which part of the card is lit (pointing at a part of the card
   lights its rows on the page: .is-lit). */
import { createContext, type ReactNode, useContext } from 'react';
import { cx } from '../../lib/cx';
import type { Section } from './def';

const SeenContext = createContext<ReadonlySet<Section>>(new Set());
export const SeenData = SeenContext.Provider;

/* the part of the card under the pointer, and the part a click on the card has just led to */
export type Lit = { hover: string | null; flash: string | null };
const LitContext = createContext<Lit>({ hover: null, flash: null });
export const LitData = LitContext.Provider;
/* is this part of the card lit */
export function useLit(): (part: string | null | undefined) => boolean {
  const { hover, flash } = useContext(LitContext);
  return (part) => part != null && (part === hover || part === flash);
}

export function Sec({ k, part, children }: { k: Section; part?: string; children: ReactNode }) {
  const seen = useContext(SeenContext);
  const lit = useLit();
  return (
    <section className={cx('prover-sec', seen.has(k) && 'is-in', lit(part) && 'is-lit')} data-sec={k} data-part={part}>
      {children}
    </section>
  );
}
