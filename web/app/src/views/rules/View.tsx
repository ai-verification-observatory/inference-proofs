// biome-ignore-all lint/security/noDangerouslySetInnerHtml: the site's own text and markup (rules.json), drawn as rules.js drew it
/* Rules, Who runs it, the glossary (the view `rules`) and Autoresearch (js/rules.js, drawn by React).

   The markup is rules.js's, element for element: the strings of model.ts are its template strings, rendered where the
   old code wrote innerHTML; a style attribute is a class of lib/vars.ts. What the old view did after it drew is done in
   effects, in the same order: the line under the chapter, the rule an address names brought under the band, a rule
   opened in place (its rows travel from where they were), a term opened under its paragraph, the keys.

   History: a move to another chapter is one step; a move inside a chapter (a rule opened or closed, a part, a letter, a
   term) replaces the address. Back, Forward and a reload put the screen back as it was: nothing plays, nothing scrolls
   (the frame puts the reader where they were). */
import { getRouteApi, useMatches } from '@tanstack/react-router';
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { canonical, href, model as modelAddr, notRun as notRunAddr, parse } from '../../app/addr';
import { useKeys } from '../../app/keys';
import { useLayout } from '../../app/layout';
import { land, reveal, type Snapshot, scrollTo, snapshot } from '../../app/motion';
import { addressOf, back, go, here } from '../../app/nav';
import { arrive, FADE, MOVE, type Run, release, SWAP, spring } from '../../app/spring';
import { frame, type How, useFrame } from '../../app/store';

/* how the address was asked for, and whether it is the one already shown (a link to it, followed again) */
type Asked = How & { readonly same?: boolean };
import { Card } from '../../card';
import type { RulesWords } from '../../data/rules';
import { A } from '../../frame/link';
import { ProverCard } from '../../frame/ProverCard';
import { Crumb, Lost } from '../../frame/pieces';
import { reduced } from '../../lib/media';
import { vars } from '../../lib/vars';
import { type CardRef, type Item, type Model, model, type Params, type Piece, type Sec, type TermX } from './model';

const rootApi = getRouteApi('__root__');
const autoApi = getRouteApi('/autoresearch/$');

/* ---------------- the data of the leaf route: rules, about or glossary ---------------- */
function useRulesData(): { p: Params | null; words: RulesWords; address: string } | null {
  return useMatches({
    select: (ms) => {
      const m = ms[ms.length - 1];
      if (!m) return null;
      if (m.routeId === '/rules/{-$a}/{-$b}/$' || m.routeId === '/about/{-$a}/$' || m.routeId === '/glossary/{-$a}/$') {
        const d = m.loaderData;
        return d ? { p: d.p, words: d.words, address: m.pathname } : null;
      }
      return null;
    },
  });
}

/* ---------------- the small cards: a prover's (App.card), a model's, a system not run's (Card.create and a click) ---------------- */
const opens = (to: string) => ({
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => go(to, { from: e.currentTarget }),
});
function SmallCard({ x }: { x: CardRef }) {
  const { board } = rootApi.useLoaderData();
  if (x.kind === 'prover') {
    const s = board.system(x.id);
    return s ? <ProverCard system={s} size="plate" /> : null;
  }
  if (x.kind === 'model') {
    const r = board.rung(x.id);
    return r ? <Card kind="model" data={r} size="plate" {...opens(modelAddr(r.id))} /> : null;
  }
  const n = board.notRun.find((y) => y.id === x.id);
  return n ? <Card kind="notrun" data={n} size="plate" {...opens(notRunAddr(n.reason))} /> : null;
}

/* ---------------- the pieces of an item, as itemHTML laid them ---------------- */
const html = (h: string) => ({ __html: h });
const gr = (n: number, span?: number): string =>
  vars(span ? { '--rules-gr': n, '--rules-gs': span } : { '--rules-gr': n });
function Pieces({ rest }: { rest: Piece[] }) {
  return (
    <>
      {rest.map((p, k) => {
        switch (p.t) {
          case 'row':
            return (
              <div
                // biome-ignore lint/suspicious/noArrayIndexKey: the pieces of an item keep their order
                key={k}
                className={`${p.row.cls} ${gr(p.gr)}`}
                data-a={p.row.a ?? undefined}
                data-fig={p.row.fig ?? undefined}
                dangerouslySetInnerHTML={html(p.row.inner)}
              />
            );
          case 'on':
            return (
              // biome-ignore lint/suspicious/noArrayIndexKey: the pieces of an item keep their order
              <div key={k} className={`rules-on is-cards ${gr(p.gr)}`} data-cards={JSON.stringify(p.cards)}>
                {p.cards.map((c) => (
                  <SmallCard key={c.kind + c.id} x={c} />
                ))}
              </div>
            );
          case 'say':
            // biome-ignore lint/suspicious/noArrayIndexKey: the pieces of an item keep their order
            return <div key={k} className="rules-say" dangerouslySetInnerHTML={html(p.html)} />;
          case 'cells':
            return p.vm.one ? (
              // biome-ignore lint/suspicious/noArrayIndexKey: the pieces of an item keep their order
              <div key={k} className="rules-cells is-one" dangerouslySetInnerHTML={html(p.vm.html)} />
            ) : (
              // biome-ignore lint/suspicious/noArrayIndexKey: the pieces of an item keep their order
              <div key={k} className={p.span ? `rules-cells ${gr(1, p.span)}` : 'rules-cells'}>
                {p.vm.cols.map((c) => (
                  <div key={c.i} className={`rules-c ${c.m}`} data-col={c.i} dangerouslySetInnerHTML={html(c.inner)} />
                ))}
              </div>
            );
          case 'toggle':
            return (
              // biome-ignore lint/suspicious/noArrayIndexKey: the pieces of an item keep their order
              <A key={k} className="rules-pmb" href={p.href} tabIndex={-1} aria-hidden="true">
                <i className="rules-pm" />
              </A>
            );
          case 'band':
            return p.vm.many ? (
              // biome-ignore lint/suspicious/noArrayIndexKey: the pieces of an item keep their order
              <div key={k} className={`rules-hb is-many ${gr(p.gr)}`}>
                {p.vm.groups.map((g, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: the groups keep the one order of the grades
                  <Fragment key={i}>
                    {g.label ? <p className="label">{g.label}</p> : null}
                    <div className="rules-hg">
                      {g.cells.map((c, j) => (
                        // biome-ignore lint/suspicious/noArrayIndexKey: one cell a prover, in the board's order
                        <div key={j} className={`rules-hc ${c.m}`} dangerouslySetInnerHTML={html(c.inner)} />
                      ))}
                    </div>
                  </Fragment>
                ))}
              </div>
            ) : (
              // biome-ignore lint/suspicious/noArrayIndexKey: the pieces of an item keep their order
              <div key={k} className={`rules-hb ${gr(p.gr)}`}>
                {p.vm.rows.map((r, j) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: one row a prover, in the board's order
                  <div key={j} className={`rules-hr ${r.m}`} dangerouslySetInnerHTML={html(r.inner)} />
                ))}
              </div>
            );
          default:
            return null;
        }
      })}
    </>
  );
}

function SectionBody({
  m,
  sec,
  open,
  at,
  atTerm,
}: {
  m: Model;
  sec: Sec;
  open: Item | null;
  at: Item | null;
  atTerm: TermX | null;
}) {
  const head = m.headVM(sec);
  const list = m.listVM(sec, open, at, atTerm);
  return (
    <>
      <header className="rules-head">
        <h1 className="h1" data-autofocus="" tabIndex={-1}>
          {head.title}
        </h1>
        {head.side.length ? (
          <p className="rules-headside">
            {head.side.map((s) => (
              <A key={s.href} className="lnk" href={s.href}>
                {s.text}
              </A>
            ))}
          </p>
        ) : null}
        <div className="rules-lead">
          {head.lead.map((l, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the paragraphs of the lead keep their order
            <p key={i} className="prose" dangerouslySetInnerHTML={html(l)} />
          ))}
          {head.scale ? <Raw html={head.scale} /> : null}
          {head.letters ? (
            <nav className="rules-letters" aria-label="Letters">
              {head.letters.map((L) => (
                <A key={L} className="d" href={`/glossary?at=${L}`}>
                  {L}
                </A>
              ))}
            </nav>
          ) : null}
        </div>
        {head.margin ? (
          <div className="rules-headcols" aria-hidden="true">
            {head.heads.map((h) => (
              <i key={h.i} data-col={h.i} className={h.m} />
            ))}
          </div>
        ) : null}
        <p className="rules-across label" hidden={!head.across} dangerouslySetInnerHTML={html(head.across ?? '')} />
      </header>
      <div className={head.margin ? 'rules-list has-cols' : 'rules-list'}>
        {list.map((e) =>
          e.t === 'letter' ? (
            <div key={`l-${e.L}`} className="rules-letter" id={`rules-l-${e.L}`} aria-hidden="true">
              <span>{e.L}</span>
            </div>
          ) : e.t === 'term' ? (
            <section
              key={`t-${e.vm.id}`}
              className={`rules-item is-flat is-term${e.vm.at ? ' is-at' : ''}`}
              data-item={e.vm.id}
              id={`rules-t-${e.vm.id}`}
            >
              <div className="rules-nm">
                <h2 className="h3">
                  <A href={e.vm.href}>{e.vm.dn}</A>
                </h2>
              </div>
              <div className="rules-rest">
                <div className={`rules-r ${gr(1)}`}>
                  <div className="rules-v" dangerouslySetInnerHTML={html(e.vm.v)} />
                </div>
                {e.vm.on.length ? (
                  <div className={`rules-on is-cards ${gr(1)}`} data-cards={JSON.stringify(e.vm.on)}>
                    {e.vm.on.map((c) => (
                      <SmallCard key={c.kind + c.id} x={c} />
                    ))}
                  </div>
                ) : null}
              </div>
            </section>
          ) : (
            /* drawn anew when it opens or closes, as rules.js replaced the node: nothing of it transitions */
            <section
              key={`i-${e.vm.id}${e.vm.name?.open ? '-open' : ''}`}
              className={e.vm.cls}
              data-item={e.vm.id}
              aria-label={e.vm.label ?? undefined}
            >
              <div className="rules-nm">
                {e.vm.name ? (
                  <h2 className="h3">
                    {e.vm.name.flat ? (
                      <A href={e.vm.name.href}>{e.vm.name.text}</A>
                    ) : (
                      <A className="rules-tg" href={e.vm.name.href} aria-expanded={e.vm.name.open}>
                        {e.vm.name.text}
                      </A>
                    )}
                  </h2>
                ) : null}
                {e.vm.sub ? <p className="label">{e.vm.sub}</p> : null}
                {e.vm.card ? <p className="rules-oncard">{`On a card: ${e.vm.card}`}</p> : null}
                {e.vm.onward.length ? (
                  <p className="rules-onward">
                    {e.vm.onward.map((o) => (
                      <span key={o.href}>
                        <A className="lnk" href={o.href}>
                          {o.text}
                        </A>
                      </span>
                    ))}
                  </p>
                ) : null}
              </div>
              <div className="rules-rest">
                <Pieces rest={e.vm.rest} />
              </div>
            </section>
          ),
        )}
      </div>
    </>
  );
}
/* one element the string is the whole of (the scale of the grades) */
function Raw({ html: h }: { html: string }) {
  const m = /^<p class="([^"]*)">([\s\S]*)<\/p>$/.exec(h);
  return <p className={m?.[1]} dangerouslySetInnerHTML={html(m?.[2] ?? '')} />;
}

function Index({ m }: { m: Model }) {
  const ix = m.indexVM();
  return (
    <>
      <header className="rules-head is-index">
        <h1 className="h1" data-autofocus="" tabIndex={-1}>
          Rules
        </h1>
        <div className="rules-lead">
          <p className="prose" dangerouslySetInnerHTML={html(ix.lead)} />
        </div>
      </header>
      <div className="rules-list">
        {ix.rows.map((s) => (
          <section key={s.id} className="rules-item is-flat is-ix" data-s={s.id}>
            <div className="rules-nm">
              <h2 className="h2">
                <A href={s.href}>{s.title}</A>
              </h2>
            </div>
            <div className="rules-rest">
              {s.letters ? (
                <p className="rules-ixl">
                  {s.letters.map((L) => (
                    <A key={L} href={`/glossary?at=${L}`}>
                      {L}
                    </A>
                  ))}
                </p>
              ) : (
                <ul className="rules-ixu">
                  {s.items.map((i) => (
                    <li key={i.href}>
                      <A href={i.href}>{i.name}</A>
                    </li>
                  ))}
                </ul>
              )}
              <p className="rules-ixn label">{s.n}</p>
            </div>
          </section>
        ))}
      </div>
    </>
  );
}

/* ---------------- a term opened in place ---------------- */
const defFrom = new WeakMap<Element, Element>();
const defHome = (a: Element): Element | null =>
  a.closest('.rules-v, .rules-say, .rules-lead, .rules-note, td') || a.parentElement;
/* under the paragraph or the list that names the term, not at the foot of the whole text */
function defPut(a: Element, d: Element): void {
  const home = defHome(a);
  if (!home) return;
  let b: Element = a;
  while (b.parentElement && b.parentElement !== home) b = b.parentElement;
  if (b !== a && b.parentElement === home && /^(P|UL|OL|DIV)$/.test(b.tagName)) b.after(d);
  else home.append(d);
}
function elOf(h: string): HTMLElement | null {
  const t = document.createElement('template');
  t.innerHTML = h.trim();
  const e = t.content.firstElementChild;
  return e instanceof HTMLElement ? e : null;
}
/* a definition arrives once, in 100 ms; it leaves at once */
function defIn(d: Element): void {
  if (!frame().still && (d instanceof HTMLElement || d instanceof SVGElement))
    arrive(d, { o: 0, y: 4 }, { feel: SWAP });
}
/* a row opened: what it adds is uncovered downward, from its height closed (a clip that opens; nothing moves) */
function uncover(n: HTMLElement, by: number): Run | null {
  release(n, 'clip');
  const was = n.style.clipPath;
  return spring(n, 'clip', {
    from: { b: by },
    to: { b: -2 },
    feel: MOVE,
    precision: { b: 0.2 },
    write: (v) => {
      n.style.clipPath = `inset(-2px -14px ${(v.b ?? -2).toFixed(2)}px -14px)`;
    },
    end: () => {
      n.style.clipPath = was;
      if (!n.getAttribute('style')) n.removeAttribute('style');
    },
  });
}
const $ = (s: string, r: ParentNode | null | undefined): HTMLElement | null => {
  const n = r?.querySelector(s);
  return n instanceof HTMLElement ? n : null;
};
const $$ = (s: string, r: ParentNode | null | undefined): HTMLElement[] =>
  r ? [...r.querySelectorAll<HTMLElement>(s)] : [];

/* ---------------- what was where, before a change is drawn ---------------- */
type Before = {
  key: string;
  first: Map<string, DOMRect>;
  anchor: string | null;
  acting: boolean;
  hadCells: boolean;
  keys: Snapshot;
};

type Kept = {
  sec: Sec | null | undefined;
  item: Item | null;
  termAt: TermX | null;
  term: string | null;
  acted: Element | null;
  actedAt: number;
  arrived: Params | null;
  touched: boolean;
  moving: Run[];
  cold: boolean;
  fromTerm: Element | null;
  p: Params;
  before: Before | null;
};

/* ================= the view ================= */
export function View() {
  const data = useRulesData();
  const { board, view } = rootApi.useLoaderData();
  if (!data) return null;
  if (!data.p) return <Lost address={data.address} />;
  const m = model(board, view, data.words);
  return <Rules m={m} p={data.p} />;
}

const idOf = (n: Element): string => (n instanceof HTMLElement ? n.dataset.item || ' head' : ' head');

function Rules({ m, p }: { m: Model; p: Params }) {
  const sec = p.sec ? (m.SEC.get(p.sec) ?? null) : null;
  const item = sec && sec.id !== 'glossary' ? m.findItem(sec, p.item) : null;
  const termAt = sec && sec.id === 'glossary' ? m.findTerm(p.item) : null;
  const open = sec && !sec.flat ? item : null;
  const cols = sec?.stand ? m.cols() : [];

  const root = useRef<HTMLDivElement>(null);
  const band = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const nav = useRef<HTMLElement>(null);
  const main = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLElement>(null);
  /* the chapter the line stands under: the one shown, else the last one shown (it fades out under it) */
  const marked = useRef<string | null>(sec?.id ?? null);
  const [lineAt, setLineAt] = useState<string | null>(sec?.id ?? null);
  if (sec && sec.id !== lineAt) setLineAt(sec.id);

  /* what the view keeps between two drawings (rules.js `st` and its lets) */
  const v = useRef<Kept>({
    sec: undefined,
    item: null,
    termAt: null,
    term: null,
    acted: null,
    actedAt: 0,
    arrived: null,
    touched: false,
    moving: [],
    cold: false,
    fromTerm: null,
    p,
    before: null,
  }).current;

  /* before the new address is drawn: where everything is, as the eye has it (a move under way counts) */
  const key = `${sec?.id ?? ''}|${item?.id ?? ''}|${termAt?.id ?? ''}`;
  const committed = useRef<string | null>(null);
  if (committed.current !== null && committed.current !== key && root.current && v.before?.key !== key) {
    const mn = main.current;
    const r = recent();
    const af = document.activeElement;
    const focused = af && mn?.contains(af) ? af.closest('.rules-item') : null;
    const acting = r ? r.closest('.rules-item') : null;
    const wasNode = v.item ? nodeOf(v.item) : null;
    const anchor = acting || focused || wasNode;
    const movers = [$('.rules-head', mn), ...$$('.rules-item', mn)].filter((n): n is HTMLElement => !!n);
    const cells = wasNode ? $('.rules-cells', wasNode) : null;
    v.before = {
      key,
      first: new Map(movers.map((n) => [idOf(n), n.getBoundingClientRect()])),
      anchor: anchor instanceof HTMLElement ? (anchor.dataset.item ?? null) : null,
      acting: !!acting,
      hadCells: !!cells && getComputedStyle(cells).display !== 'none',
      keys: snapshot(root.current),
    };
  }

  function recent(): Element | null {
    return v.acted && Date.now() - v.actedAt < 900 && v.acted.isConnected ? v.acted : null;
  }
  function nodeOf(it: Item | null): HTMLElement | null {
    return it ? $(`.rules-item[data-item="${CSS.escape(it.id)}"]`, main.current) : null;
  }
  const settle = (): void => {
    const a = v.moving;
    v.moving = [];
    for (const x of a) x.stop();
  };
  /* the line under the chapter */
  /* the line under the chapter is placed by the browser (rules.css); here it glides from the chapter it was under to
     the one shown, and the row of chapters is scrolled to the one shown */
  function mark(): void {
    const on = line.current;
    const n = nav.current;
    if (!on || !n) return;
    const a = $('a[aria-current]', n);
    const was = marked.current;
    marked.current = a?.dataset.s ?? null;
    if (!a) return;
    const from = was && was !== a.dataset.s ? $(`a[data-s="${CSS.escape(was)}"]`, n) : null;
    if (from && on.offsetWidth && !reduced() && !frame().still)
      on.animate(
        [
          {
            transform: `translateX(${from.offsetLeft - on.offsetLeft}px) scaleX(${from.offsetWidth / on.offsetWidth})`,
          },
          { transform: 'none' },
        ],
        { duration: 320, easing: 'cubic-bezier(.6,0,.2,1)' },
      );
    if (n.scrollWidth > n.clientWidth + 2)
      n.scrollTo({ left: Math.max(0, a.offsetLeft - 16), behavior: reduced() || frame().still ? 'auto' : 'smooth' });
  }
  /* the y a part of the page is brought to: under the sticky line (--stick) and the row of chapters */
  function topOf(): number {
    const b = band.current;
    const stick = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--stick'));
    const d = b ? getComputedStyle(b).display : 'none';
    return (
      (Number.isNaN(stick) ? 0 : stick) +
      (d === 'none' ? 0 : d === 'contents' ? (row.current?.offsetHeight ?? 0) : (b?.offsetHeight ?? 0)) +
      12
    );
  }
  /* always: one screen for one address. Otherwise only when the part is out of sight or low in the window */
  function show(node: Element | null, smooth: boolean, always?: boolean): void {
    if (!node) return;
    const r = node.getBoundingClientRect();
    const top = topOf();
    if (always || r.top < top - 2 || r.top > innerHeight * 0.62) scrollTo(Math.max(0, scrollY + r.top - top), smooth);
  }
  /* the part of a section the address names: scrolled to (unless `only`), and the keys start from it */
  function place(q: Params, smooth: boolean, only?: boolean): void {
    const mn = main.current;
    if (!v.sec || !mn) return;
    let node: HTMLElement | null = null;
    if (v.termAt) node = $(`#rules-t-${CSS.escape(v.termAt.id)}`, mn);
    else if (v.item) node = nodeOf(v.item);
    const L = m.letterOf(q.at);
    if (!node && L && v.sec.id === 'glossary') {
      node = $(`#rules-l-${CSS.escape(L)}`, mn);
      if (node && !only) {
        scrollTo(Math.max(0, scrollY + node.getBoundingClientRect().top - topOf() + 4), smooth);
        const nx = node.nextElementSibling;
        const f = recent() && nx ? $('a', nx) : null;
        if (f) f.focus({ preventScroll: true });
      }
      return;
    }
    if (node) {
      if (!only) show(node, smooth, true);
      const f = document.activeElement;
      if (f && (f.id === 'stage' || (f.tagName === 'H1' && mn.contains(f)))) {
        const t = $('.rules-tg', node) || $('a[href], button', node);
        if (t) t.focus({ preventScroll: true });
      }
    }
  }
  function closeDef(): Element | null {
    const d = $('.rules-def', main.current);
    if (!d) return null;
    const from = defFrom.get(d) ?? null;
    d.remove();
    if (from?.isConnected) from.setAttribute('aria-expanded', 'false');
    return from;
  }
  const addr = (term?: string | null): string => {
    const s = v.sec;
    const base = !s
      ? '/rules'
      : s.id === 'glossary'
        ? href(['glossary', v.termAt?.id])
        : v.item
          ? m.itemHref(v.item)
          : m.secHref(s);
    return base + (term ? `?term=${encodeURIComponent(term)}` : '');
  };
  /* a definition that fails never leaves the view half drawn */
  function setTerm(id: string | null, from?: Element | null): void {
    try {
      openTerm(id, from ?? null);
    } catch (e) {
      console.error(e);
    }
  }
  function openTerm(id: string | null, from: Element | null): void {
    const mn = main.current;
    const t = m.defOf(id);
    const was = $('.rules-def', mn);
    if (was && t && was.dataset.def === t.id && (!from || defFrom.get(was) === from)) {
      v.term = t.id;
      return;
    }
    closeDef();
    v.term = t ? t.id : null;
    if (!t || !mn) return;
    const sel = `.term[data-term="${CSS.escape(t.id)}"]`;
    const a = from || $(`.rules-item.is-open ${sel}`, mn) || $(sel, mn);
    if (!a) return;
    const d = elOf(m.defHTML(t));
    if (!d) return;
    defFrom.set(d, a);
    a.setAttribute('aria-expanded', 'true');
    defPut(a, d);
    $('.rules-defx', d)?.addEventListener('click', () => {
      go(addr(), { replace: true });
      if (a.isConnected && a instanceof HTMLElement) a.focus({ preventScroll: true });
    });
    if (!v.cold) defIn(d);
    if (!frame().still) scrollTo(d, !v.cold, { block: 'nearest' });
  }
  /* a term the address opened is in sight once the page is placed */
  const seeDef = (): void => {
    const d = $('.rules-def', main.current);
    if (d && !v.touched) scrollTo(d, false, { block: 'nearest' });
  };

  /* a chapter drawn (setSection of rules.js): the drawing itself is React's; here what follows it */
  function setSection(q: Params, firstTime: boolean, how: Asked): void {
    const kept = !!(how.kind === 'pop' || (how.kind === 'first' && how.y != null));
    settle();
    v.sec = sec;
    v.item = item;
    v.termAt = termAt;
    v.term = null;
    const before = v.before;
    v.before = null;
    if (!firstTime && !kept) window.scrollTo(0, 0);
    if (!firstTime && before && !frame().still) land(before.keys, root.current ?? document);
    mark();
    /* what arrives: the head, the plates where they stand in the page (not in the band), the rules */
    if (!firstTime) {
      const heads = $('.rules-heads', band.current);
      const b = band.current;
      reveal(
        [
          ...$$('.rules-head > *', main.current),
          ...(b && heads && getComputedStyle(b).display === 'contents' && !heads.hidden ? [heads] : []),
          ...$$('.rules-item, .rules-letter', main.current),
        ].slice(0, 14),
        { stagger: 16, y: 8 },
      );
    }
    v.arrived = kept ? null : q;
    v.touched = false;
    if (kept) {
      place(q, false, true);
      if (!firstTime && how.y == null) window.scrollTo(0, 0);
    } else if (firstTime)
      requestAnimationFrame(() => {
        place(q, false);
        seeDef();
      });
    else place(q, false);
  }
  /* a rule opened or closed in place (setItem of rules.js) */
  function setItem(q: Params, how: Asked): void {
    const s = v.sec;
    if (!s) return;
    const next = item;
    const was = v.item;
    const kept = how.kind === 'pop';
    if (s.flat || s.id === 'glossary') {
      v.item = s.id === 'glossary' ? null : next;
      v.termAt = s.id === 'glossary' ? termAt : null;
      v.before = null;
      place(q, true, kept);
      /* Back took the part or the letter away, and the entry kept no position */
      if (kept && how.y == null && !v.item && !v.termAt && !m.letterOf(q.at)) window.scrollTo(0, 0);
      return;
    }
    const before = v.before;
    v.before = null;
    if (next === was) {
      if (how.same && next) show(nodeOf(next), true, true);
      return;
    }
    const mn = main.current;
    settle();
    /* the bodies drawn again: a term opened inside them is gone with them */
    for (const it of [was, next]) {
      const n = nodeOf(it);
      const d = n ? $('.rules-def', n) : null;
      if (d) d.remove();
    }
    v.item = next;
    v.term = null;
    const k = before?.anchor ?? null;
    const first = before?.first ?? new Map<string, DOMRect>();
    const a2 = k ? $(`.rules-item[data-item="${CSS.escape(k)}"]`, mn) : null;
    const f0 = k ? first.get(k) : undefined;
    if (a2 && f0 && !kept) window.scrollBy(0, a2.getBoundingClientRect().top - f0.top);
    const nN = nodeOf(next);
    const nW = nodeOf(was);
    if (!reduced() && !frame().still && before) {
      const movers = [$('.rules-head', mn), ...$$('.rules-item', mn)].filter((n): n is HTMLElement => !!n);
      const last = new Map(movers.map((n) => [idOf(n), n.getBoundingClientRect()]));
      const run = (r: Run | null): void => {
        if (r) v.moving.push(r);
      };
      for (const n of movers) {
        const a = first.get(idOf(n));
        const b = last.get(idOf(n));
        const dy = a && b ? a.top - b.top : 0;
        if (Math.abs(dy) >= 1) run(arrive(n, { y: dy }));
      }
      const f1 = next ? first.get(next.id) : undefined;
      const l1 = next ? last.get(next.id) : undefined;
      if (nN && f1 && l1) {
        const h0 = f1.height;
        const h1 = l1.height;
        if (h1 > h0 + 1) run(uncover(nN, h1 - h0));
        /* where the list of provers stands in for the closed row's two states (the narrow layouts), it is there at once */
        const c = $('.rules-cells', nN);
        const swap = !(c && getComputedStyle(c).display !== 'none');
        for (const n of $$('.rules-r, .rules-hb, .rules-onward', nN))
          if (!(swap && n.classList.contains('rules-hb'))) run(arrive(n, { o: 0 }, { feel: FADE }));
      }
      /* the closed row: what it adds to the opened one (its states) arrives in 100 ms */
      if (nW && was && first.has(was.id) && !before.hadCells) {
        const c = $('.rules-cells', nW);
        if (c) run(arrive(c, { o: 0 }, { feel: SWAP }));
      }
    }
    const acting = !!before?.acting;
    if (nN && !acting && !kept) show(nN, true, true);
    if (acting && a2) {
      const tg = $('.rules-tg', a2);
      if (tg) {
        tg.focus({ preventScroll: true });
        v.acted = tg;
      }
    }
  }
  /* update() of rules.js: a new address inside this view */
  function update(q: Params, how: Asked): void {
    if (sec !== v.sec) {
      setSection(q, false, how);
      if (q.term) setTerm(q.term);
      const h1 = $('h1', main.current);
      if (h1) h1.focus({ preventScroll: true });
      return;
    }
    if (sec) setItem(q, how);
    else v.before = null;
    /* the chapter shown, asked again: its top */
    if (how.same && !q.item && !m.letterOf(q.at)) scrollTo(0, true);
    const from = v.fromTerm?.isConnected ? v.fromTerm : null;
    v.fromTerm = null;
    if ((q.term || null) !== v.term || (q.term && !$('.rules-def', main.current)) || from) setTerm(q.term, from);
  }

  /* ---------------- the first drawing, and every address after it ---------------- */
  const pKey = `${key}|${p.term ?? ''}|${p.at ?? ''}`;
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs on a new address, with what it reads then
  useLayoutEffect(() => {
    const how0 = frame().how;
    if (committed.current === null) {
      /* mount: the frame's `how` of the first drawing reads the entry's position itself */
      const st: unknown = typeof history !== 'undefined' ? history.state : null;
      const y = st && typeof st === 'object' && 'y' in st && typeof st.y === 'number' ? st.y : null;
      const how: How = how0.kind === 'first' ? { ...how0, y: how0.y ?? y } : how0;
      committed.current = key;
      v.p = p;
      v.cold = how.kind === 'first';
      setSection(p, true, how);
      if (p.term) setTerm(p.term);
      v.cold = false;
      if (how.kind !== 'first') reveal($$('.rules-row > .crumb, .rules-secs a', band.current), { stagger: 14, y: 4 });
      return;
    }
    committed.current = key;
    v.p = p;
    update(p, how0);
  }, [pKey]);

  /* a link to the address already shown */
  const same = useFrame((s) => s.same);
  const sameAt = useRef(same);
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when a link asks for this very address
  useEffect(() => {
    if (sameAt.current === same) return;
    sameAt.current = same;
    update(v.p, { ...frame().how, same: true });
  }, [same]);

  /* the window changed size, or the faces landed: the line under the chapter, and on a cold arrival the rule the
     address names */
  useLayout((why) => {
    mark();
    if (why === 'fonts' && v.arrived && !v.touched) {
      place(v.arrived, false);
      seeDef();
    }
  });

  /* the reader's own gestures */
  // biome-ignore lint/correctness/useExhaustiveDependencies: the listeners read the view's state when they run
  useEffect(() => {
    const r = root.current;
    if (!r) return;
    const touch = (): void => {
      v.touched = true;
    };
    const TOUCH = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const;
    for (const t of TOUCH) addEventListener(t, touch, { capture: true, passive: true });
    const actOn = (e: Event): void => {
      v.acted = e.target instanceof Element ? e.target : null;
      v.actedAt = Date.now();
    };
    const actKey = (e: KeyboardEvent): void => {
      if (e.key === 'Enter' || e.key === ' ') actOn(e);
    };
    r.addEventListener('pointerdown', actOn, true);
    r.addEventListener('click', actOn, true);
    r.addEventListener('keydown', actKey, true);
    const click = (e: MouseEvent): void => {
      if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const tgt = e.target instanceof Element ? e.target : null;
      const mn = main.current;
      /* a term opens here, under its paragraph, in place of a move to the glossary */
      const t = tgt?.closest<HTMLElement>('a.term[data-term]');
      if (t && mn?.contains(t)) {
        e.preventDefault();
        e.stopPropagation();
        const od = $('.rules-def', mn);
        const isSame = !!od && defFrom.get(od) === t;
        v.fromTerm = isSame ? null : t;
        const id = t.dataset.term ?? '';
        /* the same term, named elsewhere: the address does not change */
        if (!isSame && v.term === id) {
          setTerm(id, t);
          v.fromTerm = null;
          return;
        }
        go(addr(isSame ? null : id), { replace: true });
        return;
      }
      /* a move inside this chapter (a rule opened or closed, a part, a letter, a term of the glossary) is not a step of
         the history: the address is replaced. The address already shown, asked again, is told to the view (same) */
      const a = tgt?.closest('a[href]');
      if (!(a instanceof HTMLAnchorElement) || a.target === '_blank' || a.classList.contains('crumb')) return;
      const address = addressOf(a.getAttribute('href'));
      if (address == null) return;
      const rt = parse(address);
      const q = m.read(rt.path, { term: rt.q.get('term'), at: rt.q.get('at') });
      if (!q || (q.sec || null) !== (v.sec ? v.sec.id : null)) return;
      e.preventDefault();
      go(address, canonical(address) === here() ? { from: a } : { replace: true, from: a });
    };
    r.addEventListener('click', click);
    /* arrows walk the rules of a list */
    const keys = (e: KeyboardEvent): void => {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      const tg = e.target instanceof Element ? e.target.closest<HTMLElement>('.rules-nm a') : null;
      if (!tg) return;
      const all = $$('.rules-nm h2 a', main.current);
      const n = all[all.indexOf(tg) + (e.key === 'ArrowDown' ? 1 : -1)];
      if (n) {
        e.preventDefault();
        n.focus();
      }
    };
    r.addEventListener('keydown', keys);
    return () => {
      settle();
      for (const t of TOUCH) removeEventListener(t, touch, true);
      r.removeEventListener('pointerdown', actOn, true);
      r.removeEventListener('click', actOn, true);
      r.removeEventListener('keydown', actKey, true);
      r.removeEventListener('click', click);
      r.removeEventListener('keydown', keys);
    };
  }, []);

  useKeys({
    // biome-ignore lint/correctness/noComponentHookFactories: a key's name, not a component
    Escape: () => {
      if (v.term) {
        const d = $('.rules-def', main.current);
        const from = d ? defFrom.get(d) : null;
        go(addr(), { replace: true });
        if (from?.isConnected && from instanceof HTMLElement) from.focus({ preventScroll: true });
        return undefined;
      }
      back();
      return undefined;
    },
  });

  return (
    <div className="page rules" data-sec={sec ? sec.id : 'index'} ref={root}>
      <div className={cols.length ? 'rules-band has-cols' : 'rules-band'} ref={band}>
        <div className="rules-row" ref={row}>
          <Crumb to="/rules">Rules</Crumb>
          <nav className="rules-secs" aria-label="Chapters of the rules" ref={nav}>
            {m.ROW.map((s) => (
              <A
                key={s.id}
                className="d"
                data-s={s.id}
                href={m.secHref(s)}
                aria-current={sec && s.id === sec.id ? 'page' : undefined}
                data-line={s.id === lineAt ? '' : undefined}
              >
                {s.title}
              </A>
            ))}
            <i className="rules-secs-on" aria-hidden="true" ref={line} />
          </nav>
        </div>
        <div className="rules-heads" role="group" aria-label="Provers" hidden={!cols.length}>
          {cols.map((s, i) => (
            <span key={s.id} className={`rules-col ${vars({ '--m': m.ink(s) })}`} data-col={i}>
              <span className="rules-plate">
                <ProverCard system={s} size="plate" />
              </span>
            </span>
          ))}
        </div>
      </div>
      <div className="rules-main" ref={main}>
        {sec ? (
          <SectionBody m={m} sec={sec} open={open} at={sec.flat ? item : null} atTerm={termAt} />
        ) : (
          <Index m={m} />
        )}
      </div>
    </div>
  );
}

/* ================= Autoresearch: a page beside the board, not a rule ================= */
export function Autoresearch() {
  const { words: w } = autoApi.useLoaderData();
  const { board, view } = rootApi.useLoaderData();
  const a = model(board, view, w).autoresearch();
  const root = useRef<HTMLDivElement>(null);
  const main = useRef<HTMLDivElement>(null);
  const close = (): Element | null => {
    const d = $('.rules-def', main.current);
    if (!d) return null;
    const f = defFrom.get(d) ?? null;
    d.remove();
    f?.setAttribute('aria-expanded', 'false');
    return f;
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, on mount
  useEffect(() => {
    const r = root.current;
    if (!r) return;
    const m = model(board, view, w);
    const click = (e: MouseEvent): void => {
      const t = e.target instanceof Element ? e.target.closest<HTMLElement>('a.term[data-term]') : null;
      if (!t || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      e.stopPropagation();
      if (close() === t) return;
      const tm = m.findTerm(t.dataset.term);
      if (!tm) return;
      const d = elOf(m.defHTML(tm));
      if (!d) return;
      defFrom.set(d, t);
      t.setAttribute('aria-expanded', 'true');
      defPut(t, d);
      $('.rules-defx', d)?.addEventListener('click', () => {
        close();
        t.focus({ preventScroll: true });
      });
      defIn(d);
      scrollTo(d, true, { block: 'nearest' });
    };
    r.addEventListener('click', click);
    if (frame().how.kind !== 'first')
      reveal($$('.rules-main > .crumb, .rules-head > *, .rules-mock, .rules-item', main.current), {
        stagger: 24,
        y: 8,
      });
    return () => r.removeEventListener('click', click);
  }, []);
  useKeys({
    // biome-ignore lint/correctness/noComponentHookFactories: a key's name, not a component
    Escape: () => {
      const f = close();
      if (f instanceof HTMLElement) {
        f.focus({ preventScroll: true });
        return undefined;
      }
      back();
      return undefined;
    },
  });
  return (
    <div className="page rules" data-sec="autoresearch" ref={root}>
      <div className="rules-main" ref={main}>
        <Crumb to="/">Provers</Crumb>
        <header className="rules-head is-auto">
          <h1 className="h1" data-autofocus="" tabIndex={-1}>
            {a.title}
          </h1>
          <p className="rules-headside">
            <span className="tag">{a.soon}</span>
          </p>
          <div className="rules-lead">
            <p className="prose" dangerouslySetInnerHTML={html(a.lead)} />
          </div>
        </header>
        <figure className="rules-mock sheet" role="group" aria-label={a.label} dangerouslySetInnerHTML={html(a.mock)} />
        <div className="rules-list">
          {a.parts.map((p) => (
            <section key={p.id} className="rules-item is-flat" data-item={p.id}>
              <div className="rules-nm">
                <h2 className="h3">{p.name}</h2>
              </div>
              <div className="rules-rest">
                <Pieces rest={p.rest} />
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
