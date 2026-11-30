/* The bar (core.js `bar`): the lockup, the build's note, the three places with the one line under the lit one, Who runs
   it, and the finder's field. It lights exactly one thing: a place, or Who runs it on #/about. */
import { useLayoutEffect, useRef } from 'react';
import { closeFinder, openFinder } from '../app/nav';
import { useFrame } from '../app/store';
import type { Place } from '../app/views';
import type { Note } from '../data/note';
import { Finder, FinderField } from './Finder';
import { A } from './link';
import { NoteTag, Turnstile } from './pieces';

const PLACES: ReadonlyArray<readonly [Exclude<Place, 'about' | null>, string, string]> = [
  ['provers', '/', 'Provers'],
  ['learn', '/learn', 'Learn'],
  ['rules', '/rules', 'Rules'],
];

export function Bar({ note }: { note: Note }) {
  const place = useFrame((s) => s.meta.place);
  const line = useRef<HTMLElement>(null);
  const nav = useRef<HTMLElement>(null);
  const bar = useRef<HTMLElement>(null);
  const layout = useFrame((s) => s.layout.n);
  /* the line is put under its word at once when it was under none (the first drawing, a place lit again) or when the
     layout changed: it never starts from the left edge, and no word of the bar fades to its ink on a first frame */
  const lastPlace = useRef<Place | undefined>(undefined);
  const lastLayout = useRef(layout);
  useLayoutEffect(() => {
    const on = line.current;
    const b = bar.current;
    if (!on || !b || !nav.current) return;
    const flat = lastLayout.current !== layout;
    lastLayout.current = layout;
    const jump = flat || on.style.opacity === '0' || !on.style.opacity;
    if (jump) b.classList.add('is-still');
    const a = nav.current.querySelector<HTMLElement>('a.is-on');
    if (!a) on.style.opacity = '0';
    else {
      on.style.opacity = '1';
      on.style.transform = `translateX(${a.offsetLeft}px) scaleX(${a.offsetWidth / 100})`;
    }
    if (jump) {
      void on.offsetWidth;
      b.classList.remove('is-still');
    }
    lastPlace.current = place;
  }, [place, layout]);
  const who = place === 'about';
  return (
    <header className="bar" id="bar" ref={bar}>
      <A className="lockup" href="/" aria-label="Inference Proofs, the provers">
        <span>Inference</span>
        <Turnstile className="lockup-ts" />
        <span>Proofs</span>
      </A>
      <NoteTag note={note} className="bar-note" />
      <nav className="places" aria-label="Places" ref={nav}>
        {PLACES.map(([name, href, label]) => (
          <A
            key={name}
            href={href}
            data-place={name}
            className={place === name ? 'is-on' : undefined}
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
