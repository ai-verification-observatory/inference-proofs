// biome-ignore-all lint/security/noDangerouslySetInnerHtml: the site's own words (prover.json), drawn as prover.js drew them
/* The small pieces of a prover's page (js/prover.js): a figure with its unit, the three kinds of link (a place of the
   site, a word of the glossary or a rule, a link that leaves the site), a fold, the site's own words, an empty place.

   Text: the old page ran App.retire over the whole sheet once it was drawn (every text node but those inside code, pre
   and a link that leaves the site: its retired words changed, a number joined to its unit). Here each text node the
   code writes goes through `T` (app/words.ts `words`), whole, as the one node the old template made; markup the data
   holds goes through `html()`, which does what the old W(), resolve() and retire did, in that order. */
import { createContext, type ReactNode, useContext } from 'react';
import { rule as ruleAddr, term as termAddr } from '../../app/addr';
import { url } from '../../app/nav';
import { retireHtml, words } from '../../app/words';
import type { Figure } from '../../data/ip';
import type { View } from '../../data/view';
import { A } from '../../frame/link';
import { blob, type Kind, nilWord, num, resolveHtml, UNIT, val } from './model';

/* a text node as the old page left it once retired */
export const T = (t: string): string => words(t);

/* the site's words, as W() then resolve() then App.retire left them: x for the words a .prover-x block holds */
export const html = (h: string | null | undefined, id: string, x = false): { __html: string } => ({
  __html: retireHtml(resolveHtml(words(h ?? ''), id, url, x)),
});
/* markup the page's own code built (a filled slot, an escaped reason): retired, not resolved */
export const own = (h: string): { __html: string } => ({ __html: retireHtml(h) });

/* ---------------- figures ---------------- */
/* '40.85', '×' -> the frame's .fig; a unit is always there */
export function F({ n, u, cls }: { n: string; u?: string | null | undefined; cls?: string | undefined }) {
  return (
    <span className={cls ? `fig ${cls}` : 'fig'}>
      <b>{n}</b>
      {u === '×' ? <i className="x">×</i> : u ? <i>{u}</i> : null}
    </span>
  );
}
export function FigOf({
  o,
  kind,
  cls,
  unit,
}: {
  o: Figure | null | undefined;
  kind: Kind;
  cls?: string | undefined;
  unit?: string | undefined;
}) {
  const v = val(o);
  return v == null ? (
    <span className={`fig is-nil${cls ? ` ${cls}` : ''}`}>
      <b>{nilWord(o)}</b>
    </span>
  ) : (
    <F n={num(v, kind)} u={unit || UNIT[kind].u} cls={cls} />
  );
}
/* a GPU time restated as the card states it: "= 40.85× serving it". The multiple is the board's, never computed here. */
export function Eq({ o }: { o: Figure | null | undefined }) {
  const v = val(o);
  if (v == null) return null;
  return (
    <p className="prover-eq">
      {'= '}
      <F n={num(v, 'x')} u="×" />
      <span>serving it</span>
    </p>
  );
}

/* ---------------- links ---------------- */
/* a link that leaves the site; a link named like others on the page (source, record, manifest) says which one it is */
export function Out({
  href,
  cls,
  label,
  children,
}: {
  href: string;
  cls?: string | undefined;
  label?: string | undefined;
  children: ReactNode;
}) {
  return (
    <a className={cls || 'ext'} href={href} target="_blank" rel="noopener noreferrer" aria-label={label || undefined}>
      {children}
    </a>
  );
}
const ViewContext = createContext<View | null>(null);
export const ViewData = ViewContext.Provider;
function useView(): View {
  const v = useContext(ViewContext);
  if (!v) throw new Error('the page draws inside <ViewData>');
  return v;
}
/* a file of the repository: 'record' unless named */
export function Rec({ path, label, children }: { path: string; label?: string | undefined; children?: ReactNode }) {
  const v = useView();
  return (
    <Out href={blob(v, path)} label={label}>
      {children ?? 'record'}
    </Out>
  );
}
/* a word of the glossary */
export function Term({ word, label, children }: { word: string; label?: string | undefined; children?: string }) {
  return (
    <A className="term" href={termAddr(word)} aria-label={label || undefined}>
      {T(children ?? word)}
    </A>
  );
}
/* a rule of the site */
export function Rule({
  section,
  item,
  label,
  children,
}: {
  section: string;
  item?: string | null;
  label?: string | undefined;
  children: string;
}) {
  return (
    <A className="term" href={ruleAddr(section, item)} aria-label={label || undefined}>
      {T(children)}
    </A>
  );
}

/* ---------------- what opens ---------------- */
/* a fold's state rides in the address (/p/<id>/<section>/<item>); the page keeps it while the address moves on (a fold
   stays open as the reader scrolls to another section). still: opened by the page itself (an address, Back), drawn open
   and still; the reader's own gesture plays its arrival (prover.css). */
export type FoldState = Readonly<Record<string, { open: boolean; still: boolean }>>;
const FoldContext = createContext<FoldState>({});
export const Folds = FoldContext.Provider;
export function Fold({ at, summary, children }: { at: string; summary: ReactNode; children: ReactNode }) {
  const f = useContext(FoldContext)[at];
  return (
    <details className={`disclosure prover-fold${f?.still ? ' is-still' : ''}`} data-item={at} open={!!f?.open}>
      <summary>
        <span className="prover-fold-s">{summary}</span>
      </summary>
      <div className="prover-fold-b">{children}</div>
    </details>
  );
}

/* ---------------- the site's own words, and an empty place ---------------- */
export function X({ h, id, cls }: { h: string; id: string; cls?: string }) {
  return <div className={`prover-x${cls ? ` ${cls}` : ''}`} dangerouslySetInnerHTML={html(h, id, true)} />;
}
export function None({ children }: { children: string }) {
  return <p className="prover-none empty">{T(children)}</p>;
}
export const NoRecord = ({ what }: { what: string }) => <None>{`The board holds no ${what} for this prover`}</None>;
/* an extracted passage says which record it was read from (the file's name: its path is the link) */
export function ReadFrom({ path }: { path: string | null | undefined }) {
  if (!path) return null;
  return (
    <p className="prover-from">
      <span className="label">Read from</span>{' '}
      <Rec path={path} label={`record ${path}`}>
        {String(path).split('#')[0]?.split('/').pop()}
      </Rec>
    </p>
  );
}
/* a row of a list of a fold: printed when it says something */
export function Kv({ k, children }: { k: ReactNode; children: ReactNode }) {
  if (children == null || children === '' || children === false) return null;
  return (
    <div>
      <dt className="label">{k}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/* ---------------- drawings ---------------- */
export function Svg({ h, label, cls, children }: { h: number; label: string; cls?: string; children: ReactNode }) {
  return (
    <svg className={`prover-plot${cls ? ` ${cls}` : ''}`} width="100%" height={h} role="img" aria-label={label}>
      {children}
    </svg>
  );
}
