/* The site's words as Learn prints them: the glossary and the articles read from the view (view.learn), their marks
   read as nodes (rich.ts), a link of the site's pages turned into an address of the app, sentences picked from a text.
   Pure: one set of texts a view. */
import { href, notRun, prover, rule, slug, term as termAddr } from '../../app/addr';
import type { Board } from '../../app/board';
import type { View } from '../../data/view';
import { retire } from './def';
import { type Rich, rich, textOf } from './marks';

export const cap = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

export type Page = View['learn']['tracks'][number]['pages'][number] & { track: string };
export type Gloss = { name: string; text: string };
/* which sentences of a text: the first n, or each by its place or by how it starts */
export type Which = number | readonly (number | string)[];

export type Texts = {
  PAGES: readonly Page[];
  GLOSS: ReadonlyMap<string, Gloss>;
  page(slug: string): Page | null;
  /* a link of the site's pages, as an address of the app */
  route(href: string): string | null;
  inline(t: string): Rich;
  sents(t: string | null | undefined): string[];
  pick(t: string | null | undefined, which?: Which | null): string;
  /* the site's text, retired words changed, its sentences picked, its marks read */
  words(t: string | null | undefined, which?: Which | null): Rich;
  clip(t: string, at: string): string;
  /* a term of the glossary and its definition: the term opens its entry */
  gdef(name: string, which?: Which): Rich;
  /* a term alone: it opens its entry */
  term(name: string): Rich;
  gtext(name: string): string;
  art(slug: string, opening: string): Rich;
  STATEMENT: string;
};

const made = new WeakMap<View, Texts>();

/* the sentences of a text: a sentence ends at . ? or ! before a capital, a quote or a bracket */
export const sents = (t: string | null | undefined): string[] =>
  String(t ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .split(/(?<=[.?!])\s+(?=[A-Z"“([])/);

export function pick(t: string | null | undefined, which?: Which | null): string {
  const s = sents(t);
  if (which == null) return s.join(' ');
  if (typeof which === 'number') return s.slice(0, which).join(' ');
  return which
    .map((i) => (typeof i === 'string' ? s.find((x) => x.startsWith(i)) : s[i]))
    .filter((x): x is string => !!x)
    .join(' ');
}

/* the text up to a phrase, ended as a sentence */
export function clip(t: string, at: string): string {
  const i = t.indexOf(at);
  return i < 0 ? t : `${t.slice(0, i).replace(/[,;:]$/, '')}.`;
}

const reEsc = (t: string): string => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function texts(b: Board, view: View): Texts {
  const was = made.get(view);
  if (was) return was;
  const L = view.learn;
  const IP = b.ip;
  const PAGES: Page[] = L.tracks.flatMap((t) => t.pages.map((p) => ({ ...p, track: t.name })));
  const page = (s: string): Page | null => PAGES.find((p) => p.slug === s) ?? null;
  const GLOSS = new Map<string, Gloss>(
    String(L.glossary.text ?? '')
      .split(/^### /m)
      .slice(1)
      .map((blk): [string, Gloss] => {
        const i = blk.indexOf('\n');
        const name = blk.slice(0, i).trim();
        return [name.toLowerCase(), { name, text: blk.slice(i).trim() }];
      }),
  );

  function checksRoute(at: string | undefined): string {
    if (!at) return rule('checks');
    if (Object.hasOwn(IP.check_names, at)) return rule('checks', at);
    if (Object.hasOwn(IP.criteria_names, at)) return rule('criteria', at);
    if (/^(multiple|rate|cost|check-time|proof-size|fidelity-figure|kl)$/.test(at)) return rule('figures', at);
    if (/^(order|unranked)$/.test(at)) return rule('order');
    if (/^(glyph|reading)$/.test(at)) return rule('criteria');
    if (/^(not-run|nr-)/.test(at)) return notRun();
    return rule('checks');
  }
  function route(h: string): string | null {
    const m = /^\/([a-z0-9.-]*)(?:#(.+))?$/.exec(h);
    if (!m) return null;
    const pg = m[1] ?? '';
    const at = m[2];
    if (pg === '') return href('');
    if (pg === 'checks') return checksRoute(at);
    if (pg === 'mandate') return href('about');
    if (pg === 'glossary') return termAddr(at);
    if (pg === 'autoresearch') return href('autoresearch');
    if (page(pg)) return href(['learn', 'read', pg]);
    if (b.system(pg)) return prover(pg, at === 'glyph' ? 'criteria' : at);
    return null;
  }
  const inline = (t: string): Rich => rich(t, route);
  const words: Texts['words'] = (t, which) => inline(retire(pick(t, which)));
  function gdef(name: string, which?: Which): Rich {
    const g = GLOSS.get(String(name).toLowerCase());
    if (!g) return [];
    const h = words(g.text, which ?? 1);
    const first = h[0];
    const m =
      first?.k === 'text'
        ? new RegExp(`^((?:An?|The) )?(${reEsc(retire(g.name))})(?![\\w-])`, 'i').exec(first.t)
        : null;
    if (!m || first?.k !== 'text')
      return [{ k: 'defined', key: 'g', name: g.name, kids: textOf(g.name) }, ...textOf(' ', 's'), ...h];
    const rest = first.t.slice(m[0].length);
    return [
      ...textOf(m[1] ?? '', 'a'),
      { k: 'defined', key: 'g', name: g.name, kids: textOf(m[2] ?? '') },
      ...textOf(rest, 'z'),
      ...h.slice(1),
    ];
  }
  const term = (name: string): Rich => {
    const g = GLOSS.get(String(name).toLowerCase());
    return g ? [{ k: 'term', key: g.name, name: g.name, kids: textOf(retire(g.name)) }] : [];
  };
  const gtext = (name: string): string => GLOSS.get(String(name).toLowerCase())?.text ?? '';
  const art = (s: string, opening: string): Rich => {
    const p = page(s);
    return p ? words(p.text.replace(/^:::.*$/gm, ' '), [opening]) : [];
  };
  const st = /\*([^*]+)\*/.exec(gtext('Statement'));
  const STATEMENT = st?.[1] ? `${cap(st[1].trim())}.` : '';
  const out: Texts = {
    PAGES,
    GLOSS,
    page,
    route,
    inline,
    sents,
    pick,
    words,
    clip,
    gdef,
    term,
    gtext,
    art,
    STATEMENT,
  };
  made.set(view, out);
  return out;
}

/* the id of an article's section, from its heading */
export const sid = (t: string): string => `learn-${slug(t)}`;
