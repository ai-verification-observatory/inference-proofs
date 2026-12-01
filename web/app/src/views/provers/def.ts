/* The Provers views as the frame knows them (js/provers.js, the App.view calls at its end): what each reads of its
   address, the address written one way, its title and its way back, its entries in the finder, and every address it
   writes (for the prerender).

   Addresses: / (?order=size|verify, ?open=<model>), /axes/<x>/<y>, /side[/<a>[/<b>]] ('-' for a place left empty,
   ?back=1), /not-run[/<reason>] (?s=<system>), /m/<model>. */
import { href, slug } from '../../app/addr';
import type { Board } from '../../app/board';
import type { FinderEntry, Meta } from '../../app/views';

/* ---------- the home: the provers by model ---------- */
export const ORDERS = ['board', 'size', 'verify'] as const;
export type Order = (typeof ORDERS)[number];
const isOrder = (o: string | undefined): o is Order => ORDERS.some((x) => x === o);
export type HomeParams = { order: Order; open: string | null };
export function homeParams(b: Board, q: { order?: string | undefined; open?: string | undefined }): HomeParams {
  return { order: isOrder(q.order) ? q.order : 'board', open: q.open && b.rung(q.open) ? q.open : null };
}
/* the home's address for an order and a hand open: the order of the board is no query */
export const homeHref = (order: Order, open: string | null): string =>
  href('', { order: order === 'board' ? null : order, open });
export const homeCanon = (p: HomeParams): string => homeHref(p.order, p.open);
export const homeMeta = (p: HomeParams): Meta => ({
  title: 'Provers',
  description: '',
  place: 'provers',
  up: p.open ? homeHref(p.order, null) : null,
});

/* ---------- on two axes ---------- */
export const YS = ['proving', 'proof', 'verify', 'fidelity'] as const;
export const XS = ['size', 'proving', 'proof', 'verify', 'fidelity'] as const;
export type Measure = (typeof XS)[number];
export type YMeasure = (typeof YS)[number];
/* a measure's name and its caption (MEAS of js/provers.js) */
export const MEASURE_NAME: Record<Measure, string> = {
  size: 'Model size',
  proving: 'Proving vs serving',
  proof: 'Proof size',
  verify: 'Time to check',
  fidelity: 'Same tokens',
};
export const MEASURE_CAP: Record<YMeasure, string> = {
  proving: 'Proving one reply, times serving it',
  proof: 'Proof of one reply, MB',
  verify: 'Checking one reply, seconds',
  fidelity: 'Reply tokens that match the original model’s, %',
};
const isY = (m: string | undefined): m is YMeasure => YS.some((x) => x === m);
const isX = (m: string | undefined): m is Measure => XS.some((x) => x === m);
export type AxesParams = { x: Measure; y: YMeasure };
export function axesParams(x: string | undefined, y: string | undefined): AxesParams {
  const py = isY(y) ? y : 'proving';
  let px: Measure = isX(x) ? x : 'size';
  if (px === py) px = 'size';
  return { x: px, y: py };
}
export const axesCanon = (p: AxesParams): string => href(`axes/${p.x}/${p.y}`);
export const axesMeta = (p: AxesParams): Meta => ({
  title: `${MEASURE_NAME[p.y]} by ${MEASURE_NAME[p.x].toLowerCase()}`,
  description: '',
  place: 'provers',
  up: '/',
});

/* ---------- side by side ---------- */
export type SideParams = { a: string | null; b: string | null; back: boolean };
export function sideParams(
  b: Board,
  a: string | undefined,
  bb: string | undefined,
  back: string | undefined,
): SideParams {
  const ok = (id: string | undefined): string | null => (id && b.system(id) ? id : null);
  const pa = ok(a);
  let pb = ok(bb);
  if (pa && pa === pb) pb = null;
  return { a: pa, b: pb, back: back === '1' };
}
export const sidePath = (a: string | null, b: string | null): string =>
  `side${a || b ? `/${a || '-'}` : ''}${b ? `/${b}` : ''}`;
export const sideHref = (a: string | null, b: string | null, back: boolean): string =>
  href(sidePath(a, b), { back: back ? 1 : null });
export const sideCanon = (p: SideParams): string => sideHref(p.a, p.b, p.back);
export function sideMeta(b: Board, p: SideParams): Meta {
  const sa = p.a ? b.system(p.a) : null;
  const sb = p.b ? b.system(p.b) : null;
  return {
    title: sa && sb ? `${sa.name} and ${sb.name}, side by side` : 'Side by side',
    description: '',
    place: 'provers',
    up: '/',
  };
}

/* ---------- the systems not run ---------- */
export type NotRunParams = { reason: string | null; s: string | null };
export function notRunParams(b: Board, r: string | undefined, s: string | undefined): NotRunParams {
  const n = s ? b.notRun.find((x) => x.id === s) : undefined;
  return {
    reason: n ? slug(n.reason) : r && b.notRun.some((x) => slug(x.reason) === r) ? r : null,
    s: n ? n.id : null,
  };
}
export const notRunHref = (reason: string | null, s: string | null = null): string =>
  href(`not-run${reason ? `/${reason}` : ''}`, { s });
export const notRunCanon = (p: NotRunParams): string => notRunHref(p.reason, p.s);
/* Put back: to the list the system was drawn from, when that is the address before (prev, App.prev), else its reason */
export function putBack(p: NotRunParams, prev: string | null): string {
  return prev && /^\/not-run(\/|\?|$)/.test(prev) && !/[?&]s=/.test(prev) ? prev : notRunHref(p.reason);
}
export function notRunMeta(b: Board, p: NotRunParams): Meta {
  const n = p.s ? b.notRun.find((x) => x.id === p.s) : undefined;
  return {
    title: n ? `${n.name}, not run` : 'Systems not run',
    description: '',
    place: 'provers',
    /* with a system drawn, the way back is Put back: the view's Esc gives it with the address it came from (prev) */
    up: p.s ? putBack(p, null) : '/',
  };
}

/* ---------- a model ---------- */
export type ModelParams = { id: string };
export function modelMeta(b: Board, p: ModelParams): Meta {
  const r = b.rung(p.id);
  return { title: r ? r.model : 'No model at this address', description: '', place: 'provers', up: '/' };
}

/* ---------- the finder's entries of this place: the three layouts, and each measure going up by model size ---------- */
export function finder(_d: { board: Board }): FinderEntry[] {
  const out: FinderEntry[] = [
    { label: 'By model', kind: 'place', href: '/' },
    { label: 'On two axes', kind: 'place', href: axesCanon({ x: 'size', y: 'proving' }) },
    { label: 'Side by side', kind: 'place', href: '/side' },
  ];
  for (const k of YS)
    out.push({
      label: `${MEASURE_NAME[k]} by model size`,
      kind: 'place',
      href: axesCanon({ x: 'size', y: k }),
      sub: 'On two axes',
      keys: MEASURE_CAP[k],
    });
  return out;
}

/* ---------- every address of these views, as they write them, for the prerender (a query is drawn in the browser) ---------- */
export function addresses(b: Board): string[] {
  const out = ['/'];
  for (const y of YS) for (const x of XS) if (x !== y) out.push(axesCanon({ x, y }));
  const ids = b.systems.map((s) => s.id);
  out.push(sideCanon({ a: null, b: null, back: false }));
  for (const a of ids) {
    out.push(sideCanon({ a, b: null, back: false }));
    out.push(sideCanon({ a: null, b: a, back: false }));
    for (const c of ids) if (c !== a) out.push(sideCanon({ a, b: c, back: false }));
  }
  out.push('/not-run');
  for (const r of new Set(b.notRun.map((n) => slug(n.reason)))) out.push(notRunCanon({ reason: r, s: null }));
  for (const r of b.rungs) out.push(href(['m', r.id]));
  return out;
}

/* every address of these views with a query, as they write them: the prerender writes each one that is drawn
   otherwise than the same path without it (vite/prerender.ts) */
export function queryAddresses(b: Board): string[] {
  const out: string[] = [];
  for (const order of ORDERS)
    for (const open of [null, ...b.rungs.map((r) => r.id)])
      if (order !== 'board' || open) out.push(homeHref(order, open));
  for (const a of addresses(b)) if (/^\/side(\/|$)/.test(a)) out.push(`${a}?back=1`);
  for (const n of b.notRun) out.push(notRunCanon(notRunParams(b, undefined, n.id)));
  return out;
}
