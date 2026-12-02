/* What follows the drawing of an address of Rules, Who runs it or the glossary.

   A move to another chapter is one step of the history: the page starts at its top, the chapter arrives, the line
   glides under its name. A move inside a chapter (a rule opened or closed, a part, a letter, a term) replaces the
   address: the rule acted on stays where it was and the others move to their places. Back, Forward and a reload put
   the screen back as it was: nothing plays, nothing scrolls (the frame puts the reader where they were). An address
   that names a rule, a part, a term or a letter brings it under the band, on a first drawing once the faces are in
   too, unless the reader has moved the page since. */
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useLayout } from '../../app/layout';
import { scrollTo } from '../../app/motion';
import type { Run } from '../../app/spring';
import { frame, type How, useFrame } from '../../app/store';
import { useNextFrame } from '../../lib/time';
import { arriveBand, arriveChapter, type Before, fold, markChapter, measure } from './moves';
import { focusHead, place, type Refs, type Spot, seeDef, showItem, useTouched } from './place';
import type { SecId } from './sections';

/* the address drawn: its chapter (null: the contents), the rule it opens or the part it names, the glossary's term or
   letter it names */
export type Drawn = {
  sec: SecId | null;
  form: 'fold' | 'flat' | null;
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
  a.sec === b.sec && a.form === b.form && a.item === b.item && a.term === b.term && a.letter === b.letter;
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
  /* the address last drawn, and the moves it started */
  const shown = useRef<{ d: Drawn | null; moving: Run[]; arrived: Spot }>({ d: null, moving: [], arrived: null });
  const before = useRef<Before | null>(null);
  const touch = useTouched();
  const { sec, form, item, term, letter } = d;

  /* where things were before the change was drawn (Before.tsx) */
  const take = useMemo(
    () => (): Before | null => measure(r, shown.current.d?.form === 'fold' ? shown.current.d.item : null),
    [r],
  );
  const give = useMemo(
    () =>
      (b: Before | null): void => {
        before.current = b;
      },
    [],
  );

  useLayoutEffect(() => {
    const now: Drawn = { sec, form, item, term, letter };
    const s = shown.current;
    const was = s.d;
    /* run again with nothing changed (a component mounted twice in development) */
    if (was && sameDrawn(was, now)) return;
    const b = before.current;
    before.current = null;
    const stop = (): void => {
      for (const x of s.moving.splice(0)) x.stop();
    };
    s.d = now;
    /* a chapter drawn: the first time, or another chapter */
    if (!was || was.sec !== sec) {
      const first = !was;
      const how = first ? firstHow() : frame().how;
      const kept = keptOf(how);
      stop();
      if (!first && !kept) window.scrollTo(0, 0);
      markChapter(r, was?.sec ?? sec);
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
    if (!sec) return;
    const how = frame().how;
    /* a flat chapter, the glossary: the part, the term or the letter named */
    if (form === 'flat') {
      place(r, spotOf(now), true, how.kind === 'pop');
      /* Back took the part or the letter away, and the entry kept no position */
      if (how.kind === 'pop' && how.y == null && !item && !term && !letter) window.scrollTo(0, 0);
      return;
    }
    /* a rule opened or closed in place */
    if (was.item === item) return;
    stop();
    s.moving = fold(r, b, was.item, item, how.kind === 'pop');
  }, [r, sec, form, item, term, letter, touch]);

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
    const spot = spotOf({ sec, form, item, term, letter });
    if (form === 'fold' && item) showItem(r, item);
    else if (form === 'flat') place(r, spot, true, frame().how.kind === 'pop');
    if (!spot) scrollTo(0, true);
  }, [r, same, sec, form, item, term, letter]);

  /* the window changed size, or the faces landed: the line under the chapter, and on a first drawing the part the
     address names */
  useLayout((why) => {
    const s = shown.current;
    markChapter(r, s.d?.sec ?? null);
    if (why === 'fonts' && s.arrived && !touch.touched()) {
      place(r, s.arrived, false, false);
      seeDef(r);
    }
  });

  /* the moves of the page end with it */
  useEffect(
    () => () => {
      for (const x of shown.current.moving.splice(0)) x.stop();
    },
    [],
  );

  return { take, give };
}
