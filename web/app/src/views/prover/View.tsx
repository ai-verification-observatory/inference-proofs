/* A prover's page (js/prover.js, the view `prover`), drawn by React. The card is held beside a data sheet of six
   sections; the markup is prover.js's, element for element (Head, Criteria, parts, Cost, Fidelity).

   What the old page did after it drew is done in effects, in the same order and with the same measures: where the
   card's band stands (the head's two statements start at its height), whether the held column stays stuck, the rail
   that sticks and says where the reader is (the address follows it, by replace), a section, a fold or a criterion an
   address names, the card and the page pointing at each other, the turn of the card (?back=1), the keys.

   History: everything on this page replaces the address (a turn, a section scrolled to, a fold or a criterion opened or
   closed, the next prover with the arrows); a link to another screen pushes. Back, Forward and a reload put the page
   back as it was: the card on its side, the folds open, nothing plays, the frame puts the reader where they were.

   The flight of a card from the table to this page is the frame's: the card's landing place is the held card,
   <button data-key="card:<id>"> in aside.prover-held, in place once this page has drawn (its first layout effect). */
import { getRouteApi } from '@tanstack/react-router';
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { canonical, href, prover as proverAddr, side as sideAddr } from '../../app/addr';
import type { BoardSystem } from '../../app/board';
import { useKeys } from '../../app/keys';
import { useLayout } from '../../app/layout';
import { reveal, scrollTo } from '../../app/motion';
import { go, here } from '../../app/nav';
import { frame, useFrame } from '../../app/store';
import { type CardHandle, ink, useCardWorld } from '../../card';
import { A } from '../../frame/link';
import { ProverCard } from '../../frame/ProverCard';
import { Crumb, Lost, Standing, TurnIcon } from '../../frame/pieces';
import { fonts, fontsIn } from '../../lib/fonts';
import { reduced } from '../../lib/media';
import { vars } from '../../lib/vars';
import { F, type FoldState, Folds, ViewData } from './bits';
import { Cost } from './Cost';
import { Criteria } from './Criteria';
import { critSlug, isSection, type ProverParams, SECTIONS, type Section } from './def';
import { Fidelity } from './Fidelity';
import { Head } from './Head';
import { type Ctx, ctxOf, sig, stepTo, val } from './model';
import { Checks, Others, Sessions, Statement } from './parts';

const route = getRouteApi('/p/{-$id}/{-$section}/{-$item}');
const root = getRouteApi('__root__');

export function View() {
  const { p, words } = route.useLoaderData();
  const { board, view } = root.useLoaderData();
  const s = board.system(p.id);
  if (!s) return p.id ? <Lost title="No prover at this address" address={`/p/${p.id}`} /> : <Lost address="/p" />;
  return <Page p={p} s={s} c={ctxOf(board, view, words, s)} />;
}

/* what an address opens on arrival: the criterion it names, the fold it names (drawn open and still) */
const critOf = (p: ProverParams): string | null =>
  p.section === 'criteria' && p.item && p.item !== 'scope' ? critSlug(p.item) : null;
const addrOf = (x: ProverParams): string =>
  canonical(href(['p', x.id, x.section, x.item], x.back ? { back: 1 } : undefined));
const foldsOf = (p: ProverParams): FoldState =>
  p.section && p.item ? { [`${p.section}/${p.item}`]: { open: true, still: true } } : {};

/* the two hatches of the page's drawings: one-time work (as the Learn drawing prints it) and writing */
const DEFS = (
  <svg className="prover-defs" width="0" height="0" aria-hidden="true">
    <defs>
      <pattern id="prover-h-once" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="1" height="6" fill="#fff" opacity=".55" />
      </pattern>
      <pattern id="prover-h-gen" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect className="prover-h-gen" width="1" height="7" />
      </pattern>
    </defs>
  </svg>
);

function Page({ p, s, c }: { p: ProverParams; s: BoardSystem; c: Ctx }) {
  const board = c.b;
  const w = useCardWorld();
  const rootEl = useRef<HTMLDivElement>(null);
  const held = useRef<HTMLElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const card = useRef<CardHandle>(null);

  /* ---------- the state that rides in the address, kept while the address moves on ---------- */
  const [shown, setShown] = useState(s.id);
  const [crit, setCrit] = useState<string | null>(() => critOf(p));
  const [folds, setFolds] = useState<FoldState>(() => foldsOf(p));
  const [back, setBack] = useState(p.back);
  const [mark, setMark] = useState<string | null>(null);
  /* counts the draws after which something waits for the drawn page (an arrival to play, a place to travel to) */
  const [tick, setTick] = useState(0);
  /* the tab lit on the first frame: the section of the address (the page lands there) */
  const [firstTab] = useState<Section | null>(p.section);
  /* what the handlers read: the latest of everything, without drawing again */
  const m = useRef({
    s,
    params: p,
    back: p.back,
    folds,
    cur: null as Section | null,
    gone: false,
    spyOff: 0,
    /* addresses this page wrote itself: their arrival is no move of the reader's */
    wrote: new Set<string>(),
    armed: false,
    px: -1,
    py: -1,
    markT: 0,
    litT: 0,
    raf: 0,
    io: null as IntersectionObserver | null,
    reveal: null as string | null,
  });
  /* another prover (the arrows, a link to its page): the sheet is drawn again from its address, as draw() did */
  if (shown !== s.id) {
    setShown(s.id);
    setCrit(critOf(p));
    setFolds(foldsOf(p));
    setBack(p.back);
    setMark(null);
  }
  /* another address of this prover, not one the page wrote itself (a link, Back, Forward): what it opens is drawn open
     in the same draw, before the frame puts the reader back where they were (update() of js/prover.js) */
  const now = addrOf(p);
  const [taken, setTaken] = useState(now);
  if (taken !== now) {
    setTaken(now);
    if (shown === s.id && !m.current.wrote.has(now)) {
      const how = frame().how;
      if ((how.kind === 'pop' || p.back) && back !== p.back) setBack(p.back);
      if (p.section === 'criteria' && p.item !== 'scope') {
        const sl = p.item ? critSlug(p.item) : null;
        if (sl && sl !== crit && !frame().still) m.current.reveal = sl;
        setCrit(sl);
      }
      const k = `${p.section}/${p.item}`;
      if (p.item && !folds[k]?.open) setFolds((f) => ({ ...f, [k]: { open: true, still: true } }));
    }
  }

  m.current.s = s;
  m.current.back = back;
  m.current.folds = folds;

  /* ---------- the address ---------- */
  const addr = useCallback(
    (section: string | null, item: string | null, b?: boolean) =>
      href(['p', m.current.s.id, section, item], (b ?? m.current.back) ? { back: 1 } : undefined),
    [],
  );
  const write = useCallback(
    (section: string | null, item: string | null, b?: boolean) => {
      const a = canonical(addr(section, item, b));
      if (a === here()) return;
      m.current.wrote.add(a);
      go(a, { replace: true });
    },
    [addr],
  );
  /* the side of the card rides in the address (?back=1): Back and a reload put it back as it was. A turn is no step. */
  const turn = useCallback(() => {
    const b = !m.current.back;
    m.current.back = b;
    setBack(b);
    write(m.current.params.section, m.current.params.item, b);
  }, [write]);

  /* ---------- measures: the band, the held column, the rail ---------- */
  const rail = (): HTMLElement | null => sheet.current?.querySelector<HTMLElement>('.prover-rail') ?? null;
  const railTop = (): number => {
    const r = rail();
    return r ? Number.parseFloat(getComputedStyle(r).top) || 0 : 0;
  };
  const railH = (): number => {
    const r = rail();
    const el = rootEl.current;
    return (
      (r?.offsetHeight ?? 0) + (el ? Number.parseFloat(getComputedStyle(el).getPropertyValue('--prover-id-h')) || 0 : 0)
    );
  };
  /* where the band of the card stands, so that the head's two statements start at its height (--band-top, --band-h).
     Read on the front, whichever side is up: a turn is about the upright axis and moves no height. */
  const band = (): void => {
    const el = card.current?.el;
    const r = rootEl.current;
    if (!el || !r) return;
    const b = [...el.querySelectorAll('[data-part="proving"]')].find((n) => !n.closest('.ipc-back'));
    const cr = el.getBoundingClientRect();
    if (!b || !cr.height || !el.offsetHeight) return;
    const br = b.getBoundingClientRect();
    const k = el.offsetHeight / cr.height;
    if (!br.height) return;
    r.style.setProperty('--band-top', `${Math.round((br.top - cr.top) * k)}px`);
    r.style.setProperty('--band-h', `${Math.round(br.height * k)}px`);
  };
  /* the held column stays stuck only where the window holds the card and its buttons; under that it scrolls with the
     page (.is-loose) */
  const fitHeld = (): void => {
    const h = held.current;
    const r = rootEl.current;
    const acts = h?.querySelector<HTMLElement>('.prover-acts');
    if (!h || !r || !acts) return;
    const cs = getComputedStyle(h);
    r.style.setProperty('--acts-h', `${acts.offsetHeight}px`);
    h.classList.remove('is-loose');
    h.classList.toggle(
      'is-loose',
      cs.position === 'sticky' && (Number.parseFloat(cs.top) || 0) + h.offsetHeight + 16 > innerHeight,
    );
  };
  /* a plot draws itself when its section comes into view; a page put back as it was (Back, a reload) is drawn whole */
  const watch = (): void => {
    const sh = sheet.current;
    if (!sh) return;
    m.current.io?.disconnect();
    const secs = sh.querySelectorAll('.prover-sec');
    const whole = typeof IntersectionObserver === 'undefined' || reduced() || frame().still;
    sh.classList.toggle('is-whole', whole);
    if (whole) {
      for (const n of secs) n.classList.add('is-in');
      return;
    }
    for (const n of secs) n.classList.remove('is-in');
    const io = new IntersectionObserver(
      (es) => {
        for (const e of es)
          if (e.isIntersecting) {
            e.target.classList.add('is-in');
            io.unobserve(e.target);
          }
      },
      { rootMargin: '0px 0px -12% 0px' },
    );
    m.current.io = io;
    for (const n of secs) io.observe(n);
  };
  /* a change of state that is no move of the reader's (the first placement, a size, a page put back) is made in one frame */
  const flatly = (n: Element, fn: () => void): void => {
    n.classList.add('is-flat');
    fn();
    void (n instanceof HTMLElement ? n.offsetWidth : 0);
    requestAnimationFrame(() => requestAnimationFrame(() => n.classList.remove('is-flat')));
  };
  /* the one mark of where the reader is: the tab, its line under it */
  const light = (now: Section | null, flat: boolean): void => {
    const r = rail();
    if (!r) return;
    const on = r.querySelector<HTMLElement>('.prover-tabs-on');
    const tabs = r.querySelector<HTMLElement>('.prover-tabs');
    const tab = now ? r.querySelector<HTMLElement>(`[data-tab="${now}"]`) : null;
    if (!on || !tabs) return;
    tabs.classList.add('is-live');
    for (const a of r.querySelectorAll('[data-tab]')) a.toggleAttribute('aria-current', a === tab);
    const set = (): void => {
      if (tab) {
        on.style.transform = `translateX(${tab.offsetLeft}px) scaleX(${tab.offsetWidth / 100})`;
        on.style.opacity = '1';
      } else on.style.opacity = '0';
    };
    if (flat) flatly(r, set);
    else if (on.style.opacity !== '1') flatly(on, set);
    else set();
    /* a row of tabs wider than a narrow window scrolls: the current tab is brought into it */
    if (tab && tabs.scrollWidth > tabs.clientWidth + 1) {
      const x = Math.max(
        0,
        Math.min(tab.offsetLeft - (tabs.clientWidth - tab.offsetWidth) / 2, tabs.scrollWidth - tabs.clientWidth),
      );
      if (flat || reduced()) tabs.scrollLeft = x;
      else tabs.scrollTo({ left: x, behavior: 'smooth' });
    }
  };
  const stick = (flat: boolean): void => {
    const r = rail();
    const el = rootEl.current;
    if (!r || !el) return;
    const stuck = r.getBoundingClientRect().top <= railTop() + 1;
    if (stuck === el.classList.contains('is-stuck')) return;
    if (flat || frame().still) flatly(el, () => el.classList.toggle('is-stuck', stuck));
    else el.classList.toggle('is-stuck', stuck);
  };
  /* where the reader is: the rail says it, and so does the address. While the page travels to a section the rail
     already says that section, and does not run through the ones on the way. */
  const place = (first: boolean): void => {
    const sh = sheet.current;
    if (!rail() || !sh || m.current.gone) return;
    stick(first);
    if (m.current.spyOff && !first) return;
    const line = railTop() + railH() + 28;
    let now: Section | null = null;
    for (const n of sh.querySelectorAll<HTMLElement>('.prover-sec'))
      if (n.getBoundingClientRect().top <= line && isSection(n.dataset.sec)) now = n.dataset.sec;
    if (now && innerHeight + scrollY >= document.documentElement.scrollHeight - 2) now = 'sessions';
    if (now !== m.current.cur || first) {
      m.current.cur = now;
      light(now, first);
      const pr = m.current.params;
      if (!first && !frame().finder.open && (pr.section || null) !== now && !(now == null && pr.item)) {
        m.current.params = { ...pr, section: now, item: null, back: m.current.back };
        write(now, null);
      }
    }
  };
  /* a mark on the card is the reader's: it never comes from the page moving under a pointer at rest */
  const letGo = (): void => {
    m.current.armed = false;
    clearTimeout(m.current.markT);
    setMark(null);
  };
  /* a section lands with its own air under the rail and nothing of the section before it in sight; an item lands
     20 px under the rail */
  const goTo = (section: Section | null, smooth: boolean, item: string | null = null): void => {
    const sh = sheet.current;
    if (!sh) return;
    const slug = item ? critSlug(item) : null;
    const sec = section ? sh.querySelector<HTMLElement>(`.prover-sec[data-sec="${section}"]`) : null;
    const n =
      (item &&
        (sh.querySelector(`.prover-fold[data-item="${section}/${item}"]`) ??
          sh.querySelector(`.prover-cr[data-crit="${slug}"]`))) ||
      sec;
    const y = n ? n.getBoundingClientRect().top + scrollY - railTop() - railH() - (n === sec ? -1 : 20) : 0;
    if (sec) {
      sec.classList.add('is-in');
      m.current.cur = section;
      light(section, !smooth);
    }
    letGo();
    m.current.spyOff++;
    const took = scrollTo(Math.max(0, y), smooth);
    if (!took) stick(true);
    setTimeout(() => {
      m.current.spyOff--;
      place(false);
    }, took + 40);
  };
  const goToRef = useRef(goTo);
  goToRef.current = goTo;
  const placeRef = useRef(place);
  placeRef.current = place;

  /* ---------- drawn: measure, place, watch; on arrival, land on the section of the address ---------- */
  const drawn = useRef(false);
  const inked = useMemo(() => vars({ '--m': ink(w, s.rungRef) }), [w, s.rungRef]);
  const id = s.id;
  // biome-ignore lint/correctness/useExhaustiveDependencies: drawn again for each prover, as draw() was
  useLayoutEffect(() => {
    void id;
    fitHeld();
    watch();
    placeRef.current(true);
    band();
    /* the head arrives, unless the page is put back as it was, or is the page the server drew */
    if (!frame().still && frame().how.kind !== 'first') {
      const h = sheet.current?.querySelector('.prover-head');
      if (h) reveal(h.children, drawn.current ? { stagger: 30, y: 8 } : { stagger: 40, y: 10 });
    }
    drawn.current = true;
  }, [id]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as mount() did
  useEffect(() => {
    const st = m.current;
    st.gone = false;
    const how = frame().how;
    /* an address with a section lands there, unless the frame brings the reader back to where they were (how.y) */
    const land = (): void => {
      if (st.gone) return;
      const pr = st.params;
      if (pr.section && how.y == null && scrollY < 4) goToRef.current(pr.section, false, pr.item);
      placeRef.current(true);
    };
    /* the old app drew its first screen once the faces were in: the place of a section is measured with them */
    let r = requestAnimationFrame(() => {
      if (fontsIn()) land();
      else void fonts().then(() => (r = requestAnimationFrame(land)));
    });
    const onScroll = (): void => {
      if (st.armed || card.current?.el?.classList.contains('has-mark')) letGo();
      if (!st.raf)
        st.raf = requestAnimationFrame(() => {
          st.raf = 0;
          placeRef.current(false);
        });
    };
    addEventListener('scroll', onScroll, { passive: true });
    return () => {
      st.gone = true;
      cancelAnimationFrame(r);
      removeEventListener('scroll', onScroll);
      st.io?.disconnect();
      clearTimeout(st.markT);
      clearTimeout(st.litT);
    };
  }, []);
  /* the window changed size, or the faces landed: measure again, in the same frame, and play nothing */
  useLayout(() => {
    fitHeld();
    band();
    placeRef.current(true);
  });

  /* ---------- a new address on this page (update() of js/prover.js) ---------- */
  const prevP = useRef(p);
  // biome-ignore lint/correctness/useExhaustiveDependencies: run for each address the router hands over
  useLayoutEffect(() => {
    const was = prevP.current;
    prevP.current = p;
    const st = m.current;
    const a = addrOf(p);
    /* the same address handed over again (the router loads it once more): nothing to do */
    if (a === addrOf(was)) return;
    /* an address the page wrote itself (a turn, a section scrolled to, a fold opened) */
    if (st.wrote.has(a)) {
      st.wrote.delete(a);
      st.params = p;
      return;
    }
    const how = frame().how;
    if (was.id !== p.id) {
      /* another prover: the same card takes the other record (its numerals roll); the sheet is drawn again */
      const cur = st.cur;
      st.params = p;
      st.back = p.back;
      if (how.y == null) {
        if (p.section) goToRef.current(p.section, false, p.item);
        else if (cur) window.scrollTo(0, 0);
      }
      return;
    }
    /* Back and Forward put the card back on the side it showed, and an address that asks for the back gets it (drawn
       so above). A link inside the page does not turn a card that lies on its back: the address takes the side the
       card shows. */
    let q = p;
    if (how.kind === 'pop' || p.back) st.back = p.back;
    else if (st.back) {
      q = { ...p, back: true };
      queueMicrotask(() => {
        if (!st.gone && st.params === q) write(q.section, q.item);
      });
    }
    const moved = q.section !== st.params.section;
    st.params = q;
    if (st.reveal) {
      const b = sheet.current?.querySelector(`#prover-crb-${st.reveal}`);
      st.reveal = null;
      if (b) reveal(b.children, { stagger: 30, y: 8 });
    }
    if (how.y == null && (moved || q.item)) goToRef.current(q.section, how.kind !== 'pop', q.item);
  }, [p]);
  /* a link to the address already shown: its item is brought back in sight */
  const same = useFrame((x) => x.same);
  const sameWas = useRef(same);
  useEffect(() => {
    if (sameWas.current === same) return;
    sameWas.current = same;
    const pr = m.current.params;
    goToRef.current(pr.section, true, pr.item);
  }, [same]);
  /* once drawn: a criterion the reader opened arrives */
  // biome-ignore lint/correctness/useExhaustiveDependencies: run once the draw that tick asked for is done
  useLayoutEffect(() => {
    const st = m.current;
    if (st.reveal) {
      const b = sheet.current?.querySelector(`#prover-crb-${st.reveal}`);
      st.reveal = null;
      if (b) reveal(b.children, { stagger: 30, y: 8 });
    }
  }, [tick]);

  /* ---------- the reader's gestures on the sheet ---------- */
  const setItem = useCallback(
    (section: Section, item: string, on: boolean) => {
      m.current.params = { ...m.current.params, section, item: on ? item : null, back: m.current.back };
      write(section, on ? item : null);
    },
    [write],
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: the listeners read the latest through m
  useEffect(() => {
    const sh = sheet.current;
    if (!sh) return;
    const st = m.current;
    /* a criterion opened or closed; a tab of the rail: the page travels to its section, the address follows */
    const click = (e: MouseEvent): void => {
      const t = e.target instanceof Element ? e.target : null;
      const tg = t?.closest<HTMLElement>('.prover-cr-t');
      if (tg) {
        const row = tg.closest<HTMLElement>('.prover-cr');
        const sl = row?.dataset.crit ?? '';
        const on = tg.getAttribute('aria-expanded') !== 'true';
        if (on && !frame().still) st.reveal = sl;
        setCrit(on ? sl : null);
        setTick((n) => n + 1);
        setItem('criteria', sl, on);
        return;
      }
      const tab = t?.closest<HTMLElement>('[data-tab]');
      if (tab && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        e.stopPropagation();
        const sec = isSection(tab.dataset.tab) ? tab.dataset.tab : null;
        st.params = { ...st.params, section: sec, item: null, back: st.back };
        write(sec, null);
        goToRef.current(sec, true);
        sh.querySelector<HTMLElement>(`#prover-h-${sec}`)?.focus({ preventScroll: true });
      }
    };
    /* a fold opened or closed by the reader: the address keeps it; one the page opened itself says nothing */
    const toggle = (e: Event): void => {
      const d = e.target;
      if (!(d instanceof HTMLDetailsElement) || !d.matches('.prover-fold')) return;
      const k = d.dataset.item ?? '';
      const f = st.folds[k];
      if (!!f?.open === d.open) return;
      setFolds((x) => ({ ...x, [k]: { open: d.open, still: d.open ? !!x[k]?.still : false } }));
      const [section = '', item = ''] = k.split('/');
      if (isSection(section)) setItem(section, item, d.open);
    };
    /* the card and the page are the same thing: pointing at one marks the other. A row, a figure, a block: not a whole
       section, and never a tab of the rail. */
    const partOf = (e: Event): HTMLElement | null => {
      const t = e.target instanceof Element ? e.target : null;
      const n = t?.closest<HTMLElement>('[data-part]:not(.prover-sec)');
      return n && sh.contains(n) ? n : null;
    };
    const point = (e: Event): void => {
      const n = partOf(e);
      clearTimeout(st.markT);
      st.markT = window.setTimeout(() => setMark(n ? (n.dataset.part ?? null) : null), n ? 110 : 60);
    };
    /* only a pointer that really moved arms the mark (a scroll fires pointerover on what arrives under a pointer at rest) */
    const move = (e: PointerEvent): void => {
      if (e.clientX === st.px && e.clientY === st.py) return;
      st.px = e.clientX;
      st.py = e.clientY;
      if (!(e.target instanceof Node) || !sh.contains(e.target)) return;
      if (!st.armed) {
        st.armed = true;
        point(e);
      }
    };
    const over = (e: Event): void => {
      if (st.armed) point(e);
    };
    const focusin = (e: Event): void => {
      if (e.target instanceof Element && e.target.matches(':focus-visible')) point(e);
    };
    const off = (): void => {
      clearTimeout(st.markT);
      setMark(null);
    };
    sh.addEventListener('click', click, true);
    sh.addEventListener('toggle', toggle, true);
    addEventListener('pointermove', move, { passive: true });
    sh.addEventListener('pointerover', over);
    sh.addEventListener('focusin', focusin);
    sh.addEventListener('pointerleave', off);
    sh.addEventListener('focusout', off);
    return () => {
      sh.removeEventListener('click', click, true);
      sh.removeEventListener('toggle', toggle, true);
      removeEventListener('pointermove', move);
      sh.removeEventListener('pointerover', over);
      sh.removeEventListener('focusin', focusin);
      sh.removeEventListener('pointerleave', off);
      sh.removeEventListener('focusout', off);
    };
  }, []);

  /* the part under the pointer on the card lights its rows on the page */
  const onPart = useCallback((part: string | null) => {
    const sh = sheet.current;
    if (!sh) return;
    for (const n of sh.querySelectorAll('.is-lit')) n.classList.remove('is-lit');
    if (part) for (const n of sh.querySelectorAll(`[data-part="${part}"]`)) n.classList.add('is-lit');
  }, []);
  /* a click on a part of the card that marks something on the page leads there; a click on plain stock turns the card */
  const onCard = (e: React.MouseEvent<HTMLButtonElement>): void => {
    const sh = sheet.current;
    const st = m.current;
    const t = e.target instanceof Element ? e.target : null;
    const pn = e.detail ? t?.closest<HTMLElement>('[data-part]') : null;
    const targetOf = (part: string): HTMLElement | null =>
      [...(sh?.querySelectorAll<HTMLElement>(`[data-part="${part}"]`) ?? [])].find(
        (n) => n.offsetParent !== null && !n.closest('[hidden]'),
      ) ?? null;
    const to = pn && e.currentTarget.contains(pn) && pn.dataset.part ? targetOf(pn.dataset.part) : null;
    if (!to) {
      turn();
      return;
    }
    const sec = to.closest<HTMLElement>('.prover-sec');
    let took = 420;
    if (sec === to) goTo(isSection(sec.dataset.sec) ? sec.dataset.sec : null, true);
    else {
      letGo();
      st.spyOff++;
      took = scrollTo(to, true, { block: 'center' });
      setTimeout(() => {
        st.spyOff--;
        placeRef.current(false);
      }, took + 40);
    }
    if (sec) sec.classList.add('is-in');
    clearTimeout(st.litT);
    st.litT = window.setTimeout(() => {
      to.classList.add('is-lit', 'is-shown');
      st.litT = window.setTimeout(() => to.classList.remove('is-shown', 'is-lit'), 900);
    }, took);
  };

  /* ---------- keys: f turns the card; left and right, the next prover on the same model ---------- */
  const step = (d: number): void => {
    const n = stepTo(board, m.current.s, d);
    const cur = m.current.cur;
    if (n.id !== m.current.s.id) go(proverAddr(n.id, cur && cur !== 'criteria' ? cur : null), { replace: true });
  };
  /* f turns the card; left and right, the next prover on the same model */
  const keyMap: Readonly<Record<string, () => undefined>> = Object.fromEntries([
    ['f', () => void turn()],
    ['ArrowRight', () => void step(1)],
    ['ArrowLeft', () => void step(-1)],
  ]);
  useKeys(keyMap);
  const openOther = useCallback((id: string, el: HTMLElement) => {
    const cur = m.current.cur;
    go(proverAddr(id, cur && cur !== 'criteria' ? cur : null), { from: el });
  }, []);

  /* ---------- the page ---------- */
  const r = s.rungRef;
  const px = val(s.proving_x);
  const sibs = r.systems.filter((x) => x.id !== s.id);
  const sib = sibs.length === 1 ? sibs[0] : undefined;
  const any = board.systems.some((x) => x.id !== s.id);
  // biome-ignore lint/correctness/useExhaustiveDependencies: c is read from s and the data, which are the route's
  const sheetBody = useMemo(
    () => (
      <Fragment key={s.id}>
        {DEFS}
        <Head c={c} />
        <nav className="prover-rail" aria-label={`Sections of ${s.name}’s page`}>
          <div className="prover-tabs">
            {SECTIONS.map(([id, name]) => (
              <A
                key={id}
                className="d"
                href={proverAddr(s.id, id)}
                data-tab={id}
                aria-current={firstTab === id ? true : undefined}
              >
                {name}
              </A>
            ))}
            <i className="prover-tabs-on" />
          </div>
        </nav>
        <Criteria c={c} open={crit} />
        <Statement c={c} />
        <Checks c={c} />
        <Cost c={c} />
        <Fidelity c={c} />
        <Sessions c={c} />
        <Others c={c} open={openOther} />
      </Fragment>
    ),
    [s.id, crit, firstTab, openOther],
  );
  return (
    <ViewData value={c.view}>
      <div className={`page prover ${inked}`} ref={rootEl}>
        <Crumb to="/">Provers</Crumb>
        <A className="prover-id" tabIndex={-1} aria-hidden="true" href={proverAddr(s.id)}>
          <b className="d">{s.name}</b>
          <Standing passed={s.passed} standing={s.standing} />
          <span className="prover-id-m inkband d">{r.model.split(' ').slice(0, 3).join(' ')}</span>
          {px != null ? <F n={sig(px)} u="×" /> : null}
        </A>
        <div className="prover-grid">
          <aside className="prover-held hand-size" ref={held}>
            <ProverCard
              ref={card}
              system={s}
              size="hand"
              open={false}
              side={back ? 'back' : 'front'}
              mark={mark}
              onPart={onPart}
              onClick={onCard}
              data-autofocus=""
            />
            <div className="prover-acts">
              <button className="btn" type="button" data-turn="" aria-pressed={back} onClick={turn}>
                <TurnIcon />
                <span>Turn over</span>
              </button>
              <A className="btn" data-pair="" hidden={!any} href={sideAddr(s.id, sib ? sib.id : null)}>
                {sib ? `Side by side with ${sib.name}` : 'Side by side'}
              </A>
            </div>
          </aside>
          <div className="prover-sheet" ref={sheet}>
            <Folds value={folds}>{sheetBody}</Folds>
          </div>
        </div>
      </div>
    </ViewData>
  );
}
