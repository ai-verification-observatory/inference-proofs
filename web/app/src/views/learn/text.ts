/* The site's words as Learn prints them (js/learn.js, "the site's words"): the glossary and the articles read from the
   view (view.learn), their inline marks ([[term]], [label](link), **strong**, `code`, 2^-128) turned into the app's
   markup, a link of the site's pages turned into an address of the app, sentences picked from a text. Every function
   returns markup as learn.js wrote it (a string), with the app's hrefs. */
import { href, notRun, prover, rule, slug, term as termAddr } from '../../app/addr';
import type { Board } from '../../app/board';
import { url } from '../../app/nav';
import type { View } from '../../data/view';
import { retire } from './def';

export const esc = (t: string | number | null | undefined): string =>
  String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);
export const cap = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
/* the href of an address of the app, escaped for an attribute */
export const ah = (address: string): string => esc(url(address));

export type Page = View['learn']['tracks'][number]['pages'][number] & { track: string };
export type Gloss = { name: string; text: string };

export type Texts = {
  PAGES: Page[];
  GLOSS: Map<string, Gloss>;
  page(slug: string): Page | null;
  /* a link of the site's pages, as an address of the app */
  route(href: string): string | null;
  inline(t: string): string;
  sents(t: string | null | undefined): string[];
  pick(t: string | null | undefined, which?: number | readonly (number | string)[] | null): string;
  /* the site's text, retired words changed, its sentences picked, its marks drawn */
  words(t: string | null | undefined, which?: number | readonly (number | string)[] | null): string;
  clip(t: string, at: string): string;
  /* a term of the glossary and its definition: the term opens its entry */
  gdef(name: string, which?: number | readonly (number | string)[]): string;
  /* a term alone: it opens its entry */
  term(name: string): string;
  gtext(name: string): string;
  art(slug: string, opening: string): string;
  STATEMENT: string;
};

const made = new WeakMap<View, Texts>();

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

  function route(h: string): string | null {
    const m = /^\/([a-z0-9.-]*)(?:#(.+))?$/.exec(h);
    if (!m) return null;
    const pg = m[1] ?? '';
    const at = m[2];
    if (pg === '') return href('');
    if (pg === 'checks') {
      if (!at) return rule('checks');
      if (Object.hasOwn(IP.check_names, at)) return rule('checks', at);
      if (Object.hasOwn(IP.criteria_names, at)) return rule('criteria', at);
      if (/^(multiple|rate|cost|check-time|proof-size|fidelity-figure|kl)$/.test(at)) return rule('figures', at);
      if (/^(order|unranked)$/.test(at)) return rule('order');
      if (/^(glyph|reading)$/.test(at)) return rule('criteria');
      if (/^(not-run|nr-)/.test(at)) return notRun();
      return rule('checks');
    }
    if (pg === 'mandate') return href('about');
    if (pg === 'glossary') return termAddr(at);
    if (pg === 'autoresearch') return href('autoresearch');
    if (page(pg)) return href(['learn', 'read', pg]);
    if (b.system(pg)) return prover(pg, at === 'glyph' ? 'criteria' : at);
    return null;
  }
  const termLink = (name: string, label: string): string => `<a class="term" href="${ah(termAddr(name))}">${label}</a>`;
  function inline(t: string): string {
    let h = esc(t);
    h = h
      .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, (_m, a: string, l: string) => termLink(a, l))
      .replace(/\[\[([^\]]+)\]\]/g, (_m, a: string) => termLink(a, a));
    h = h.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, label: string, to: string) => {
      if (/^https?:/.test(to)) return `<a class="lnk" href="${to}" target="_blank" rel="noopener">${label}</a>`;
      const r = route(to.replace(/&amp;/g, '&'));
      return r ? `<a class="lnk" href="${ah(r)}">${label}</a>` : label;
    });
    h = h
      .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
      .replace(/(^|[^*\w])\*([^*]+)\*(?=[^*\w]|$)/g, '$1<em>$2</em>')
      .replace(/`([^`]+)`/g, '<code>$1</code>');
    return h.replace(/(\b2|\/2)\^(-?\d+)/g, (_m, a: string, e: string) => `${a}<sup>${e.replace('-', '−')}</sup>`);
  }
  const sents = (t: string | null | undefined): string[] =>
    String(t ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .split(/(?<=[.?!])\s+(?=[A-Z"“([])/);
  const pick: Texts['pick'] = (t, which) => {
    const s = sents(t);
    const list =
      which == null
        ? s
        : typeof which === 'number'
          ? s.slice(0, which)
          : which
              .map((i) => (typeof i === 'string' ? s.find((x) => x.startsWith(i)) : s[i]))
              .filter((x): x is string => !!x);
    return list.join(' ');
  };
  const words: Texts['words'] = (t, which) => inline(retire(pick(t, which)));
  const clip = (t: string, at: string): string => {
    const i = String(t).indexOf(at);
    return i < 0
      ? String(t)
      : `${String(t)
          .slice(0, i)
          .replace(/[,;:]$/, '')}.`;
  };
  const reEsc = (t: string): string => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function gdef(name: string, which?: number | readonly (number | string)[]): string {
    const g = GLOSS.get(String(name).toLowerCase());
    if (!g) return '';
    const link = (t: string): string => `<a class="term learn-term" href="${ah(termAddr(g.name))}">${t}</a>`;
    const h = words(g.text, which ?? 1);
    const m = new RegExp(`^((?:An?|The) )?(${reEsc(esc(retire(g.name)))})(?![\\w-])`, 'i').exec(h);
    return m ? (m[1] ?? '') + link(m[2] ?? '') + h.slice(m[0].length) : `${link(esc(g.name))} ${h}`;
  }
  const term = (name: string): string => {
    const g = GLOSS.get(String(name).toLowerCase());
    return g ? `<a class="term" href="${ah(termAddr(g.name))}">${esc(retire(g.name))}</a>` : '';
  };
  const gtext = (name: string): string => GLOSS.get(String(name).toLowerCase())?.text ?? '';
  const art = (s: string, opening: string): string => {
    const p = page(s);
    return p ? words(p.text.replace(/^:::.*$/gm, ' '), [opening]) : '';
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

/* the address slug of a heading (App.slug) */
export const sid = (t: string): string => `learn-${slug(t)}`;
