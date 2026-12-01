/* The rail: it sticks under the bar and says where the reader is, by one mark, a line under the current tab. The line
   stands under the tab lit, else under the last one lit, which it fades out under (prover.css: placed by the browser,
   from the markup, so the first frame has it where the address says). A tab followed is the page's own move. */
import { createContext, type MouseEvent, type Ref, useContext, useRef, useState } from 'react';
import { prover as proverAddr } from '../../app/addr';
import { A } from '../../frame/link';
import { SECTIONS, type Section } from './def';
import { useTabLine } from './dom';

export type RailView = {
  at: Section | null;
  move: 'glide' | 'jump';
  onTab: (e: MouseEvent, k: Section) => void;
};
const RailContext = createContext<RailView>({ at: null, move: 'jump', onTab: () => undefined });
export const RailData = RailContext.Provider;

export function Rail({ id, name, ref }: { id: string; name: string; ref?: Ref<HTMLElement> }) {
  const { at, move, onTab } = useContext(RailContext);
  const tabs = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLElement>(null);
  const [under, setUnder] = useState<Section | null>(at);
  if (at && at !== under) setUnder(at);
  useTabLine(tabs, line, at, move);
  return (
    <nav className="prover-rail" aria-label={`Sections of ${name}’s page`} ref={ref}>
      <div className="prover-tabs" ref={tabs}>
        {SECTIONS.map(([k, label]) => (
          <A
            key={k}
            className="d"
            href={proverAddr(id, k)}
            data-tab={k}
            data-line={under === k ? '' : undefined}
            aria-current={at === k ? true : undefined}
            onClick={(e) => onTab(e, k)}
          >
            {label}
          </A>
        ))}
        <i className="prover-tabs-on" aria-hidden="true" ref={line} />
      </div>
    </nav>
  );
}
