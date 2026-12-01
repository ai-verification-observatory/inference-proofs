/* The bar: the lockup, the build's note, the three places with the one line under the lit one, Who runs it, and the
   finder's field. It lights exactly one thing: a place, or Who runs it on /about. While the finder is open it is
   .is-finding (base.css gives the field the bar on a phone). */
import { useLayoutEffect, useRef, useState } from 'react';
import { glide } from '../app/motion';
import { release } from '../app/spring';
import { useFrame } from '../app/store';
import type { Place } from '../app/views';
import type { Note } from '../data/note';
import { FinderField } from './Finder';
import { A } from './link';
import { NoteTag, Turnstile } from './pieces';
import type { FinderView } from './useFinder';

type Lit = Exclude<Place, 'about' | null>;
const PLACES: ReadonlyArray<readonly [Lit, string, string]> = [
  ['provers', '/', 'Provers'],
  ['learn', '/learn', 'Learn'],
  ['rules', '/rules', 'Rules'],
];

const lit = (p: Place): Lit | null => PLACES.find(([name]) => name === p)?.[0] ?? null;

/* The line under the places. The style sheet places it under the place it stands under (base.css: anchored to the
   word that carries data-line): the place lit, else the last one lit, under which it fades out. A change from one
   lit place to another glides it from the place left; lit from none, it is there at once. */
type Line = { lit: Lit | null; under: Lit | null; from: Lit | null };

/* the place lit is the leaf route's (frame/meta.ts), the same on the server and in the browser: the first frame lights it */
export function Bar({ note, place, finder }: { note: Note; place: Place; finder: FinderView }) {
  const finding = useFrame((s) => s.finder.open);
  const now = lit(place);
  const [line, setLine] = useState<Line>({ lit: now, under: now, from: null });
  if (now !== line.lit) setLine({ lit: now, under: now ?? line.under, from: line.lit && now ? line.lit : null });
  const lineEl = useRef<HTMLElement>(null);
  const places = useRef(new Map<Lit, HTMLAnchorElement>());
  useLayoutEffect(() => {
    const el = lineEl.current;
    const from = line.from ? places.current.get(line.from) : undefined;
    if (el && from) glide(el, from);
  }, [line]);
  useLayoutEffect(() => {
    const el = lineEl.current;
    return () => {
      if (el) release(el, 'glide');
    };
  }, []);
  const who = place === 'about';
  return (
    <header className={finding ? 'bar is-finding' : 'bar'} id="bar">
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
            data-line={line.under === name ? '' : undefined}
            aria-current={place === name ? 'page' : undefined}
            ref={(el) => {
              if (el) places.current.set(name, el);
              return () => {
                places.current.delete(name);
              };
            }}
          >
            {label}
          </A>
        ))}
        <i className="places-on" aria-hidden="true" ref={lineEl} />
      </nav>
      <A className="bar-who" href="/about" aria-current={who ? 'page' : undefined}>
        <span>Who</span> <span>runs it</span>
      </A>
      <FinderField view={finder} />
    </header>
  );
}
