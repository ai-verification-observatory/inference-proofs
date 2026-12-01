// biome-ignore-all lint/security/noDangerouslySetInnerHtml: the site's own text and markup (view.json, learn.json), drawn as learn.js drew it
/* Learn (js/learn.js, the view `learn`): the hub, the steps of one request (in chapters, ending on the card) and the
   articles, drawn by React.

   The markup is learn.js's, element for element: what it wrote as a template string is a string of model.ts, rendered
   where it wrote innerHTML; what it built and changed is JSX; a style attribute is a class of lib/vars.ts. What it did
   after it drew is done in layout effects, in the same order: the page back at its top, the card printed part by part
   (the part laid with a head that crosses it, the figure flying from its sentence to its place on the card), the card
   turned, the part pointed at, the focus kept.

   History: a step is one entry; Previous is the way back (up). A turn, another prover, the rule opened or closed
   replace the address. Back, Forward and a reload put the screen back as it was: nothing plays (frame().still). */
import { getRouteApi } from '@tanstack/react-router';
import { type MouseEvent, type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { href, prover as proverAddr, rule, term as termAddr } from '../../app/addr';
import type { BoardSystem } from '../../app/board';
import { useKeys } from '../../app/keys';
import { useLayout } from '../../app/layout';
import { reveal, roll, scrollTo } from '../../app/motion';
import { addressOf, go, up } from '../../app/nav';
import { arrive, FADE, type Feel, MOVE, release, SWAP, spring, wipe as wipeOpen } from '../../app/spring';
import { frame } from '../../app/store';
import { Card, type CardHandle, ink, partSide, parts, useCardWorld } from '../../card';
import {
  checkInk as cardCheckInk,
  gradeInk as cardGradeInk,
  checkName,
  checkWords,
  val as cval,
} from '../../card/model';
import { A } from '../../frame/link';
import { ProverCard } from '../../frame/ProverCard';
import { Arrow, Standing, TurnIcon } from '../../frame/pieces';
import { fmt, sig } from '../../lib/format';
import { is, reduced } from '../../lib/media';
import { vars } from '../../lib/vars';
import { chosen } from './chosen';
import { Drawing, type Play } from './Drawing';
import { proverOf, retire, stepHref } from './def';
import { type Env, fx as fxOf, geometry, hubHeight, lightOf, type Measured, SERVER_ENV } from './draw';
import { type Align, articleBody, HEAD_STEP, lCheckInk, learnModel, lGradeInk } from './model';
import { CH, CHECK_DRAW, ctx, steps } from './steps';
import { ah, esc, sid, texts } from './text';

const learnApi = getRouteApi('/learn/{-$a}/{-$b}/$');
const rootApi = getRouteApi('__root__');
const html = (h: string) => ({ __html: h });
const cx = (...c: (string | false | null | undefined)[]): string => c.filter(Boolean).join(' ');
/* the one-column form (css/learn.css has the same query): the card under the reading column, Back and Next in a
   fixed foot */
const ONE_Q = '(max-width:1099px),(max-height:649px)';
const ONE = (): boolean => typeof matchMedia !== 'undefined' && matchMedia(ONE_Q).matches;
/* a figure on its way to the card runs along its baseline first, then rises: its rise is a softer spring than its run,
   and leaves 50 ms later */
const RISE: Feel = { frequency: 0.2, damping: 1 };

function useLearn() {
  const { board, view } = rootApi.useLoaderData();
  const d = learnApi.useLoaderData();
  const w = useCardWorld();
  const S = steps(board.ip);
  const T = texts(board, view);
  const M = useMemo(
    () => learnModel(board, view, T, S, d.words, d.proverWords, d.rules, w),
    [board, view, T, S, d.words, d.proverWords, d.rules, w],
  );
  return { board, view, d, w, S, T, M };
}

/* the hub or a step and an article are two screens of one view for the frame, two for learn.js (an article was
   mounted afresh): moving from one to the other, the page starts at its top and the focus goes where the frame puts it
   on a new screen (frame/Frame.tsx) */
function useArrival(root: React.RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const fr = frame();
    if (fr.how.first || !fr.from || !/^\/learn(\/|\?|$)/.test(fr.from)) return;
    if (!fr.how.pop && fr.how.y == null) window.scrollTo(0, 0);
    const auto = root.current?.querySelector<HTMLElement>('[data-autofocus]');
    const r = auto?.getBoundingClientRect();
    const f = auto && r && r.width > 0 && r.bottom > 0 && r.top < innerHeight ? auto : document.getElementById('stage');
    f?.focus({ preventScroll: true });
  }, [root]);
}

export function View() {
  const { p } = learnApi.useLoaderData();
  return p.at === 'read' ? <Read /> : <Walk />;
}

/* ================= the hub and the steps ================= */
type Mode = 'hub' | 'step' | 'final';
type Was = { mode: Mode; i: number; id: string; side: 'front' | 'back'; open: boolean };
type FlightSrc = { src: Element; box: Element; dst: Element; wait: Element; rect: boolean };

function Walk() {
  const { board, d, w, S, T, M } = useLearn();
  const { p, search: q } = d;
  const L = M.L;
  const first = board.systems[0];
  const sys0 = proverOf(board, q.prover);
  if (!sys0 || !first) throw new Error('Learn needs a prover on the board');
  const sys: BoardSystem = sys0;
  const c = useMemo(() => ctx(sys), [sys]);
  const item = useMemo(() => ({ kind: 'prover' as const, data: sys }), [sys]);
  let i = p.at === 'hub' ? -1 : S.index(p.step);
  if (p.at !== 'hub' && i < 0) i = 0;
  const stI = S.list[i];
  const mode: Mode = p.at === 'hub' || !stI ? 'hub' : stI.final ? 'final' : 'step';
  const st = mode === 'step' ? (stI ?? null) : null;
  /* the side of the card: the one the address names, else the one this step prints on */
  const sd: 'front' | 'back' =
    q.side === 'back' || q.side === 'front' ? q.side : mode === 'step' ? S.sideAt(i) : 'front';
  const open = mode === 'step' && q.open === 'rule';
  const LAST = S.LAST;

  /* ---------- what the screen holds besides the address ---------- */
  const [side, setSideS] = useState(sd);
  const sideRef = useRef(sd);
  const setSide = (v: 'front' | 'back'): void => {
    sideRef.current = v;
    setSideS(v);
  };
  const [printed, setPrinted] = useState<string[] | null>(() => (mode === 'step' ? S.printedAt(i) : null));
  const markOf = (name: string | null | undefined, sv: 'front' | 'back'): string | null =>
    name && partSide(w, item, name, sv, 'hand') === sv ? name : null;
  const [mark, setMark] = useState<string | null>(() => (st ? markOf(st.part ?? st.mark, sd) : null));
  const [env, setEnv] = useState<Env>(SERVER_ENV);
  const [one, setOne] = useState(false);
  const [pickOpen, setPickOpen] = useState(false);
  const [play, setPlay] = useState<(Play & { key: string }) | null>(null);
  const [still, setStill] = useState(true);
  const [meas, setMeas] = useState<{ key: string; m: Measured } | null>(null);
  const [pointed, setPointed] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const root = useRef<HTMLDivElement>(null);
  const main = useRef<HTMLDivElement>(null);
  const draw = useRef<HTMLDivElement>(null);
  const below = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const pickBox = useRef<HTMLDivElement>(null);
  const cardBox = useRef<HTMLDivElement>(null);
  const navEl = useRef<HTMLElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const card = useRef<CardHandle>(null);
  const wasRef = useRef<Was | null>(null);
  const pending = useRef<number[]>([]);
  const ghosts = useRef<HTMLElement[]>([]);
  const after = useRef<(() => void) | null>(null);
  const arrived = useRef(0);
  const heroWas = useRef<string | null>(null);
  useArrival(root);

  /* ---------- addresses ---------- */
  const q2 = (extra?: Record<string, string | null>) => ({ prover: sys.id, ...(extra ?? {}) });
  const stepH = (k: number, extra?: Record<string, string | null>): string =>
    stepHref(S.list[k]?.id ?? 'request', q2(extra));
  const hubHref = (): string => href('learn', sys.id === first.id ? undefined : { prover: sys.id });
  /* this very screen for a prover, a side of the card and the rule open or closed: the side is in the address only
     when it is not the one the step prints */
  const natural = mode === 'step' ? S.sideAt(i) : 'front';
  const sameHref = (id: string, sdv: 'front' | 'back', op: boolean): string => {
    const o: Record<string, string | null> = {
      prover: id,
      side: sdv !== natural ? sdv : null,
      open: op ? 'rule' : null,
    };
    if (mode !== 'hub') return stepHref(S.list[i]?.id ?? 'request', o);
    if (id === first.id) o.prover = null;
    return href('learn', o);
  };

  /* ---------- the drawing, laid out from the width of its own box ---------- */
  const hub = mode === 'hub';
  const g = useMemo(() => geometry(env, hub, c, M.NP, M.NR), [env, hub, c, M]);
  const light = lightOf(g, hub ? null : st);
  const body = st ? M.body(st, c) : null;
  const ck = st?.check ? c.s.checks.find((k) => k.id === st.check) : undefined;
  const cdraw = st?.check ? CHECK_DRAW[st.check] : undefined;
  const mkey = `${g.W}/${g.bh}/${i}/${sys.id}/${env.R}/${env.phone}`;
  const fx =
    st && body
      ? fxOf(
          g,
          env,
          st,
          c,
          body.places ?? null,
          {
            verdict: (ck && cdraw?.verdict[ck.state]) || null,
            check: st.check ?? null,
            alt: cdraw?.alt ?? null,
            strike: !!cdraw?.strike,
            mlt: c.s.fidelity.matched_leading_tokens,
            NP: M.NP,
            NR: M.NR,
            sig: (x) => sig(x),
          },
          meas?.key === mkey ? meas.m : null,
        )
      : null;
  const playNow = play && play.key === `${i}/${sys.id}` ? play : null;
  /* the two sides stand under the parts of the drawing they measure */
  const al: Align | null = g.small
    ? null
    : { ml: g.it.prompt.x, w: g.it.reply.x - g.it.prompt.x, bar: g.it.prompt.w - 24 };

  /* ---------- the text under the drawing: the rule opened at the moment the step was drawn ---------- */
  const openAt = useRef<{ key: string; open: boolean }>({ key: '', open });
  const bkey = `${mode}/${i}/${sys.id}`;
  if (openAt.current.key !== bkey) openAt.current = { key: bkey, open };
  const openBuilt = openAt.current.open;
  // biome-ignore lint/correctness/useExhaustiveDependencies: drawn again for another step, prover or layout of the sides
  const belowHtml = useMemo(() => {
    if (!st || !body) return '';
    const terms = (body.terms ?? []).map((t) => T.term(t)).filter(Boolean);
    const mean = (body.mean ?? []).filter(Boolean);
    return `<div class="learn-call" aria-live="polite">${body.call || ''}${body.sides ? M.sidesHTML(c, al) : ''}</div>
        ${terms.length ? `<p class="learn-terms">${terms.join('')}</p>` : ''}
        ${mean.length ? `<div class="learn-means">${mean.map((m) => `<p class="learn-mean">${m}</p>`).join('')}</div>` : ''}
        ${body.note ? `<p class="learn-note label">${esc(body.note)}</p>` : ''}
        ${body.rule ? `<details class="disclosure learn-why"${openBuilt ? ' open' : ''}><summary><span>${esc(body.rule.label)}</span></summary><div class="learn-whyb">${openBuilt ? body.rule.html : ''}</div></details>` : ''}
        <p class="learn-deep">${(body.deep ?? []).map(([t, h]) => `<a class="lnk" href="${ah(h)}">${esc(t)}</a>`).join('')}</p>`;
  }, [bkey, openBuilt, al?.ml, al?.w, al?.bar]);
  const HERO_RE = /<p class="learn-hero" data-fly><span class="fig"><b>([^<]*)<\/b>/;

  /* ---------- the focus, as it was before this render ---------- */
  const fk = useRef<string | null>(null);
  if (typeof document !== 'undefined') fk.current = focusKey();
  function focusKey(): string | null {
    const a = document.activeElement;
    if (!a || a === document.body) return 'body';
    if (!root.current?.contains(a)) return null;
    for (const k of ['.learn-pickb', '.learn-turn', '.learn-next', '.learn-prev']) if (a.closest(k)) return k;
    if (a.closest('.learn-chs')) return '.learn-chs [aria-current]';
    const src = a.closest<HTMLElement>('.learn-src');
    if (src) return `.learn-src[data-part="${src.dataset.part ?? ''}"]`;
    if (a.closest('.learn-why')) return '.learn-why summary';
    return 'tab';
  }
  function refocus(key: string | null, acted: boolean): void {
    const a = document.activeElement;
    if (key == null || (a && a !== document.body && a.isConnected)) return;
    if (key === 'body' && !acted) return;
    const r = root.current;
    const n =
      (key !== 'body' && key !== 'tab' ? r?.querySelector<HTMLElement>(key) : null) ??
      top.current?.querySelector<HTMLElement>('.learn-tab[aria-current]') ??
      head.current?.querySelector<HTMLElement>('h1');
    try {
      n?.focus({ preventScroll: true });
    } catch {
      /* not focusable */
    }
  }

  /* ---------- timers, ghosts, the head that crosses a part ---------- */
  const later = (fn: () => void, ms: number): void => {
    const t = window.setTimeout(() => {
      pending.current = pending.current.filter((x) => x !== t);
      fn();
    }, ms);
    pending.current.push(t);
  };
  function settle(): void {
    for (const t of pending.current) clearTimeout(t);
    pending.current = [];
    for (const g0 of ghosts.current) {
      release(g0, 'x');
      release(g0, 'fade');
      if (g0.firstElementChild) release(g0.firstElementChild, 'y');
      g0.remove();
    }
    ghosts.current = [];
    for (const n of root.current?.querySelectorAll('.learn-head-pass') ?? []) n.remove();
    for (const n of root.current?.querySelectorAll('.learn-await') ?? []) n.classList.remove('learn-await');
  }
  const cardEl = (): HTMLButtonElement | null => card.current?.el ?? null;
  const pointAt = (name: string | null | undefined, sv = sideRef.current): void => setMark(markOf(name, sv));
  /* card.js wipes in a part that arrives: the steps lay their own, and a screen put back shows it at once */
  const noWipe = (): void => {
    for (const n of cardEl()?.querySelectorAll('[data-part]') ?? []) release(n, 'wipe');
  };
  /* where a node of the card stands once the card is at rest, whatever the turn is doing: from the layout */
  function restRect(n: HTMLElement): { left: number; top: number; width: number; height: number } {
    const el = cardEl();
    const r = el?.getBoundingClientRect() ?? new DOMRect();
    let x = 0;
    let y = 0;
    for (let e: Element | null = n; e instanceof HTMLElement && e !== el && el?.contains(e); e = e.offsetParent) {
      x += e.offsetLeft;
      y += e.offsetTop;
    }
    return { left: r.left + x, top: r.top + y, width: n.offsetWidth, height: n.offsetHeight };
  }
  /* a part is laid: a wipe with the press's head on its edge, both drawn from one spring */
  function wipe(node: HTMLElement | null): void {
    if (!node) return;
    release(node, 'wipe');
    if (reduced()) return;
    const face = node.closest<HTMLElement>('.ipc-face');
    const wd = node.offsetWidth;
    let h: HTMLElement | null = null;
    if (face && wd) {
      const a = restRect(face);
      const b = restRect(node);
      h = document.createElement('span');
      h.className = 'learn-head-pass';
      h.setAttribute('aria-hidden', 'true');
      h.style.cssText = `left:${b.left - a.left}px;top:${b.top - a.top}px;height:${b.height}px`;
      face.append(h);
    }
    const head = h;
    const was = node.style.clipPath;
    const run = spring(node, 'wipe', {
      from: { w: 100 },
      to: { w: 0 },
      feel: FADE,
      precision: { w: 0.1 },
      write: (v) => {
        const w = v.w ?? 0;
        node.style.clipPath = `inset(0 ${w.toFixed(2)}% 0 0)`;
        if (!head) return;
        /* the head rides the edge, and is gone as the edge reaches the end */
        const p = 1 - w / 100;
        head.style.transform = `translateX(${(wd * p).toFixed(2)}px)`;
        head.style.opacity = Math.min(1, Math.max(0, (1 - p) * 10)).toFixed(3);
      },
      end: () => {
        node.style.clipPath = was;
        if (!node.getAttribute('style')) node.removeAttribute('style');
        head?.remove();
      },
    });
    if (!run) head?.remove();
  }
  /* the thing of this step leaves its sentence and lands on its place on the card, at that place's size: it runs
     along its own baseline first, then rises. `dst` is a rect; `landed` is called as it is all but there (the copy and
     its place then change over). False: no flight (the part is printed in place) */
  function fly(
    fl: FlightSrc,
    dst: { left: number; top: number; width: number; height: number },
    landed: () => void,
  ): boolean {
    const r = root.current;
    if (reduced() || frame().still || !fl.src.isConnected || !r) return false;
    const box = fl.box;
    const a = box.getBoundingClientRect();
    const A0 = fl.src.getBoundingClientRect();
    if (!A0.width || !dst.width) return false;
    /* both ends are in sight, under the bar: else there is no flight and the part is printed in place */
    const bar = document.getElementById('bar');
    const lo = bar ? Math.max(0, bar.getBoundingClientRect().bottom) : 0;
    const foot = navEl.current?.getBoundingClientRect();
    const sEl = strip.current;
    const hi =
      ONE() && foot?.height
        ? Math.min(foot.top, !sEl || sEl.hidden ? foot.top : sEl.getBoundingClientRect().top)
        : innerHeight;
    const seen = (q0: { top: number; height: number; left: number; width: number }, floor: number): boolean =>
      q0.top >= lo - 1 && q0.top + q0.height <= floor + 1 && q0.left >= -1 && q0.left + q0.width <= innerWidth + 1;
    if (!seen(A0, hi) || !seen(dst, innerHeight)) return false;
    const gh = document.createElement('span');
    gh.className = 'learn-ghost';
    gh.setAttribute('aria-hidden', 'true');
    const inn = document.createElement('span');
    inn.className = 'learn-gin';
    gh.append(inn);
    const cs = getComputedStyle(box);
    const lay = (cls: string): HTMLElement | null => {
      const k = box.cloneNode(true);
      if (!(k instanceof HTMLElement)) return null;
      k.removeAttribute('data-fly');
      k.classList.add(cls);
      inn.append(k);
      return k;
    };
    const g1 = lay('learn-g1');
    const g2 = fl.rect ? null : lay('learn-g2');
    gh.style.cssText = `left:${a.left}px;top:${a.top}px;width:${a.width}px;height:${a.height}px;font:${cs.font};font-stretch:${cs.fontStretch};letter-spacing:${cs.letterSpacing}`;
    r.append(gh);
    ghosts.current.push(gh);
    const kx = dst.width / A0.width;
    const ky = dst.height / A0.height;
    const k = fl.rect ? null : Math.min(kx, ky);
    const sx = k == null ? kx : k;
    const sy = k == null ? ky : k;
    const ox = A0.left - a.left;
    const oy = A0.top - a.top;
    const dx = dst.left + (dst.width - sx * A0.width) / 2 - a.left - sx * ox;
    const dy = dst.top + (dst.height - sy * A0.height) / 2 - a.top - sy * oy;
    /* the copy is not seen while it lies on the figure it copies: it shows once its path has taken it clear of it (or
       half way up); white as it leaves, the card's black as it lands (g1 gives way to g2 as it rises) */
    const own = (fl.src.closest('.fig') ?? fl.src).getBoundingClientRect();
    const far = Math.max(Math.abs(dx), Math.abs(dy));
    let x = 0;
    let y = 0;
    let up = 0;
    let shown = false;
    let there = false;
    gh.style.opacity = '0';
    if (g2) g2.style.opacity = '0';
    const fade = (from: number, to: number, end?: () => void): void => {
      spring(gh, 'fade', {
        from: { o: from },
        to: { o: to },
        feel: SWAP,
        write: (v) => {
          gh.style.opacity = (v.o ?? to).toFixed(4);
        },
        end: () => end?.(),
      });
    };
    const gone = (): void => {
      gh.remove();
      ghosts.current = ghosts.current.filter((n) => n !== gh);
    };
    const step = (): void => {
      if (!shown && (Math.abs(x) > own.width || Math.abs(y) > own.height || up >= 0.5)) {
        shown = true;
        fade(0, 1);
      }
      if (g1 && g2) {
        const k = Math.min(1, Math.max(0, (up - 0.35) / 0.5));
        g1.style.opacity = (1 - k).toFixed(3);
        g2.style.opacity = k.toFixed(3);
      }
      if (!there && Math.max(Math.abs(dx - x), Math.abs(dy - y)) <= Math.max(1, 0.03 * far) && up >= 0.97) {
        there = true;
        fade(Number.parseFloat(gh.style.opacity) || 0, 0, gone);
        landed();
      }
    };
    const run = spring(gh, 'x', {
      from: { x: 0 },
      to: { x: dx },
      feel: MOVE,
      write: (v) => {
        x = v.x ?? dx;
        gh.style.transform = `translateX(${x.toFixed(3)}px)`;
        step();
      },
    });
    spring(inn, 'y', {
      from: { y: 0, sx: 1, sy: 1 },
      to: { y: dy, sx, sy },
      feel: RISE,
      delay: 50,
      write: (v) => {
        y = v.y ?? dy;
        /* how far up it has risen: by its height, or by its size where it does not rise */
        up = Math.abs(dy) >= 1 ? y / dy : Math.abs(sx - 1) > 0.001 ? Math.abs((v.sx ?? sx) - 1) / Math.abs(sx - 1) : 1;
        inn.style.transform = `translateY(${y.toFixed(3)}px) scale(${(v.sx ?? sx).toFixed(5)},${(v.sy ?? sy).toFixed(5)})`;
        step();
      },
      end: (rest) => {
        if (!rest) return;
        up = 1;
        x = dx;
        y = dy;
        step();
      },
    });
    if (!run) {
      gone();
      return false;
    }
    return true;
  }
  /* what leaves the sentence, and where it lands on the card: a numeral on its numeral, a state's cell on the row's cell */
  function flight(node: HTMLElement | null): FlightSrc | null {
    const f = below.current?.querySelector('[data-fly]');
    if (!f || !node) return null;
    const cellEl = f.querySelector('.cell,.learn-cell');
    if (cellEl && node.classList.contains('ipc-cr')) {
      const dd = node.querySelector('.ipc-cell');
      return dd ? { src: cellEl, box: cellEl, dst: dd, wait: dd, rect: true } : null;
    }
    const num = f.querySelector('.fig b');
    if (!num) return null;
    const dd =
      node.querySelector('.ipc-lead:not(.is-nil) .ipc-roll') ??
      node.querySelector('.ipc-v .ipc-roll') ??
      node.querySelector('.ipc-chip');
    if (!dd) return null;
    return { src: num, box: f, dst: dd, wait: dd.closest('.ipc-lead,.ipc-v') ?? dd, rect: false };
  }

  /* ---------- a phone: the card's small form stays above Back and Next, and takes each print ---------- */
  const stripHas = new Set(
    mode === 'final' ? ['name', 'model', 'imprint', 'pin', 'proving', 'standing'] : S.printedAt(i),
  );
  const slotHtml = st?.part ? slotOf(st.part) : '';
  function slotOf(part: string): string {
    const s = c.s;
    const figPart = (label: string, text: string | null, missing: string): string => {
      if (text == null) return `<small>${esc(label)}</small><b>${esc(missing)}</b>`;
      const k = text.lastIndexOf(' ');
      const n = k < 0 ? text : text.slice(0, k);
      const u = k < 0 ? '' : text.slice(k + 1);
      return `<small>${esc(label)}</small><b>${esc(n)}${u ? `<i>${esc(u)}</i>` : ''}</b>`;
    };
    const v = (x: number | null, f: (n: number) => string): string | null => (x == null ? null : f(x));
    if (part === 'one-time') return figPart('One-time work', v(cval(s.once.gpu_s), fmt.gpuh), 'not measured');
    if (part === 'proof-size') return figPart('Proof size', v(cval(s.proof_bytes), fmt.mb), 'not measured');
    if (part === 'verify-time') return figPart('To check it', v(cval(s.verify_s), fmt.s), 'not measured');
    if (part === 'fidelity') return figPart('Same tokens', v(s.fidelity.percent, fmt.pct), 'not measured');
    const ck0 = part.startsWith('check:') ? s.checks.find((x) => `check:${x.id}` === part) : undefined;
    if (ck0) {
      const [, sh] = checkWords(s)(ck0);
      return `<small>${esc(checkName(ck0))}</small><b><i class="cell ${esc(cardCheckInk(ck0))}"></i>${esc(sh)}</b>`;
    }
    const cr = part.startsWith('criterion:') ? s.criteria.find((x) => `criterion:${x.id}` === part) : undefined;
    if (cr)
      return `<small>${esc(cr.name)}</small><b><i class="cell ${esc(cardGradeInk(cr))}"></i>${esc(`${M.reading(c, cr.id) ? 'our reading' : ''}${cr.grade}`)}</b>`;
    return '';
  }
  /* the small card takes the print: the band wiped in, or the slot lit in the model's ink; where the figure lands */
  function stripPrint(): Element | null {
    const sEl = strip.current;
    if (!sEl || sEl.hidden || !ONE() || !st) return null;
    const mini = sEl.querySelector('.learn-stripc .ipc');
    const slot = sEl.querySelector('.learn-slot');
    const self =
      st.part === 'proving'
        ? mini?.querySelector('.ipc-mn')
        : st.part === 'standing'
          ? mini?.querySelector('.ipc-chip')
          : null;
    if (st.part === 'proving') {
      const mf = mini?.querySelector('.ipc-mf');
      if (mf instanceof HTMLElement) wipeOpen(mf);
    } else if (!self && slot instanceof HTMLElement && slot.firstChild && root.current && !reduced()) {
      /* the slot lit in the model's ink, which fades from it */
      const lit = getComputedStyle(root.current).getPropertyValue('--m') || '#fff';
      const was = slot.style.backgroundColor;
      spring(slot, 'lit', {
        from: { p: 1 },
        to: { p: 0 },
        feel: FADE,
        write: (v) => {
          slot.style.backgroundColor = `color-mix(in srgb, ${lit} ${((v.p ?? 0) * 100).toFixed(2)}%, transparent)`;
        },
        end: () => {
          slot.style.backgroundColor = was;
          if (!slot.getAttribute('style')) slot.removeAttribute('style');
        },
      });
    }
    return self ?? slot?.querySelector('b') ?? null;
  }

  /* ---------- the card printed: one step forward lays its part, any other move prints at once ---------- */
  function layPrint(k: number, animate: boolean, wasI: number): void {
    const s0 = S.list[k];
    if (!s0) return;
    const want = sd;
    const now = S.printedAt(k);
    const fresh =
      animate &&
      wasI >= 0 &&
      wasI < k &&
      S.from(wasI, 1, c) === k &&
      !!s0.part &&
      want === S.sideAt(k) &&
      !reduced() &&
      !frame().still;
    if (!fresh) {
      setPrinted(now);
      setSide(want);
      pointAt(s0.part ?? s0.mark, want);
      return;
    }
    /* one step forward, all of it from the key press: the card turns if the print is on its other side, the part is
       laid in 200 ms, the figure flies and lands on its own place at its own size, then the two change over in 80 ms */
    setMark(null);
    const turned = sideRef.current !== want;
    setSide(want);
    setPrinted(now);
    after.current = () => {
      noWipe();
      const el = cardEl();
      const part = s0.part ?? '';
      const node = el?.querySelector<HTMLElement>(`.ipc-${want} [data-part="${part}"]`) ?? null;
      const fl = flight(node);
      const ms = turned ? 420 : fl?.rect ? 220 : 320;
      wipe(node);
      for (const pp of s0.also ?? []) {
        const n = el?.querySelector<HTMLElement>(`.ipc-${want} [data-part="${pp}"]`);
        if (n && !node?.contains(n)) wipe(n);
      }
      const slot = stripPrint();
      /* one thing travels: its place waits for it, hidden, and the two change over where it lands */
      const land = (wait: Element, to: { left: number; top: number; width: number; height: number }): void => {
        if (!fl || !(wait instanceof HTMLElement || wait instanceof SVGElement)) return;
        wait.classList.add('learn-await');
        const flown = fly(fl, to, () => {
          wait.classList.remove('learn-await');
          arrive(wait, { o: 0 }, { feel: SWAP });
        });
        if (!flown) wait.classList.remove('learn-await');
      };
      if (ONE()) {
        const to =
          slot && fl?.rect
            ? ((slot.parentNode instanceof Element ? slot.parentNode.querySelector('.cell') : null) ?? slot)
            : slot;
        const r = to?.getBoundingClientRect();
        if (fl && slot && r?.width) land(slot, r);
      } else if (fl && fl.dst instanceof HTMLElement) land(fl.wait, restRect(fl.dst));
      later(() => pointAt(part, want), ms);
    };
    setTick((t) => t + 1);
  }
  /* the card arrives complete (from the hub, from a prover's page): the steps take back what they have not printed
     yet, from the foot of the sheet up, 200 ms in all */
  function unprint(k: number, delay: number): void {
    const s0 = S.list[k];
    const el = cardEl();
    if (!s0 || !el) return;
    const keep = new Set(S.printedAt(k));
    const sv = sideRef.current;
    const extra = [
      ...new Set([...el.querySelectorAll<HTMLElement>('[data-part]')].map((n) => n.dataset.part ?? '')),
    ].filter((pp) => pp && !keep.has(pp) && !/^(criteria|checks)$/.test(pp));
    const y = (pp: string): number => {
      const n = el.querySelector<HTMLElement>(`.ipc-${sv} [data-part="${pp}"]`);
      return n ? restRect(n).top : -1;
    };
    const upl = extra.filter((pp) => y(pp) >= 0).sort((a, b) => y(b) - y(a));
    const n = Math.min(4, upl.length);
    setPrinted(null);
    setMark(null);
    for (let j = 1; j <= n; j++)
      later(() => setPrinted([...keep, ...upl.slice(Math.ceil((upl.length * j) / n))]), delay + (j - 1) * 40);
    later(
      () => {
        setPrinted([...keep]);
        pointAt(s0.part ?? s0.mark);
      },
      delay + n * 40,
    );
  }

  /* ---------- the layout: the column's width, the window's height, the form ---------- */
  function measure(): void {
    const r = root.current;
    const m = main.current;
    if (!r || !m) return;
    const cs = getComputedStyle(r);
    const R = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const len = (name: string): number => {
      const v = cs.getPropertyValue(name).trim();
      return (Number.parseFloat(v) || 0) * (/rem$/.test(v) ? R : 1);
    };
    const e: Env = {
      W: m.clientWidth,
      vh: innerHeight,
      R,
      one: ONE(),
      phone: is('phone'),
      figs: len('--learn-fig') || 112,
      barH: len('--bar-h') || 56,
      foot: len('--learn-foot'),
      room: matchMedia('(max-width:760px),(max-height:560px)').matches ? 24 : 46,
    };
    setEnv((was) => (JSON.stringify(was) === JSON.stringify(e) ? was : e));
    setOne(e.one);
  }
  /* what the browser measures of the drawing as drawn: the foot of its labels, the times under the parts (learn.js
     set them as a list where two would stand closer than 12 px) */
  useLayoutEffect(() => {
    const dr = draw.current;
    if (!dr || mode !== 'step' || !fx) return;
    const labs = [...dr.querySelectorAll<HTMLElement>('.learn-lab:not(.is-off)')];
    const foot = Math.max(g.bh, ...labs.map((l) => l.offsetTop + l.offsetHeight));
    const fxEl = dr.querySelector('.learn-fx');
    const cols = [...(fxEl?.querySelectorAll<HTMLElement>('.learn-pf') ?? [])];
    const listEl = fxEl?.querySelector<HTMLElement>('.learn-pfl');
    let list = !!listEl;
    if (cols.length && !g.small) {
      const x0 = dr.getBoundingClientRect().left;
      const rs = cols.map((n) => n.getBoundingClientRect());
      list = rs.some(
        (a, j) =>
          a.left < x0 - 1 ||
          a.right > x0 + g.W + 1 ||
          rs.some((b, k) => k > j && a.right + 12 > b.left && b.right + 12 > a.left),
      );
    }
    const placed = list ? (listEl ? [listEl] : []) : cols;
    const topY = placed[0]?.offsetTop ?? 0;
    const bottom = placed.length ? Math.max(...placed.map((n) => n.offsetTop + n.offsetHeight)) - topY : null;
    const m: Measured = { foot, list, bottom: list && !listEl ? null : bottom };
    setMeas((was) =>
      was && was.key === mkey && was.m.foot === m.foot && was.m.list === m.list && was.m.bottom === m.bottom
        ? was
        : { key: mkey, m },
    );
  });

  /* ---------- one state: what a move to another screen of Learn does ---------- */
  const skey = `${mode}/${i}/${sys.id}`;
  // biome-ignore lint/correctness/useExhaustiveDependencies: run for a new screen, a side, the rule opened or closed
  useLayoutEffect(() => {
    const was = wasRef.current;
    const fr = frame();
    const how = fr.how;
    const animate = was != null && !how.pop && !fr.still;
    /* this very screen asked again (a turn, the rule opened or closed, its own link): only what changed is touched */
    if (was && was.mode === mode && was.i === i && was.id === sys.id) {
      if (was.side !== sd) {
        was.side = sd;
        if (sideRef.current !== sd) {
          setSide(sd);
          setMark(null);
        }
        if (mode === 'step' && !animate) pointAt(st?.part ?? st?.mark, sd);
      }
      if (was.open !== open) {
        was.open = open;
        const why = below.current?.querySelector('details.learn-why');
        if (why instanceof HTMLDetailsElement && why.open !== open) why.open = open;
      }
      return;
    }
    settle();
    setPickOpen(false);
    chosen.id = sys.id;
    wasRef.current = { mode, i, id: sys.id, side: sd, open };
    const moved = !was || was.mode !== mode || was.i !== i;
    const swapped = !was || was.id !== sys.id;
    const dir = was?.mode === 'step' && mode === 'step' ? i - was.i : 1;
    if (mode === 'final' && was?.mode !== 'final') arrived.current = performance.now();
    /* a step starts at its top; a screen put back is left to the frame. The page moves first: what flies to the card
       is then measured where it will be seen */
    if (moved && was && !(how.pop && how.y != null) && scrollY > 0) window.scrollTo(0, 0);
    if (was && swapped) setMark(null);
    measure();
    if (mode === 'hub') {
      setStill(true);
      setPlay(null);
      setPrinted(null);
      setMark(null);
      setSide(sd);
      if (animate && was?.mode !== 'hub')
        reveal(
          [...(head.current?.children ?? []), ...(below.current?.querySelectorAll('.learn-chapters > li') ?? [])],
          {
            stagger: 24,
            y: 8,
          },
        );
    } else if (mode === 'final') {
      setPrinted(null);
      setMark(null);
      setSide(sd);
      if (animate && (moved || swapped))
        reveal(
          [
            ...(below.current?.querySelectorAll('.learn-finalp') ?? []),
            ...(below.current?.querySelectorAll('.learn-srcs li') ?? []),
          ],
          { stagger: 22, y: 6 },
        );
    } else if (st) {
      const anim = animate && (moved || swapped);
      /* the drawing: put back as it was (Back, a reload), at rest from its first frame; else its entrance */
      const quiet = !anim || reduced() || frame().still;
      setStill(quiet);
      setPlay(null);
      if (!quiet) {
        void draw.current?.offsetWidth;
        const pl: Play & { key: string } = {
          key: `${i}/${sys.id}`,
          born: dir > 0 ? (st.born ?? []) : [],
          scan: !!st.scan,
        };
        /* the lines of a text arrive in reading order: each 180 ms, the last one starting within 280 ms of the first */
        if (st.play === 'both') {
          pl.prompt = ['0s', '.13s'];
          pl.reply = ['.13s', '.14s'];
        }
        if (st.play === 'write') pl.reply = ['0s', '.27s'];
        setPlay(pl);
      }
      /* another prover on the same step: the step's figure rolls to its new value as the card's does */
      const nowEl = below.current?.querySelector<HTMLElement>('.learn-hero:not(.is-nil):not(.is-word) .fig b');
      const from = heroWas.current;
      if (anim && was?.mode === 'step' && was.i === i && was.id !== sys.id && nowEl && from != null) {
        const to = nowEl.textContent ?? '';
        if (to !== from) {
          nowEl.textContent = from;
          roll(nowEl, to);
        }
      }
      tabInSight();
      /* the sentence and its figure are there at once; what explains them follows */
      if (anim && !(was?.mode === 'step' && was.i === i))
        reveal(below.current?.querySelectorAll('.learn-terms, .learn-means, .learn-note, .learn-why, .learn-deep'), {
          stagger: 26,
          y: 8,
        });
      /* from the hub, or from another place: the card is complete when it lands, then the steps take back what they
         have not printed */
      const lands =
        !reduced() && !frame().still && ((animate && was?.mode === 'hub' && !swapped) || (!was && !!fr.from && !ONE()));
      if (lands) {
        setSide(sd);
        unprint(i, was ? 60 : 420);
      } else layPrint(i, animate && moved && !swapped && was?.mode === 'step', was?.i ?? -1);
    }
    const hm = HERO_RE.exec(belowHtml);
    heroWas.current = hm?.[1] ?? null;
    if (!animate) {
      after.current = after.current ?? noWipe;
      setTick((t) => t + 1);
    }
    refocus(fk.current, animate && (moved || swapped));
  }, [skey, sd, open]);
  /* the second phase of a move: the card has taken its print */
  // biome-ignore lint/correctness/useExhaustiveDependencies: after each commit that has a phase waiting
  useLayoutEffect(() => {
    const fn = after.current;
    after.current = null;
    fn?.();
  }, [tick]);
  /* the rule opens and closes on this screen: the address is replaced */
  // biome-ignore lint/correctness/useExhaustiveDependencies: listened to again when the text is drawn again
  useEffect(() => {
    const why = below.current?.querySelector('details.learn-why');
    if (!(why instanceof HTMLDetailsElement) || !body?.rule) return;
    const ruleHtml = body.rule.html;
    const toggle = (): void => {
      const b = why.querySelector('.learn-whyb');
      if (b) b.innerHTML = why.open ? ruleHtml : '';
      if (why.open !== (wasRef.current?.open ?? false))
        go(sameHref(sys.id, sideRef.current, why.open), { replace: true });
    };
    why.addEventListener('toggle', toggle);
    return () => why.removeEventListener('toggle', toggle);
  }, [belowHtml]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: on leaving, what is pending is dropped
  useEffect(
    () => () => {
      settle();
    },
    [],
  );
  /* the window changed size, or the faces landed: the same screen is laid out again in that frame, still */
  useLayout(() => {
    setStill(true);
    setPlay(null);
    measure();
    tabInSight();
  });
  /* the row of tabs scrolls by itself where it is one line: the current one is brought in sight */
  function tabInSight(): void {
    const tabs = top.current?.querySelector<HTMLElement>('.learn-tabs');
    const cur = tabs?.querySelector<HTMLElement>('[aria-current]');
    if (tabs && cur && tabs.scrollWidth > tabs.clientWidth)
      tabs.scrollLeft = cur.offsetLeft - (tabs.clientWidth - cur.offsetWidth) / 2;
  }
  useLayoutEffect(() => {
    tabInSight();
  });

  /* ---------- a turn changes this screen, not the place: the address is replaced, with the side that is up ---------- */
  function turn(): void {
    settle();
    const nsd = sideRef.current === 'back' ? 'front' : 'back';
    setMark(null);
    setSide(nsd);
    go(sameHref(sys.id, nsd, wasRef.current?.open ?? false), { replace: true });
    const part = st ? (st.part ?? st.mark) : null;
    if (part) later(() => pointAt(part, nsd), 380);
  }

  /* ---------- the prover field ---------- */
  const groups = board.rungs.filter((r) => r.systems.length);
  function openPick(on: boolean, focus = true): void {
    setPickOpen(on);
    if (!on && focus) pickBox.current?.querySelector<HTMLElement>('.learn-pickb')?.focus({ preventScroll: true });
    if (on) pickFocus.current = focus;
  }
  const pickFocus = useRef(true);
  useLayoutEffect(() => {
    const box = pickBox.current;
    const list = box?.querySelector<HTMLElement>('.learn-list');
    if (!pickOpen || !box || !list) return;
    const cur = list.querySelector<HTMLElement>('[aria-selected="true"]');
    if (cur) {
      list.scrollTop = Math.max(0, cur.offsetTop - list.clientHeight / 2);
      if (pickFocus.current) cur.focus({ preventScroll: true });
    }
    /* in one column the field stands low on the page: it is brought up when its list would pass under the foot */
    const foot = navEl.current?.getBoundingClientRect();
    const sEl = strip.current;
    const floor =
      ONE() && foot?.height
        ? Math.min(foot.top, !sEl || sEl.hidden ? foot.top : sEl.getBoundingClientRect().top)
        : innerHeight;
    if (list.getBoundingClientRect().bottom > floor - 8) scrollTo(box, true);
    arrive(list, { o: 0, y: -6 }, { feel: SWAP });
  }, [pickOpen]);
  useEffect(() => {
    const outside = (e: PointerEvent): void => {
      if (!(e.target instanceof Node) || !pickBox.current?.contains(e.target)) setPickOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, []);
  const onPickClick = (e: MouseEvent<HTMLDivElement>): void => {
    const t = e.target instanceof Element ? e.target : null;
    if (t?.closest('.learn-pickb')) {
      openPick(!pickOpen);
      return;
    }
    const a = t?.closest('[data-prover]');
    if (a) {
      e.preventDefault();
      openPick(false);
      const to = addressOf(a.getAttribute('href'));
      if (to) go(to, { replace: true });
      pickBox.current?.querySelector<HTMLElement>('.learn-pickb')?.focus({ preventScroll: true });
    }
  };
  const onPickKey = (e: React.KeyboardEvent<HTMLDivElement>): void => {
    const list = pickBox.current?.querySelector('.learn-list');
    const opts = [...(list?.querySelectorAll<HTMLElement>('[role=option]') ?? [])];
    const at = document.activeElement instanceof HTMLElement ? opts.indexOf(document.activeElement) : -1;
    const t = e.target instanceof Element ? e.target : null;
    if (!pickOpen) {
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && t?.closest('.learn-pickb')) {
        e.preventDefault();
        e.stopPropagation();
        openPick(true);
      }
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      opts[(at + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length]?.focus();
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      e.stopPropagation();
      (e.key === 'Home' ? opts[0] : opts[opts.length - 1])?.focus();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      openPick(false);
    } else if (e.key === 'Tab') openPick(false, false);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'f' || e.key === 'F') e.stopPropagation();
  };
  const pick = (
    <div
      className={cx('learn-pick', pickOpen && 'is-open')}
      ref={pickBox}
      onClick={onPickClick}
      onKeyDown={onPickKey}
      key="pick"
    >
      <button
        className="learn-pickb"
        type="button"
        aria-haspopup="listbox"
        aria-expanded={pickOpen ? 'true' : 'false'}
        aria-label={`Prover: ${c.name}, on ${c.model}`}
      >
        <span className="label">Prover</span>
        <b>{c.name}</b>
        <span className="learn-pickm" />
        <i className="learn-chev" aria-hidden="true" />
      </button>
      <div className="learn-list scroll" role="listbox" aria-label="Prover" hidden={!pickOpen}>
        {groups.map((r) => (
          <div key={r.id} className={cx('learn-lg', vars({ '--m': ink(w, r) }))}>
            <p className="learn-lh">
              <i />
              {r.model.split(' ').slice(0, 3).join(' ')}
            </p>
            {r.systems.map((s) => (
              <A
                key={s.id}
                role="option"
                data-prover={s.id}
                aria-selected={s.id === sys.id ? 'true' : 'false'}
                href={sameHref(s.id, side, open)}
              >
                <b>{s.name}</b>
                <Standing passed={s.passed} standing={s.standing} />
              </A>
            ))}
          </div>
        ))}
      </div>
    </div>
  );

  /* ---------- the rail, the steps of the chapter, back and next ---------- */
  const cur = stI?.ch ?? 0;
  const tabMark = (k: number): ReactNode => {
    const s0 = S.list[k];
    if (s0?.check) {
      const kk = c.s.checks.find((x) => x.id === s0.check);
      return kk ? <i className={`learn-sq ${lCheckInk(kk)}`} /> : null;
    }
    if (s0?.crit) {
      const kk = c.s.criteria.find((x) => x.id === s0.crit);
      return kk ? <i className={`learn-cell ${lGradeInk(kk)}`} /> : null;
    }
    return null;
  };
  const topNode =
    mode === 'hub' ? null : (
      <>
        <nav className="learn-rail" aria-label="The chapters">
          <A className="crumb" href={hubHref()}>
            {L.title}
          </A>
          <ol className="learn-chs">
            {CH.map(([long, short], ch) => (
              <li key={long} className={ch === cur ? 'is-on' : ch < cur ? 'is-done' : ''}>
                <A
                  data-step=""
                  href={stepH(S.chapterStart(ch, c))}
                  aria-label={long}
                  aria-current={ch === cur ? 'true' : undefined}
                >
                  <span className="learn-chn">{short}</span>
                  <span className="learn-tk" aria-hidden="true">
                    {S.list.map((s0, k) =>
                      s0.ch !== ch ? null : <i key={s0.id} className={k === i ? 'is-on' : k < i ? 'is-done' : ''} />,
                    )}
                  </span>
                </A>
              </li>
            ))}
          </ol>
        </nav>
        <nav className="learn-tabs" data-scroll="" aria-label={CH[cur]?.[0]}>
          {S.list.map((s0, k) =>
            s0.ch !== cur ? null : (
              <A
                key={s0.id}
                className="learn-tab"
                data-step=""
                href={stepH(k)}
                aria-current={k === i ? 'step' : undefined}
                data-autofocus={k === i ? '' : undefined}
              >
                {tabMark(k)}
                <span>{s0.tab ?? s0.title}</span>
                {S.isNil(k, c) ? (
                  <>
                    {' '}
                    <small>not measured</small>
                  </>
                ) : null}
              </A>
            ),
          )}
        </nav>
      </>
    );
  /* Previous and Next pass over a step this prover has no figure for; its tab still opens it */
  const pv = i > 0 ? S.from(i, -1, c) : -1;
  const nx = i >= 0 && i < LAST ? S.from(i, 1, c) : -1;
  const nxs = nx < 0 ? null : S.list[nx];
  const newCh = !!nxs && nxs.ch !== stI?.ch;
  const navNode =
    mode === 'hub' ? null : (
      <>
        <A
          className="learn-prev"
          data-step=""
          href={pv < 0 ? hubHref() : stepH(pv)}
          aria-label={`Previous: ${pv < 0 ? L.title : (S.list[pv]?.title ?? '')}`}
        >
          <Arrow back />
        </A>
        {nxs ? (
          <A className="learn-next" data-step="" href={stepH(nx)} aria-label={`Next: ${nxs.title}`}>
            <span>
              <small>Next{newCh ? <span className="learn-nch">{`: ${CH[nxs.ch]?.[0] ?? ''}`}</span> : null}</small>
              <b>{nxs.title}</b>
            </span>
            <Arrow />
          </A>
        ) : (
          <A className="learn-next is-end" href={proverAddr(c.s.id)} aria-label={`Last step. ${c.name}’s page`}>
            <span>
              <small>Last step</small>
              <b>{`${c.name}’s page`}</b>
            </span>
            <Arrow />
          </A>
        )}
      </>
    );

  /* ---------- the hub ---------- */
  const refs: [string, string, string][] = [
    [L.glossary.title, `${T.GLOSS.size} terms`, termAddr()],
    ['Rules', 'Checks, figures, order, criteria and grades', rule()],
    ['Who runs it', '', href('about')],
  ];
  const hubHead = (
    <>
      <p className="label learn-kick">{L.title}</p>
      <p className="learn-lead" dangerouslySetInnerHTML={html(T.words(L.lead))} />
      <p className="learn-mean" dangerouslySetInnerHTML={html(T.gdef('Prover'))} />
      <div className="learn-walkhead">
        <h1 className="h1" data-autofocus="" tabIndex={-1}>
          <A href={stepH(0)}>One request, start to end</A>
        </h1>
        <A className="learn-start" data-step="" href={stepH(0)}>
          <b>Start</b>
          <span>{`${S.list.length} steps`}</span>
          <Arrow />
        </A>
      </div>
    </>
  );
  const hubBelow = (
    <>
      <ol className="learn-chapters">
        {CH.map(([long], ch) => (
          <li key={long}>
            <A className="learn-chap" data-step="" href={stepH(S.chapterStart(ch, c))}>
              <span className="label">{ch + 1}</span>
              <b>{long}</b>
            </A>
            <ul>
              {S.list.map((s0, k) =>
                s0.ch !== ch ? null : (
                  <li key={s0.id}>
                    <A data-step="" href={stepH(k)}>
                      {s0.tab ?? s0.title}
                      {S.isNil(k, c) ? (
                        <>
                          {' '}
                          <small>not measured</small>
                        </>
                      ) : null}
                    </A>
                  </li>
                ),
              )}
            </ul>
          </li>
        ))}
      </ol>
      <section className="learn-index" aria-label="Articles">
        {L.tracks.map((t) => (
          <div key={t.name}>
            <h2 className="label">{t.name}</h2>
            {t.pages.map((pg) => (
              <A key={pg.slug} className="learn-entry" href={href(['learn', 'read', pg.slug])}>
                <b>{pg.title}</b>
                <span dangerouslySetInnerHTML={html(T.words(pg.summary, 1).replace(/<\/?a[^>]*>/g, ''))} />
              </A>
            ))}
          </div>
        ))}
        <div>
          <h2 className="label">Reference</h2>
          {refs.map(([t, s0, h]) => (
            <A key={t} className="learn-entry" href={h}>
              <b>{t}</b>
              {s0 ? <span>{s0}</span> : null}
            </A>
          ))}
        </div>
      </section>
    </>
  );

  /* ---------- the last step: the finished card, and one row a thing printed on it ---------- */
  const cardParts = parts(w, item, 'hand');
  const rows = mode === 'final' ? M.sources(c, side, (pp) => cardParts[side].includes(pp)) : [];
  /* a row is pointed at (or its part, on the card): the card marks that part, the row's rule thickens in the model's ink */
  function point(part: string | null, fromCard = false): void {
    if (mode !== 'final') return;
    let row = part ? rows.find((r) => r.part === part) : undefined;
    if (!row && part) {
      const n = card.current?.part(part, true);
      const upEl = n?.parentElement?.closest<HTMLElement>('[data-part]');
      if (upEl) row = rows.find((r) => r.part === upEl.dataset.part);
    }
    setPointed(row?.part ?? null);
    if (!fromCard) pointAt(row?.part ?? null);
  }
  useLayoutEffect(() => {
    if (mode !== 'final') setPointed(null);
  }, [mode]);
  const finalBelow = (
    <>
      <p className="learn-pre learn-finalp">
        {side === 'back'
          ? 'The other side of this card: where each line on it comes from'
          : 'Where each line of this card comes from'}
      </p>
      <ol
        className="learn-srcs"
        onPointerLeave={(e) => {
          if (!e.currentTarget.contains(document.activeElement)) point(null);
        }}
        onBlur={(e) => {
          if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) point(null);
        }}
      >
        {rows.map((r) => (
          <li key={r.part}>
            <A
              className={cx('learn-src', pointed === r.part && 'is-on')}
              data-part={r.part}
              data-step=""
              href={stepHref(r.step, q2())}
              onPointerEnter={() => point(r.part)}
              onFocus={() => point(r.part)}
            >
              <b>{r.label}</b>
              <span dangerouslySetInnerHTML={html(r.h)} />
              <Arrow />
            </A>
          </li>
        ))}
      </ol>
    </>
  );

  /* ---------- keys ---------- */
  const stepBy = (dd: number): void => {
    if (mode === 'hub') {
      if (dd > 0) go(stepH(0));
      return;
    }
    if (dd > 0) {
      if (nx >= 0) go(stepH(nx));
      return;
    }
    up(pv < 0 ? hubHref() : stepH(pv));
  };
  const chapter = (dd: number): void => {
    if (mode === 'hub') {
      stepBy(dd);
      return;
    }
    const ch = cur + dd;
    if (ch < 0 || ch >= CH.length) return;
    go(stepH(S.chapterStart(ch, c)));
  };
  const rowsBy = (dd: number): void => {
    const list = [...(below.current?.querySelectorAll<HTMLElement>('.learn-src') ?? [])];
    const at = list.findIndex((a) => a.classList.contains('is-on'));
    const n = list[Math.max(0, Math.min(list.length - 1, at + dd))];
    if (n) {
      n.focus({ preventScroll: true });
      point(n.dataset.part ?? null);
    }
  };
  const right = (e: KeyboardEvent): undefined => {
    if (e.shiftKey) chapter(1);
    else stepBy(1);
  };
  const left = (e: KeyboardEvent): undefined => {
    if (e.shiftKey) chapter(-1);
    else stepBy(-1);
  };
  const down = (): false | undefined => {
    if (mode !== 'final') return false;
    rowsBy(1);
    return undefined;
  };
  const upKey = (): false | undefined => {
    if (mode !== 'final') return false;
    rowsBy(-1);
    return undefined;
  };
  const home = (): false | undefined => {
    if (mode === 'hub') return false;
    go(stepH(0));
    return undefined;
  };
  const end = (): false | undefined => {
    if (mode === 'hub') return false;
    go(stepH(LAST));
    return undefined;
  };
  const f = (): undefined => {
    turn();
  };
  useKeys({ ArrowRight: right, ArrowLeft: left, ArrowDown: down, ArrowUp: upKey, Home: home, End: end, f });

  /* a step is one entry of the history: a link to a step is a move, and Back shows the step before. Previous is the
     way back: one step back in the history when that is where the reader came from, else a move */
  const onRootClick = (e: MouseEvent<HTMLDivElement>): void => {
    const t = e.target instanceof Element ? e.target : null;
    const a = t?.closest('a[data-step]');
    if (!a || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const to = addressOf(a.getAttribute('href'));
    if (to == null) return;
    e.preventDefault();
    if (a.classList.contains('learn-prev')) up(to);
    else go(to, { from: a });
  };

  const leading = !!st && st.check === 'fidelity' && c.s.fidelity.matched_leading_tokens != null;
  const hubH = hub ? hubHeight(g) : null;
  const sideNode = (
    <aside className="learn-side" aria-label="The card">
      {one ? pick : null}
      <div className="learn-cardbox" ref={cardBox}>
        <ProverCard
          ref={card}
          system={sys}
          size="hand"
          open={false}
          side={side}
          show={printed}
          mark={mark}
          onPart={(pp) => {
            if (mode === 'final') point(pp, true);
          }}
          onClick={(e) => {
            const t = e.target instanceof Element ? e.target : null;
            const part = t?.closest<HTMLElement>('[data-part]');
            const to = part && !part.classList.contains('is-unprinted') ? S.partStep(part.dataset.part ?? '') : null;
            if (to && mode !== 'final' && !(mode === 'step' && S.list[i]?.id === to)) {
              go(stepHref(to, q2()));
              return;
            }
            turn();
          }}
        />
      </div>
      <div className="learn-under">
        <button
          className="btn learn-turn"
          type="button"
          aria-pressed={side === 'back' ? 'true' : 'false'}
          onClick={() => turn()}
        >
          <TurnIcon />
          <span>Turn over</span>
        </button>
        <A className="lnk" href={proverAddr(c.s.id)}>
          {`${c.name}’s page`}
        </A>
      </div>
      <nav
        className="learn-nav"
        aria-label="Back and next"
        ref={navEl}
        onClickCapture={(e) => {
          /* a run of quick clicks on Next ends on the last step: the control then in Next's place does not answer at once */
          const t = e.target instanceof Element ? e.target : null;
          if (t?.closest('.learn-next.is-end') && performance.now() - arrived.current < 600) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
      >
        {navNode}
      </nav>
    </aside>
  );
  return (
    <div
      className={cx('page learn', vars({ '--m': ink(w, c.r) }))}
      data-mode={mode}
      data-step={mode === 'hub' ? '' : (stI?.id ?? '')}
      ref={root}
      onClick={onRootClick}
    >
      {one ? null : pick}
      <div className="learn-main" ref={main}>
        <div className="learn-top" ref={top}>
          {topNode}
        </div>
        <div className="learn-head" ref={head}>
          {mode === 'hub' ? hubHead : <h1 className="sr">{stI?.title}</h1>}
        </div>
        <Drawing
          ref={draw}
          g={g}
          c={c}
          light={light}
          fx={fx}
          hubH={hubH}
          fid={!!st?.fid}
          leading={leading}
          still={still || hub}
          play={playNow}
          hidden={mode === 'final'}
          NP={M.NP}
          NR={M.NR}
        />
        {mode === 'hub' ? (
          <div className="learn-below" ref={below}>
            {hubBelow}
          </div>
        ) : mode === 'final' ? (
          <div className="learn-below" ref={below}>
            {finalBelow}
          </div>
        ) : (
          <div className="learn-below" ref={below} dangerouslySetInnerHTML={html(belowHtml)} />
        )}
      </div>
      {sideNode}
      <div
        className={cx('learn-strip', !stripHas.has('proving') && 'is-noband', !stripHas.has('standing') && 'is-nochip')}
        hidden={mode === 'hub'}
        ref={strip}
        onClick={() => {
          if (cardBox.current) scrollTo(cardBox.current, true);
        }}
      >
        <span className="learn-stripc">
          <Card kind="prover" data={sys} size="mini" tabIndex={-1} />
        </span>
        <span className="learn-slot" aria-hidden="true" dangerouslySetInnerHTML={html(slotHtml)} />
        <svg className="learn-down" viewBox="0 0 10 18" aria-hidden="true">
          <path d="M5 0V16.5M1 12.5l4 4 4-4" />
        </svg>
      </div>
    </div>
  );
}

/* ================= an article: its real title, summary and section headings, the body under them ================= */
function Read() {
  const { board, view, d, S, T } = useLearn();
  const { p, search: q } = d;
  const L = view.learn.title;
  const pg = T.page(p.article ?? '');
  const fromI = S.index(q.from ?? '');
  const fromSt = fromI >= 0 && q.from ? S.list[fromI] : undefined;
  const prov = (q.prover ? board.system(q.prover) : null) ?? (chosen.id ? board.system(chosen.id) : null);
  const pq = prov ? { prover: prov.id } : undefined;
  const root = useRef<HTMLDivElement>(null);
  const [spy, setSpy] = useState(-1);
  useArrival(root);
  const body = useMemo(() => (pg ? articleBody(T, pg.text) : { intro: '', heads: [], sections: [] }), [pg, T]);
  const map = (pg && HEAD_STEP[pg.slug]) || {};
  const stepsOf = (v: string | readonly string[]): { first: string; label: string } => {
    const ids = typeof v === 'string' ? [v] : [...v];
    const a = S.list.findIndex((s) => s.id === ids[0]);
    const b = ids[1] == null ? -1 : S.list.findIndex((s) => s.id === ids[1]);
    return {
      first: S.list[a]?.id ?? 'request',
      label: b < 0 || b === a ? `Step ${a + 1}` : `Steps ${a + 1} to ${b + 1}`,
    };
  };
  const articleHtml = useMemo(
    () =>
      `${body.intro ? `<div class="learn-sec">${body.intro}</div>` : ''}${body.heads
        .map(
          (h, n) =>
            `<section class="learn-sec" id="${sid(h)}"><h2 class="h2" tabindex="-1">${esc(retire(h))}</h2>${body.sections[n] ?? ''}</section>`,
        )
        .join('')}<p class="label learn-rsrc">${esc(pg?.path ?? '')}</p>`,
    [body, pg],
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: the sections are read again when the article is drawn again
  useLayoutEffect(() => {
    const r = root.current;
    if (!r) return;
    const secs = [...r.querySelectorAll('.learn-article section')];
    const f = (): void => {
      let at = -1;
      secs.forEach((s, n) => {
        if (s.getBoundingClientRect().top < innerHeight * 0.4) at = n;
      });
      setSpy(at);
    };
    addEventListener('scroll', f, { passive: true });
    f();
    reveal(
      [r.querySelector('.learn-rhead'), r.querySelector('.learn-rgrid')].filter((x): x is Element => !!x),
      {
        stagger: 40,
        y: 8,
      },
    );
    return () => removeEventListener('scroll', f);
  }, [articleHtml]);
  if (!pg) return null;
  /* a section's link moves the page, not the address: the address stays the article's */
  const onClick = (e: MouseEvent<HTMLDivElement>): void => {
    const a = e.target instanceof Element ? e.target.closest<HTMLElement>('a[data-sec]') : null;
    if (!a) return;
    e.preventDefault();
    const sec = root.current?.querySelectorAll('.learn-article section')[Number(a.dataset.sec)];
    if (sec) {
      scrollTo(sec, true);
      sec.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
    }
  };
  return (
    <div className="page learn-read" ref={root} onClick={onClick}>
      {fromSt ? (
        <A className="crumb" href={stepHref(fromSt.id, pq)}>
          {`Step ${fromI + 1}: ${fromSt.title}`}
        </A>
      ) : (
        <A className="crumb" href={href('learn')}>
          {L}
        </A>
      )}
      <header className="learn-rhead">
        <p className="label">{pg.track}</p>
        <h1 className="h1" data-autofocus="" tabIndex={-1}>
          {retire(pg.title)}
        </h1>
        <p className="learn-rsum" dangerouslySetInnerHTML={html(T.words(pg.summary))} />
      </header>
      <div className="learn-rgrid">
        <nav className="learn-toc scroll" aria-label="Sections">
          <ol>
            {body.heads.map((h, n) => {
              const to = map[h];
              const so = to ? stepsOf(to) : null;
              return (
                <li key={h}>
                  <a href={`#${sid(h)}`} data-sec={n} className={spy === n ? 'is-on' : undefined}>
                    <span className="label">{String(n + 1).padStart(2, '0')}</span>
                    <b>{retire(h)}</b>
                  </a>
                  {so ? (
                    <A className="lnk learn-tostep" href={stepHref(so.first, pq)}>
                      {so.label}
                    </A>
                  ) : null}
                </li>
              );
            })}
          </ol>
          <div className="learn-others-read">
            <p className="label">{L}</p>
            {T.PAGES.filter((x) => x.slug !== pg.slug).map((x) => (
              <A key={x.slug} href={href(['learn', 'read', x.slug])}>
                {retire(x.title)}
              </A>
            ))}
          </div>
        </nav>
        <article className="learn-article" dangerouslySetInnerHTML={html(articleHtml)} />
      </div>
    </div>
  );
}
