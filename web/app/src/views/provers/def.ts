/* The Provers views as the frame knows them (js/provers.js, the App.view calls at its end): what each reads of its
   address, the address written one way, its title and its way back. */
import { href, slug } from '../../app/addr';
import type { Board } from '../../app/board';
import type { Meta } from '../../app/views';

/* ---------- the home: the provers by model ---------- */
export const ORDERS = ['board', 'size', 'verify'] as const;
export type Order = (typeof ORDERS)[number];
const isOrder = (o: string | undefined): o is Order => ORDERS.some((x) => x === o);
export type HomeParams = { order: Order; open: string | null };
export function homeParams(b: Board, q: { order?: string | undefined; open?: string | undefined }): HomeParams {
  return { order: isOrder(q.order) ? q.order : 'board', open: q.open && b.rung(q.open) ? q.open : null };
}
export const homeCanon = (p: HomeParams): string =>
  href('', { order: p.order === 'board' ? null : p.order, open: p.open });
export const homeMeta = (p: HomeParams): Meta => ({
  title: 'Provers',
  description: '',
  place: 'provers',
  up: p.open ? href('', { order: p.order === 'board' ? null : p.order }) : null,
});

/* ---------- on two axes ---------- */
export const YS = ['proving', 'proof', 'verify', 'fidelity'] as const;
export const XS = ['size', 'proving', 'proof', 'verify', 'fidelity'] as const;
export type Measure = (typeof XS)[number];
export const MEASURE_NAME: Record<Measure, string> = {
  size: 'Model size',
  proving: 'Proving vs serving',
  proof: 'Proof size',
  verify: 'Time to check',
  fidelity: 'Same tokens',
};
const isY = (m: string | undefined): m is (typeof YS)[number] => YS.some((x) => x === m);
const isX = (m: string | undefined): m is Measure => XS.some((x) => x === m);
export type AxesParams = { x: Measure; y: (typeof YS)[number] };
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
export const sideCanon = (p: SideParams): string => href(sidePath(p.a, p.b), { back: p.back ? 1 : null });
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
export const notRunCanon = (p: NotRunParams): string => href(`not-run${p.reason ? `/${p.reason}` : ''}`, { s: p.s });
/* Put back: to the list the system was drawn from, when that is the address before (prev) */
export function putBack(p: NotRunParams, prev: string | null): string {
  return prev && /^\/not-run(\/|\?|$)/.test(prev) && !/[?&]s=/.test(prev)
    ? prev
    : href(`not-run${p.reason ? `/${p.reason}` : ''}`);
}
export function notRunMeta(b: Board, p: NotRunParams): Meta {
  const n = p.s ? b.notRun.find((x) => x.id === p.s) : undefined;
  return {
    title: n ? `${n.name}, not run` : 'Systems not run',
    description: '',
    place: 'provers',
    /* with a system drawn, the way back is Put back (the view gives it with the address it came from) */
    up: p.s ? putBack(p, null) : '/',
  };
}

/* ---------- a model ---------- */
export type ModelParams = { id: string };
export function modelMeta(b: Board, p: ModelParams): Meta {
  const r = b.rung(p.id);
  return { title: r ? r.model : 'No model at this address', description: '', place: 'provers', up: '/' };
}

/* ---------- every address of these views, as they write them, for the prerender ---------- */
export function addresses(b: Board): string[] {
  const out = ['/'];
  for (const y of YS) for (const x of XS) if (x !== y) out.push(axesCanon({ x, y }));
  const ids = b.systems.map((s) => s.id);
  out.push(sideCanon({ a: null, b: null, back: false }));
  for (const a of ids) {
    out.push(sideCanon({ a, b: null, back: false }));
    for (const c of ids) if (c !== a) out.push(sideCanon({ a, b: c, back: false }));
  }
  out.push('/not-run');
  for (const r of new Set(b.notRun.map((n) => slug(n.reason)))) out.push(notRunCanon({ reason: r, s: null }));
  for (const r of b.rungs) out.push(href(['m', r.id]));
  return out;
}
