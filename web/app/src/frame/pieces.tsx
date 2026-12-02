/* The shared pieces every view draws (base.css): the drawn icons, a figure with its unit, a standing, a grade or a
   check's state with its cell, the crumb, the build's note as a tag, the page of nothing at an address. Each draws the
   markup base.css styles, class for class. */
import type { ReactNode } from 'react';
import { COMPARE_HREF, NOTHING_HERE } from '../app/views';
import type { Check, Criterion } from '../data/ip';
import type { Note } from '../data/note';
import { assertNever } from '../lib/assert';
import { splitFig } from '../lib/format';
import { A } from './link';

/* ---------- the drawn icons: never a text glyph for an arrow or a cross ---------- */
export function Arrow({ back = false }: { back?: boolean }) {
  return (
    <svg className={back ? 'arw is-back' : 'arw'} viewBox="0 0 18 10" aria-hidden="true">
      <path fill="none" stroke="currentColor" strokeWidth="1.6" d="M0 5h16.5M12.5 1l4 4-4 4" />
    </svg>
  );
}
export function TurnIcon() {
  return (
    <svg className="ico is-turn" viewBox="0 0 18 13" aria-hidden="true">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        d="M3 5.2A6.2 5 0 0 1 14.6 4M15 7.8A6.2 5 0 0 1 3.4 9M14.9 1v3.2h-3.2M3.1 12V8.8h3.2"
      />
    </svg>
  );
}
export function CloseIcon() {
  return (
    <svg className="ico is-x" viewBox="0 0 14 14" aria-hidden="true">
      <path fill="none" stroke="currentColor" strokeWidth="1.6" d="M2 2l10 10M12 2 2 12" />
    </svg>
  );
}
export function OutIcon() {
  return (
    <svg className="ico is-out" viewBox="0 0 12 12" aria-hidden="true">
      <path fill="none" stroke="currentColor" strokeWidth="1.6" d="M4 1h7v7M11 1 1.5 10.5" />
    </svg>
  );
}
/* the turnstile of the lockup */
export function Turnstile({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 30 20" aria-hidden="true">
      <path fill="currentColor" d="M0 0h3.4v20H0zM7 6.4h6v7.2H7zM15 6.4h6v7.2h-6zM23 6.4h6v7.2h-6z" />
    </svg>
  );
}

/* ---------- a figure with its unit: '18.78 MB' -> <span class="fig"><b>18.78</b><i>MB</i></span> ---------- */
export function Fig({ text, className }: { text: string; className?: string }) {
  const f = splitFig(String(text));
  return (
    <span className={className ? `fig ${className}` : 'fig'}>
      <b>{f.num}</b>
      {f.times ? <i className="x">×</i> : null}
      {!f.times && f.unit ? <i>{f.unit}</i> : null}
    </span>
  );
}

/* ---------- a standing ---------- */
export function Standing({ passed, standing }: { passed: boolean; standing: string }) {
  return <span className={`standing ${passed ? 'is-green' : 'is-hollow'}`}>{standing}</span>;
}

/* ---------- a state ink on the night ground: the card's cell and the word beside it (base.css .cell, .mark) ---------- */
export function gradeInk(c: Pick<Criterion, 'ink' | 'step' | 'grade'>): string {
  switch (c.ink) {
    case 'green':
      return 'is-green';
    case 'amber':
      return c.step === 'amber_lower' ? 'is-amber is-lower' : 'is-amber';
    case 'red':
      return c.grade === 'Not stated' ? 'is-red is-open' : 'is-red';
    case 'hollow':
      return 'is-hollow';
    default:
      return assertNever(c.ink);
  }
}
const CHECK: Readonly<Record<Check['state'], { ink: string; word: string }>> = {
  held: { ink: 'is-green', word: 'Passed' },
  failed: { ink: 'is-red', word: 'Failed' },
  undecided: { ink: 'is-hollow', word: 'Not decided' },
};
export const checkInk = (c: Pick<Check, 'state'>): string => CHECK[c.state].ink;
export const checkWord = (c: Pick<Check, 'state'>): string => CHECK[c.state].word;

export function Cell({ ink }: { ink?: string }) {
  return <i className={`cell ${ink || 'is-hollow'}`} aria-hidden="true" />;
}
export function Mark({ word, ink, mod }: { word: string; ink: string; mod?: string | undefined }) {
  return (
    <span className={mod ? `mark ${mod}` : 'mark'}>
      <Cell ink={ink} />
      <b>{word}</b>
    </span>
  );
}
export function Grade({ c, mod }: { c: Pick<Criterion, 'ink' | 'step' | 'grade'>; mod?: string }) {
  return <Mark word={c.grade} ink={gradeInk(c)} mod={mod} />;
}
export function State({ c, mod }: { c: Pick<Check, 'state'>; mod?: string }) {
  return <Mark word={checkWord(c)} ink={checkInk(c)} mod={mod} />;
}

/* ---------- the build's note as a tag: set on a preview, null on a release ---------- */
export function NoteTag({ note, className }: { note: Note; className?: string }) {
  if (!note?.tag) return null;
  return <span className={className ? `tag is-note ${className}` : 'tag is-note'}>{note.tag}</span>;
}

/* ---------- the way back: a block of its own, named after the screen it leads to; or the lead of a sticky row of tabs
   (row: as tall as the row, a rule after it), in sight wherever the page is ---------- */
export function Crumb({ to, row = false, children }: { to: string; row?: boolean; children: ReactNode }) {
  return (
    <A className={row ? 'crumb is-row' : 'crumb'} href={to}>
      {children}
    </A>
  );
}

/* ---------- the page of nothing at an address ---------- */
export function Lost({ title, address }: { title?: string; address: string }) {
  return (
    <div className="page">
      <Crumb to="/">Provers</Crumb>
      <div className="empty lost">
        <h1 className="h1" data-autofocus="" tabIndex={-1}>
          {title || NOTHING_HERE}
        </h1>
        <p className="data">{address}</p>
        <nav className="lost-nav" aria-label="Go to">
          <A className="btn" href="/">
            Provers
          </A>
          <A className="btn" href={COMPARE_HREF}>
            Compare
          </A>
          <A className="btn" href="/learn">
            Learn
          </A>
          <span className="label lost-hint">Press / to search</span>
        </nav>
      </div>
    </div>
  );
}
