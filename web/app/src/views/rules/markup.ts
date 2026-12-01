/* The site's text as the rules draw it: its retired words changed, each of its links (data-t, data-to) leading
   somewhere here, and the names it holds unlinked made links: a prover, a model, a system not run, a check, a
   criterion, a figure, a term of the glossary. The only module of the rules that writes markup; what it writes is
   SafeHtml. */
import { href, slug } from '../../app/addr';
import type { Board } from '../../app/board';
import { url } from '../../app/nav';
import { retireHtml, words } from '../../app/words';
import { shortModel } from '../../card/model';
import type { SafeHtml } from '../../lib/safe-html';
import type { Reference } from './reference';
import { esc, first, plain, plainHalf } from './text';

/* a small card a text names */
export type CardRef = { kind: 'prover' | 'model' | 'notrun'; id: string };

/* a text drawn: its markup, and the terms it links that open in place (a.term[data-term]) */
export type Text = { html: SafeHtml; terms: readonly string[] };

/* self: the id of what the text is about (never linked to itself); seen: the terms linked so far in the item (a term
   is linked once an item); auto: false leaves unlinked names alone */
export type Ctx = { self: string | null; seen: Set<string>; auto: boolean };
export const ctxOf = (self: string | null = null, auto = true): Ctx => ({ self, seen: new Set(), auto });

/* where a link of the site's text leads: a term opens in place, anything else is a link */
export type Target = { t: 'term'; id: string; href: string } | { t: 'link'; href: string };

export type Markup = {
  rich(h: string | null | undefined, ctx: Ctx): Text;
  /* the text of markup with its words changed and its tags taken off (its entities stay: it is markup still): all of
     it, its first sentence, or what the first sentence of a formula's row means */
  bare(h: string | null | undefined, cut: 'all' | 'first' | 'half'): SafeHtml;
  /* the data's markup as it stands, its words changed */
  markup(h: string): SafeHtml;
  target(t: string, to: string): Target;
  /* the cards a text names (provers, models, systems not run), in the order it names them */
  namedIn(h: string): CardRef[];
};

const escRe = (n: string): string => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const reOf = (n: string, flags = ''): RegExp => new RegExp(`(^|[^A-Za-z0-9-])(${escRe(n)})(?![A-Za-z0-9])`, flags);

/* glossary terms that are safe to find in running text: more than one word, or a word that means one thing */
const ONE_WORD = [
  'Soundness',
  'Completeness',
  'Commitment',
  'Quantization',
  'Harness',
  'Adapter',
  'Sumcheck',
  'Witness',
  'Lean',
  'Fiat-Shamir',
  'FRI',
  'AIR',
];
const NO_TERM = [
  'Not decided',
  'Not met',
  'Not stated',
  'Next step',
  'Read as',
  'Number format',
  'Shown above',
  'Missing for Met',
  'Not decided (check)',
  'Passed (check)',
  'Failed (check)',
  'Met, Mostly met, Partly met',
  'Cost vs serving',
  'Proving vs serving',
  'Fidelity figure',
  'Trust assumptions',
  'Formally verified',
  'Glyph',
];
/* a figure's term never links its own rule */
const SELF_OF: Readonly<Record<string, string>> = { 'cost-vs-serving': 'multiple', 'proving-vs-serving': 'proving' };
/* the letter m of a formula, where the text names the session's multiple */
const M_RE = /\b(session|steady multiple|Steady GPU time) m\b/;

type Named = { n: string; kind: CardRef['kind']; id: string; href: string };
type Pat =
  | { t: 'card'; re: RegExp; n: string; key: string; href: string }
  | { t: 'ref'; re: RegExp; n: string; key: string; self: string; href: string }
  | { t: 'term'; re: RegExp; n: string; key: string; term: string };

export function markup(B: Board, ref: Reference): Markup {
  const IP = B.ip;
  const T = ref.terms;

  const named: Named[] = [];
  for (const s of B.systems) named.push({ n: s.name, kind: 'prover', id: s.id, href: href(['p', s.id]) });
  for (const r of B.rungs) {
    named.push({ n: r.model, kind: 'model', id: r.id, href: href(['m', r.id]) });
    if (shortModel(r.model) !== r.model)
      named.push({ n: shortModel(r.model), kind: 'model', id: r.id, href: href(['m', r.id]) });
  }
  for (const n of IP.not_run)
    named.push({ n: n.name, kind: 'notrun', id: n.id, href: href(['not-run', slug(n.reason)]) });

  const refs: Array<{ n: string; self: string; href: string }> = [];
  for (const [id, n] of Object.entries(IP.check_names)) {
    refs.push({ n: `${n} check`, self: id, href: href(['rules', 'checks', id]) });
    if (/ /.test(n)) refs.push({ n, self: id, href: href(['rules', 'checks', id]) });
  }
  for (const [id, n] of Object.entries(IP.criteria_names))
    refs.push({ n: n === 'Fidelity' ? 'Fidelity criterion' : n, self: id, href: href(['rules', 'criteria', id]) });
  refs.push(
    { n: 'Fidelity figure', self: 'fidelity-figure', href: href(['rules', 'figures', 'fidelity-figure']) },
    { n: 'Cost vs serving', self: 'multiple', href: href(['rules', 'figures', 'multiple']) },
    { n: 'Proving vs serving', self: 'proving', href: href(['rules', 'figures', 'proving']) },
  );
  const auto = T.list.filter(
    (t) =>
      !NO_TERM.includes(t.name) &&
      !/ check$/.test(t.name) &&
      (/[ -]/.test(t.name) || ONE_WORD.includes(t.name)) &&
      t.name.length < 34,
  );
  const pats: Pat[] = [
    ...named.map((x): Pat => ({ t: 'card', re: reOf(x.n), n: x.n, key: `${x.kind}:${x.id}`, href: x.href })),
    ...refs.map((x): Pat => ({ t: 'ref', re: reOf(x.n), n: x.n, key: `r:${x.self}`, self: x.self, href: x.href })),
    ...auto.map((x): Pat => ({ t: 'term', re: reOf(x.name, 'i'), n: x.name, key: `t:${x.id}`, term: x.id })),
  ].sort((a, b) => b.n.length - a.n.length);
  const hasM = ref.letter('m') != null;

  const termA = (id: string, to: string, word: string): string =>
    `<a class="term" data-term="${esc(id)}" href="${url(to)}">${word}</a>`;

  function target(t: string, to: string): Target {
    if (t === 'term') {
      const tm = T.find(to);
      return tm ? { t: 'term', id: tm.id, href: href(['glossary', tm.id]) } : { t: 'link', href: href(['glossary']) };
    }
    switch (t) {
      case 'rule':
        return { t: 'link', href: ref.anchor(to) ?? href(['rules']) };
      case 'compare':
        return { t: 'link', href: href(['rules', 'compare', to]) };
      case 'about':
        return { t: 'link', href: ref.aboutAnchor(to) ?? href(['about']) };
      case 'read':
        return { t: 'link', href: href(['learn', 'read', to.split('#')[0]]) };
      case 'prover':
        return { t: 'link', href: href(['p', to]) };
      case 'model':
        return { t: 'link', href: href(['m', to]) };
      case 'learn':
        return { t: 'link', href: href(['learn']) };
      case 'auto':
        return { t: 'link', href: href(['autoresearch']) };
      default:
        return { t: 'link', href: '/' };
    }
  }
  /* a link of the site's text, as it opens here; the terms it opens are noted */
  function linkTag(attrs: string, terms: string[]): string {
    const t = /data-t="([^"]*)"/.exec(attrs)?.[1];
    const to = (/data-to="([^"]*)"/.exec(attrs)?.[1] ?? '').replace(/&amp;/g, '&');
    if (t === 'ext') {
      const hr = /href="([^"]*)"/.exec(attrs)?.[1] ?? '';
      return `<a class="ext" href="${hr}" target="_blank" rel="noopener noreferrer">`;
    }
    const g = target(t ?? '', to);
    if (g.t === 'term') {
      terms.push(g.id);
      return `<a class="term" data-term="${esc(g.id)}" href="${url(g.href)}">`;
    }
    return `<a class="lnk" href="${url(g.href)}">`;
  }
  /* a link of the site's text that names a page by its old name ("the checks page") is named after what it opens */
  const renamed = (h: string): string =>
    h
      .replace(
        /Each petal(?:'|&#x27;)s exact criteria live on the (?=<a data-t="rule")/g,
        "Each criterion's exact rules are under ",
      )
      .replace(/(<a data-t="rule" data-to="([^"]*)">)(?:the )?checks page(?=<\/a>)/g, (m, a: string, to: string) => {
        const n = ref.nameAt(to);
        return n ? a + esc(n) : m;
      });
  /* a grade the text names, as the cards print it */
  const gradeTag = (name: string): string =>
    `<span class="mark"><i class="cell ${GRADE_INK[name] ?? 'is-hollow'}" aria-hidden="true"></i><b>${esc(name)}</b></span>`;

  function rich(h: string | null | undefined, ctx: Ctx): Text {
    const local = new Set<string>();
    const keep: string[] = [];
    const terms: string[] = [];
    const hold = (html: string): string => {
      keep.push(html);
      return `${keep.length - 1}`;
    };
    let inA = 0;
    const drawText = (part: string): string => {
      let t = words(part);
      if (inA || !ctx.auto) return t;
      for (const p of pats) {
        if (p.t === 'ref' && (p.self === ctx.self || p.self === SELF_OF[ctx.self ?? ''])) continue;
        if (p.t === 'term' ? ctx.seen.has(p.key) || ctx.self === p.term : local.has(p.key)) continue;
        const m = p.re.exec(t);
        if (!m) continue;
        const at = m.index + (m[1] ?? '').length;
        const word = m[2] ?? '';
        let a: string;
        if (p.t === 'term') {
          a = termA(p.term, href(['glossary', p.term]), word);
          terms.push(p.term);
          ctx.seen.add(p.key);
        } else {
          a = `<a class="rules-ref" href="${url(p.href)}">${word}</a>`;
          local.add(p.key);
        }
        t = t.slice(0, at) + hold(a) + t.slice(at + word.length);
      }
      if (hasM && ctx.self !== 'multiple' && !ctx.seen.has('l:m') && M_RE.test(t)) {
        ctx.seen.add('l:m');
        terms.push('m');
        t = t.replace(
          M_RE,
          (_all, w: string) => `${w} ${hold(termA('m', href(['rules', 'figures', 'multiple']), 'm'))}`,
        );
      }
      return t;
    };
    const drawTag = (part: string): string => {
      if (/^<a\b/.test(part)) {
        inA++;
        return linkTag(part, terms);
      }
      if (part === '</a>') {
        inA = Math.max(0, inA - 1);
        return part;
      }
      const g = /^<span data-grade="([^"]*)">/.exec(part);
      return g ? `${gradeTag(g[1] ?? '')}<span class="rules-gsp">` : part;
    };
    const out = renamed(h ?? '')
      .replace(/&#x27;/g, "'")
      .split(/(<[^>]+>)/)
      .map((part) => (part[0] === '<' ? drawTag(part) : drawText(part)))
      .join('')
      .replace(/(\d+)/g, (_m, i: string) => keep[Number(i)] ?? '');
    return { html: retireHtml(out), terms };
  }

  function bare(h: string | null | undefined, cut: 'all' | 'first' | 'half'): SafeHtml {
    const t = plain(rich((h ?? '').replace(/<span data-grade="[^"]*"><\/span>/g, ''), ctxOf(null, false)).html);
    if (cut === 'all') return retireHtml(t);
    return retireHtml(cut === 'first' ? first(t) : plainHalf(first(t)));
  }

  function namedIn(h: string): CardRef[] {
    const t = plain(h);
    const out: Array<CardRef & { at: number }> = [];
    const got = new Set<string>();
    for (const x of named) {
      if (got.has(x.kind + x.id)) continue;
      const m = reOf(x.n).exec(t);
      if (m) {
        got.add(x.kind + x.id);
        out.push({ kind: x.kind, id: x.id, at: m.index });
      }
    }
    return out.sort((a, b) => a.at - b.at).map(({ kind, id }) => ({ kind, id }));
  }

  return { rich, bare, markup: retireHtml, target, namedIn };
}

/* a grade's ink, as the cards print it */
export const GRADE_INK: Readonly<Record<string, string>> = {
  Met: 'is-green',
  'Mostly met': 'is-amber',
  'Partly met': 'is-amber is-lower',
  'Not met': 'is-red',
  Failed: 'is-red',
  'Not stated': 'is-red is-open',
  'Not decided': 'is-hollow',
};
