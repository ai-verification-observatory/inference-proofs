/* The head of a section: its name (the target of its tab: dom.ts focusHeading gives it the focus when the tab is
   followed), its rule and its step of Learn, and what it covers. */
import type { ReactNode } from 'react';
import { learn as learnAddr, rule as ruleAddr } from '../../app/addr';
import { A } from '../../frame/link';
import type { Section } from './def';

/* where each section's links lead: its rule (a section of the rules and an item), its step of Learn */
const RULES: Readonly<Record<Section, readonly [string, string?]>> = {
  criteria: ['criteria'],
  statement: ['checks', 'what-we-test'],
  checks: ['checks'],
  cost: ['figures'],
  fidelity: ['figures', 'fidelity-figure'],
  sessions: ['compare', 'the-figure'],
};
const LEARN: Readonly<Record<Section, string>> = {
  criteria: 'criteria',
  statement: 'statement',
  checks: 'run-check',
  cost: 'proving',
  fidelity: 'fidelity',
  sessions: 'one-time-work',
};

export function SecHead({
  id,
  k,
  name,
  meta,
}: {
  /* the prover */
  id: string;
  k: Section;
  name: string;
  meta?: ReactNode;
}) {
  const [section, item] = RULES[k];
  return (
    <>
      <header className="prover-sh">
        <h2 className="h2" id={`prover-h-${k}`} tabIndex={-1}>
          {name}
        </h2>
        <p className="prover-sh-to">
          <A className="lnk" href={ruleAddr(section, item)} aria-label={`Rules: ${name.toLowerCase()}`}>
            Rules
          </A>
          <A className="lnk" href={learnAddr(LEARN[k], id)} aria-label={`Learn: ${name.toLowerCase()}`}>
            Learn
          </A>
        </p>
      </header>
      {meta ? <div className="prover-meta">{meta}</div> : null}
    </>
  );
}
