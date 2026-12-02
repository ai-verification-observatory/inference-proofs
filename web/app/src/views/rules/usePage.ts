/* What follows the drawing of an address of Who runs it or the glossary.

   A move to the other page is one step of the history: the page starts at its top and arrives. A move inside a page
   (a part, a letter, a term) replaces the address. Back, Forward and a reload put the screen back as it was: nothing
   plays, nothing scrolls (the frame puts the reader where they were). An address that names a part, a term or a
   letter brings it under the band, on a first drawing once the faces are in too, unless the reader has moved the page
   since. */
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useLayout } from '../../app/layout';
import { scrollTo } from '../../app/motion';
import { frame, type How, useFrame } from '../../app/store';
import { useNextFrame } from '../../lib/time';
import { arriveBand, arriveChapter, type Before, measure } from './moves';
import { focusHead, place, type Refs, type Spot, seeDef, useTouched } from './place';
import type { SecId } from './sections';

/* the address drawn: its page, the part it names, the glossary's term or letter it names */
export type Drawn = {
  sec: SecId;
  item: string | null;
  term: string | null;
  letter: string | null;
};

const spotOf = (d: Drawn): Spot => {
  if (d.term) return { t: 'term', id: d.term };
  if (d.item) return { t: 'item', id: d.item };
  if (d.letter) return { t: 'letter', letter: d.letter };
  return null;
};
const sameDrawn = (a: Drawn, b: Drawn): boolean =>
  a.sec === b.sec && a.item === b.item && a.term === b.term && a.letter === b.letter;
/* the screen put back as it was (Back, Forward, a reload that keeps its position) */
const keptOf = (how: How): boolean => how.kind === 'pop' || (how.kind === 'first' && how.y != null);
/* on the first drawing, the frame's `how` reads the entry's position itself */
function firstHow(): How {
  const how = frame().how;
  if (how.kind !== 'first') return how;
  const st: unknown = typeof history === 'undefined' ? null : history.state;
  const y = st && typeof st === 'object' && 'y' in st && typeof st.y === 'number' ? st.y : null;
  return { ...how, y: how.y ?? y };
}

export function usePage(r: Refs, d: Drawn) {
  /* the address last drawn, and the spot its first drawing still brings under the band */
  const shown = useRef<{ d: Drawn | null; arrived: Spot }>({ d: null, arrived: null });
  const before = useRef<Before | null>(null);
  const touch = useTouched();
  const { sec, item, term, letter } = d;

  /* where things were before the change was drawn (Before.tsx) */
  const take = useMemo(() => (): Before | null => measure(r), [r]);
  const give = useMemo(
    () =>
      (b: Before | null): void => {
        before.current = b;
      },
    [],
  );

  useLayoutEffect(() => {
    const now: Drawn = { sec, item, term, letter };
    const s = shown.current;
    const was = s.d;
    /* run again with nothing changed (a component mounted twice in development) */
    if (was && sameDrawn(was, now)) return;
    const b = before.current;
    before.current = null;
    s.d = now;
    /* a page drawn: the first time, or the other page */
    if (!was || was.sec !== sec) {
      const first = !was;
      const how = first ? firstHow() : frame().how;
      const kept = keptOf(how);
      if (!first && !kept) window.scrollTo(0, 0);
      if (!first) arriveChapter(r, b);
      else if (how.kind !== 'first') arriveBand(r);
      s.arrived = kept ? null : spotOf(now);
      touch.reset();
      if (kept) {
        place(r, spotOf(now), false, true);
        if (!first && how.y == null) window.scrollTo(0, 0);
      } else if (!first) place(r, spotOf(now), false, false);
      if (!first) focusHead(r);
      return;
    }
    /* the part, the term or the letter named */
    const how = frame().how;
    place(r, spotOf(now), true, how.kind === 'pop');
    /* Back took the part or the letter away, and the entry kept no position */
    if (how.kind === 'pop' && how.y == null && !item && !term && !letter) window.scrollTo(0, 0);
  }, [r, sec, item, term, letter, touch]);

  /* the first drawing: the part the address names is placed once the page is laid out, and a term it opens is in
     sight, unless the reader has moved the page since */
  const settled = useNextFrame();
  useLayoutEffect(() => {
    settled.start(() => {
      const at = shown.current.arrived;
      if (!at) return;
      place(r, at, false, false);
      if (!touch.touched()) seeDef(r);
    });
    return () => settled.cancel();
  }, [r, touch, settled]);

  /* a link to the address already shown: the part it names is brought back in sight, or the top of the page */
  const same = useFrame((x) => x.same);
  const sameAt = useRef(same);
  useEffect(() => {
    if (sameAt.current === same) return;
    sameAt.current = same;
    const spot = spotOf({ sec, item, term, letter });
    place(r, spot, true, frame().how.kind === 'pop');
    if (!spot) scrollTo(0, true);
  }, [r, same, sec, item, term, letter]);

  /* the faces landed: on a first drawing, the part the address names */
  useLayout((why) => {
    const s = shown.current;
    if (why === 'fonts' && s.arrived && !touch.touched()) {
      place(r, s.arrived, false, false);
      seeDef(r);
    }
  });

  return { take, give };
}
