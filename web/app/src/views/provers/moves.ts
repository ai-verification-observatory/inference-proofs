/* The Provers views' moves: what a view reads of the page before a change is drawn, and the moves it plays once it is
   drawn (on the app's engine: app/spring.ts, card/flight.ts). Every move is quiet under reduced motion and while the
   frame puts a screen back as it was (frame().still). This module and ./measure.ts are the views' only reads of the
   page's layout. */
import { useRef } from 'react';
import { reveal } from '../../app/motion';
import { arrive, DEAL, FADE, wipe } from '../../app/spring';
import { frame } from '../../app/store';
import { type CardHandle, flight } from '../../card';
import { reduced } from '../../lib/media';
import { displayed } from './measure';
import { type Form, famOf } from './model';

/* What the page showed before a change of `dep`, read while the change is rendered (a layout effect runs once React has
   drawn the change, when what was there is gone). The same snapshot is returned until `dep` changes again, null before
   any change: an effect that depends on it plays once for each change. */
export function useBefore<D, T>(dep: D, read: (was: D) => T): T | null {
  const box = useRef<{ dep: D; v: T | null }>({ dep, v: null });
  if (box.current.dep !== dep && typeof document !== 'undefined') box.current = { dep, v: read(box.current.dep) };
  return box.current.v;
}

const quiet = (): boolean => reduced() || frame().still;
const cardsOf = (row: HTMLElement): HTMLElement[] => [...row.querySelectorAll<HTMLElement>(':scope > .ipc')];
const bandOf = (row: HTMLElement): DOMRect | null =>
  row.parentElement?.querySelector('.provers-band')?.getBoundingClientRect() ?? null;

/* ---------- the home ---------- */
/* the first drawing: the cards dealt out of the bands, which are printed already (each hand within half a second); back
   from a model's card, its band printed again from the left */
export function dealHome(
  root: HTMLElement,
  rows: Iterable<HTMLElement>,
  handles: ReadonlyMap<HTMLElement, CardHandle>,
  from: string | null,
): void {
  const fam = famOf(from);
  if (fam == null) {
    if (!reduced())
      for (const row of rows) {
        const head = bandOf(row);
        const list = cardsOf(row);
        const step = Math.min(30, 120 / Math.max(1, list.length));
        list.forEach((c, i) => {
          flight(handles.get(c) ?? c, head, { delay: i * step, feel: DEAL, z: 40 + i, entrance: true });
        });
      }
    reveal(root.querySelectorAll('.provers-ttl > *, .provers-ctl > *'));
  }
  if (fam === 'm' && from && !quiet()) {
    const id = from.split('?')[0]?.split('/')[2] ?? '';
    const band = root.querySelector(`.provers-model[aria-label] .provers-band[href$="/m/${CSS.escape(id)}"]`);
    if (band instanceof HTMLElement) wipe(band);
  }
}

/* the hands as they were: where each card and each pile stood, and the model whose hand held the focus */
export type HandsBefore = { rects: Map<string, DOMRect>; piles: Map<string, DOMRect>; focus: string | null };
export function handsBefore(rows: ReadonlyMap<string, HTMLElement>): HandsBefore {
  const rects = new Map<string, DOMRect>();
  const piles = new Map<string, DOMRect>();
  let focus: string | null = null;
  for (const [id, row] of rows) {
    if (row.contains(document.activeElement)) focus = id;
    for (const c of cardsOf(row)) {
      const cid = c.getAttribute('data-id');
      if (c.getAttribute('data-kind') === 'pile') piles.set(id, c.getBoundingClientRect());
      else if (cid) rects.set(cid, c.getBoundingClientRect());
    }
  }
  return { rects, piles, focus };
}

/* a change of order or of the hand open: each hand that changed is laid again, in under half a second */
export function layHand(o: {
  row: HTMLElement;
  form: Form;
  /* the order changed (else the hand was opened or closed) */
  moved: boolean;
  /* the focus was in this hand: kept there, else on the card in the place of the pile that opened */
  focus: { spot: number } | null;
  before: HandsBefore;
  rung: string;
  handles: ReadonlyMap<HTMLElement, CardHandle>;
}): void {
  const { row, before: b } = o;
  const els = cardsOf(row).filter((c) => !c.classList.contains('ipc-pile') && displayed(c));
  const pile = cardsOf(row).find((c) => c.classList.contains('ipc-pile') && displayed(c)) ?? null;
  if (o.focus && o.form.kind === 'filed' && !row.contains(document.activeElement))
    els[Math.min(els.length - 1, o.focus.spot)]?.focus({ preventScroll: true });
  if (quiet()) return;
  if (o.form.kind !== 'flat') {
    /* a large hand opens, closes or changes order: the cards that were on the table slide to their places, flat; the
       others, and every card of a file that changes order (strips that cross are a heap), come up where they stand */
    let k = 0;
    for (const c of els) {
      const a = b.rects.get(c.getAttribute('data-id') ?? '');
      if (!a || (o.form.kind === 'filed' && o.moved)) {
        arrive(c, { o: 0 }, { feel: FADE, delay: Math.min(160, k++ * 8) });
        continue;
      }
      /* a card's moves are one at a time: the slide takes over its flight, if it is in one */
      arrive(
        c,
        (el) => {
          const n = el.getBoundingClientRect();
          const dx = a.left - n.left;
          const dy = a.top - n.top;
          return Math.abs(dx) < 1 && Math.abs(dy) < 1 ? null : { x: dx, y: dy };
        },
        { slot: 'fly', feel: DEAL },
      );
    }
  } else {
    /* a hand changes order in under half a second, however many cards it holds */
    const from = b.piles.get(o.rung) ?? bandOf(row);
    const step = Math.min(16, 120 / Math.max(1, els.length));
    els.forEach((c, i) => {
      flight(o.handles.get(c) ?? c, b.rects.get(c.getAttribute('data-id') ?? '') ?? from, {
        delay: i * step,
        feel: DEAL,
        z: 40 + i,
      });
    });
  }
  if (pile) arrive(pile, { o: 0 }, { feel: FADE });
}

/* the pile of systems not run is in the last row or a band under the table, as the CSS lays it: when the window changes
   it over, the focus goes to the form shown */
export function keepPileFocus(aside: HTMLElement): void {
  const f = document.activeElement;
  if (!(f instanceof HTMLElement) || !aside.contains(f) || displayed(f)) return;
  [...aside.querySelectorAll<HTMLElement>('.provers-pilei > .ipc')].find(displayed)?.focus({ preventScroll: true });
}

/* ---------- a model's page ---------- */
/* the first drawing: the page of figures and the buttons under the card come up in turn */
export function revealModel(root: HTMLElement): void {
  reveal(root.querySelectorAll('.provers-mbody > *, .provers-acts'), { stagger: 22, y: 8 });
}
/* where the focus is when another model is asked for: on an arrow (-1 the larger model, 1 the smaller), or lost (on
   nothing, on the page of figures, on the stage) */
export function modelFocus(body: HTMLElement | null): { near: -1 | 1 | null; lost: boolean } {
  const at = document.activeElement;
  const k = at?.getAttribute('data-near');
  return {
    near: ([-1, 1] as const).find((d) => String(d) === k) ?? null,
    lost: !at || at === document.body || !!body?.contains(at) || at.id === 'stage',
  };
}
/* the bars of the serving ladder grow from their foot, all within 500 ms */
export function growBars(body: HTMLElement): void {
  if (quiet()) return;
  const bars = [...body.querySelectorAll<HTMLElement>('.provers-lad i')];
  const step = Math.min(12, 200 / Math.max(1, bars.length));
  bars.forEach((b, k) => {
    arrive(b, { sy: 0 }, { feel: FADE, delay: k * step });
  });
}

/* ---------- on two axes ---------- */
/* the first drawing: what stands on the plots comes up in turn (from another screen of the place, its parts come up
   under the band that travelled) */
export function revealAxes(root: HTMLElement, from: string | null): void {
  const fam = famOf(from);
  if (fam == null || fam === 'axes')
    reveal(
      [
        ...root.querySelectorAll('.provers-ttl > *, .provers-cap, .provers-ch'),
        ...root.querySelectorAll('.provers-mk'),
      ],
      { stagger: 16, y: 6 },
    );
  else if (!quiet())
    for (const n of root.querySelectorAll(
      '.provers-dot, .provers-tv, .provers-lines, .provers-gl, .provers-yax, .provers-xt',
    ))
      if (n instanceof HTMLElement || n instanceof SVGElement) arrive(n, { o: 0 }, { feel: FADE, delay: 160 });
}
/* where each prover's mark stood (its dot), by prover; nothing while the frame puts a screen back */
export function dotsBefore(plane: HTMLElement | null): Map<string, DOMRect> | null {
  const out = new Map<string, DOMRect>();
  if (!plane || frame().still) return null;
  for (const mk of plane.querySelectorAll<HTMLElement>('.provers-mk')) {
    const d = mk.querySelector('.provers-dot');
    if (!d) continue;
    const b = d.getBoundingClientRect();
    for (const id of (mk.getAttribute('data-ids') || mk.getAttribute('data-id') || '').split(' ')) out.set(id, b);
  }
  return out;
}
/* another measure: each mark goes from where its dot was drawn last (a mark in its journey is taken where it is); a
   mark new to the plots comes up */
export function moveMarks(plane: HTMLElement, was: ReadonlyMap<string, DOMRect>): void {
  if (reduced()) return;
  [...plane.querySelectorAll<HTMLElement>('.provers-mk')].forEach((mk, i) => {
    const a = was.get(mk.getAttribute('data-id') ?? '');
    if (!a) {
      arrive(mk, { o: 0 }, { feel: FADE });
      return;
    }
    arrive(
      mk,
      (n) => {
        const d = n.querySelector('.provers-dot');
        if (!d) return null;
        const b = d.getBoundingClientRect();
        const dx = a.left + a.width / 2 - b.left - b.width / 2;
        const dy = a.top + a.height / 2 - b.top - b.height / 2;
        return Math.abs(dx) < 1 && Math.abs(dy) < 1 ? null : { x: dx, y: dy };
      },
      { delay: Math.min(i, 10) * 12 },
    );
  });
}
