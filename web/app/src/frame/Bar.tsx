/* The bar (core.js `bar`): the lockup, the build's note, the three places with the one line under the lit one, Who runs
   it, and the finder's field. It lights exactly one thing: a place, or Who runs it on #/about. */
import { useLayoutEffect, useRef, useState } from 'react';
import { closeFinder, openFinder } from '../app/nav';
import type { Place } from '../app/views';
import type { Note } from '../data/note';
import { reduced } from '../lib/media';
import { Finder, FinderField } from './Finder';
import { A } from './link';
import { NoteTag, Turnstile } from './pieces';

type Lit = Exclude<Place, 'about' | null>;
const PLACES: ReadonlyArray<readonly [Lit, string, string]> = [
  ['provers', '/', 'Provers'],
  ['learn', '/learn', 'Learn'],
  ['rules', '/rules', 'Rules'],
];

const lit = (p: Place): Lit | null => PLACES.find(([name]) => name === p)?.[0] ?? null;

/* the place lit is the leaf route's (frame/meta.ts), the same on the server and in the browser: the first frame lights it */
export function Bar({ note, place }: { note: Note; place: Place }) {
  const line = useRef<HTMLElement>(null);
  const bar = useRef<HTMLElement>(null);
  /* the place the line stands under: the one lit, else the last one lit, which the line fades out under (base.css: it
     is placed by the browser, from the markup, under the word that names it) */
  const [under, setUnder] = useState<Lit | null>(lit(place));
  const now = lit(place);
  if (now && now !== under) setUnder(now);
  /* the line glides from the place it was under to the one lit (the old line's place: its word's, as js/core.js put
     it); it is put there at once when it was under none (the first drawing, a place lit again), and no word of the bar
     then fades to its ink */
  const was = useRef<Lit | null>(now);
  useLayoutEffect(() => {
    const on = line.current;
    const b = bar.current;
    const before = was.current;
    was.current = now;
    if (!on || !b || before === now) return;
    if (!before && now) {
      b.classList.add('is-still');
      void on.offsetWidth;
      b.classList.remove('is-still');
      return;
    }
    const from = before ? b.querySelector<HTMLElement>(`.places a[data-place="${before}"]`) : null;
    if (!from || !now || reduced() || !on.offsetWidth) return;
    on.animate(
      [
        {
          transform: `translateX(${from.offsetLeft - on.offsetLeft}px) scaleX(${from.offsetWidth / on.offsetWidth})`,
        },
        { transform: 'none' },
      ],
      { duration: 320, easing: 'cubic-bezier(.6,0,.2,1)' },
    );
  }, [now]);
  const who = place === 'about';
  return (
    <header className="bar" id="bar" ref={bar}>
      <A className="lockup" href="/" aria-label="Inference Proofs, the provers">
        <span>Inference</span>
        <Turnstile className="lockup-ts" />
        <span>Proofs</span>
      </A>
      <NoteTag note={note} className="bar-note" />
      <nav className="places" aria-label="Places">
        {PLACES.map(([name, href, label]) => (
          <A
            key={name}
            href={href}
            data-place={name}
            className={place === name ? 'is-on' : undefined}
            data-line={under === name ? '' : undefined}
            aria-current={place === name ? 'page' : undefined}
          >
            {label}
          </A>
        ))}
        <i className="places-on" aria-hidden="true" ref={line} />
      </nav>
      <A className="bar-who" href="/about" aria-current={who ? 'page' : undefined}>
        <span>Who</span> <span>runs it</span>
      </A>
      <FinderField onOpen={openFinder} onClose={closeFinder} />
    </header>
  );
}
export { Finder };
