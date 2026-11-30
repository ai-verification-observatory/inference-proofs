/* Every address of the cards, by kind: what the parity gate loads, crawls against and photographs.

   The list is derived from two sources:
     the data   the board's provers, models and systems not run (ip), the articles (view), the rules, the glossary
                (rules), read from app/data/*.json (the rewrite's form) or app/data/*.js (window.X = {...};)
     the views  what each view accepts, written once here: the sections of a prover's page and what opens in them, the
                steps of Learn, the orders of the home, the measures of the axes (js/*.js App.view match and canon)

   Every address is written in its canonical form (the form the app shows once it has drawn the screen). REWRITES lists
   addresses the app accepts and writes another way, with the address each one becomes.

   TITLES (e2e/titles.ts) holds the document title of every address, read once from the current app
   (CARDS_TARGET=old CARDS_RECORD=1 npx playwright test --config app/playwright.config.ts record --project chromium). */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { oldTree, WEB } from './site';
import { TITLES } from './titles';

/* ---------------- the data ---------------- */

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);
const rec = (v: unknown, what: string): Rec => {
  if (!isRec(v)) throw new Error(`data: ${what} is not an object`);
  return v;
};
const arr = (v: unknown, what: string): unknown[] => {
  if (!Array.isArray(v)) throw new Error(`data: ${what} is not a list`);
  return v;
};
const str = (v: unknown, what: string): string => {
  if (typeof v !== 'string') throw new Error(`data: ${what} is not a string`);
  return v;
};
const opt = (v: unknown): string | null => (typeof v === 'string' ? v : null);

/* one data file, as the object it holds: data/<name>.json, else data/<name>.js (window.X = {...};), in the working tree,
   else in the current app's tree */
export function readData(name: string): Rec {
  const dirs = [path.join(WEB, 'app', 'data'), path.join(WEB, 'app', 'dist', 'data')];
  for (const dir of dirs) {
    const json = path.join(dir, `${name}.json`);
    if (existsSync(json)) return rec(JSON.parse(readFileSync(json, 'utf8')), name);
  }
  for (const dir of [...dirs, path.join(oldTree(), 'app', 'data')]) {
    const js = path.join(dir, `${name}.js`);
    if (existsSync(js)) {
      const text = readFileSync(js, 'utf8')
        .replace(/^\s*window\.\w+\s*=\s*/, '')
        .replace(/;\s*$/, '');
      return rec(JSON.parse(text), name);
    }
  }
  throw new Error(`no data file for ${name}`);
}

/* App.slug: 'Verify without weights' -> 'verify-without-weights' */
export const slug = (t: string): string =>
  t
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9.]+/g, '-')
    .replace(/^-+|-+$/g, '');

export interface Prover {
  id: string;
  name: string;
  model: string;
  criteria: string[];
}
export interface Board {
  models: { id: string; name: string; provers: string[] }[];
  provers: Prover[];
  notRun: { id: string; name: string; reason: string }[];
  articles: string[];
  rules: Record<string, string[]>;
  about: string[];
  terms: string[];
  letters: string[];
}

function readBoard(): Board {
  const ip = readData('ip'),
    view = readData('view'),
    rules = readData('rules');
  const models: Board['models'] = [],
    provers: Prover[] = [];
  for (const r of arr(ip.rungs, 'ip.rungs').map((x) => rec(x, 'rung'))) {
    const id = str(r.id, 'rung.id');
    const list = arr(r.systems, 'rung.systems').map((x) => rec(x, 'system'));
    models.push({ id, name: str(r.model, 'rung.model'), provers: list.map((s) => str(s.id, 'system.id')) });
    for (const s of list)
      provers.push({
        id: str(s.id, 'system.id'),
        name: str(s.name, 'system.name'),
        model: id,
        criteria: arr(s.criteria, 'system.criteria').map((c) => str(rec(c, 'criterion').name, 'criterion.name')),
      });
  }
  const notRun = arr(ip.not_run, 'ip.not_run')
    .map((x) => rec(x, 'not run'))
    .map((n) => ({ id: str(n.id, 'id'), name: str(n.name, 'name'), reason: str(n.reason, 'reason') }));
  const learn = rec(view.learn, 'view.learn');
  const articles = arr(learn.tracks, 'tracks').flatMap((t) =>
    arr(rec(t, 'track').pages, 'pages').map((p) => str(rec(p, 'page').slug, 'slug')),
  );

  /* the chapters of the rules and their items, as js/rules.js names them (SECS) */
  const checks = rec(rules.checks, 'rules.checks');
  const sec = (id: string): Rec => {
    const s = arr(checks.sections, 'sections')
      .map((x) => rec(x, 'section'))
      .find((x) => x.id === id);
    if (!s) throw new Error(`rules: no section ${id}`);
    return s;
  };
  const ids = (list: unknown, what: string): Rec[] =>
    list === undefined ? [] : arr(list, what).map((x) => rec(x, what));
  const noGlyph = (t: string): string => t.replace(/glyph/g, 'criteria');
  const ck = sec('checks');
  const items: Record<string, string[]> = {
    checks: [
      ...ids(ck.entries, 'entries').map((e) => str(e.id, 'entry.id')),
      ...ids(ck.lead, 'lead')
        .map((l) => opt(l.id))
        .filter((x): x is string => x !== null && x !== 'passed'),
      str(rec(ck.table, 'table').id, 'table.id'),
    ],
    figures: ids(sec('figures').entries, 'entries').map((e) => str(e.id, 'entry.id')),
    order: ids(sec('order').rows, 'rows').map((r) => noGlyph(opt(r.id) ?? slug(str(r.k, 'row.k')))),
    criteria: ids(sec('glyph').entries, 'entries').map((e) => opt(e.id) ?? 'why-low'),
    'not-run': ids(sec('not-run').entries, 'entries').map((e) => str(e.id, 'entry.id').replace(/^nr-/, '')),
    compare: ids(rec(rules.method, 'method').parts, 'parts').map((p) => noGlyph(str(p.id, 'part.id'))),
  };
  for (const id of ['proving', 'multiple', 'one-time']) if (!items.figures?.includes(id)) items.figures?.push(id);
  const about = ids(rec(rules.mandate, 'mandate').sections, 'sections').map((s) => str(s.id, 'section.id'));
  const glossary = ids(rec(rules.glossary, 'glossary').terms, 'terms');
  const terms = glossary.map((t) => str(t.id, 'term.id'));
  /* the letters of the glossary: the first letter of each term's name, without "The" */
  const letters = [
    ...new Set(
      glossary.map((t) =>
        str(t.name, 'term.name')
          .replace(/<[^>]+>/g, '')
          .replace(/^The /, '')
          .charAt(0)
          .toUpperCase(),
      ),
    ),
  ].sort();
  return { models, provers, notRun, articles, rules: items, about, terms, letters };
}

export const BOARD = readBoard();

/* ---------------- what the views accept ---------------- */

/* js/provers.js: the orders of the home (ORDER), the measures of the axes (XS, YS) */
export const ORDERS = ['size', 'verify'] as const;
export const XS = ['size', 'proving', 'proof', 'verify', 'fidelity'] as const;
export const YS = ['proving', 'proof', 'verify', 'fidelity'] as const;
/* js/prover.js: the sections of a prover's page (SECTIONS) and what opens in each (ITEMS; a criterion by its slug) */
export const SECTIONS = ['criteria', 'statement', 'checks', 'cost', 'fidelity', 'sessions'] as const;
export const ITEMS: Record<string, string[]> = {
  statement: ['claim-card'],
  checks: ['records'],
  cost: ['hardware'],
  fidelity: ['copies'],
};
/* js/learn.js: the steps, in order (STEPS); the steps of a check or a criterion open their rule (?open=rule); the side of
   the card each step prints (sideAt) */
export const STEPS = [
  'request',
  'serving',
  'statement',
  'proving',
  'two-sides',
  'writing',
  'one-time-work',
  'proof-size',
  'checking',
  'fidelity',
  'run-check',
  'model-check',
  'prompt-check',
  'reply-check',
  'verify-check',
  'fidelity-check',
  'standing',
  'criteria',
  'integrity',
  'confidentiality',
  'fidelity-criterion',
  'formally-verified',
  'trust-assumptions',
  'models',
  'card',
] as const;
export const RULE_STEPS = [
  'run-check',
  'model-check',
  'prompt-check',
  'reply-check',
  'verify-check',
  'fidelity-check',
  'integrity',
  'confidentiality',
  'fidelity-criterion',
  'formally-verified',
  'trust-assumptions',
] as const;
const BACK_STEPS = new Set(['writing', 'one-time-work', ...RULE_STEPS.slice(0, 6)]);
/* js/rules.js: the chapters of the rules, in the order of the row (ROW) */
export const CHAPTERS = ['checks', 'figures', 'order', 'criteria', 'not-run', 'compare'] as const;

/* ---------------- the list ---------------- */

export type Kind =
  | 'home'
  | 'home-order'
  | 'home-open'
  | 'axes'
  | 'side-empty'
  | 'side-one'
  | 'side-two'
  | 'side-back'
  | 'not-run'
  | 'not-run-reason'
  | 'not-run-card'
  | 'model'
  | 'prover'
  | 'prover-back'
  | 'prover-section'
  | 'prover-item'
  | 'learn-hub'
  | 'learn-step'
  | 'learn-step-prover'
  | 'learn-step-open'
  | 'learn-step-side'
  | 'article'
  | 'article-from'
  | 'rules'
  | 'rules-section'
  | 'rules-item'
  | 'rules-term'
  | 'about'
  | 'about-part'
  | 'glossary'
  | 'glossary-letter'
  | 'glossary-term'
  | 'autoresearch'
  | 'lost';

export interface Address {
  kind: Kind;
  address: string;
  title: string;
}

const q = (params: Record<string, string | null>): string => {
  const s = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => e[1] !== null)).toString();
  return s ? `?${s}` : '';
};

function build(): [Kind, string][] {
  const B = BOARD,
    out: [Kind, string][] = [];
  const add = (kind: Kind, address: string): void => {
    out.push([kind, address]);
  };
  const [p1, p2] = B.provers;
  if (!p1 || !p2) throw new Error('the list is written for a board of two provers at least');
  const reasons = [...new Set(B.notRun.map((n) => slug(n.reason)))];

  add('home', '/');
  for (const o of ORDERS) add('home-order', `/${q({ order: o })}`);
  for (const m of B.models) add('home-open', `/${q({ open: m.id })}`);
  for (const y of YS) for (const x of XS) if (x !== y) add('axes', `/axes/${x}/${y}`);

  add('side-empty', '/side');
  for (const p of B.provers) {
    add('side-one', `/side/${p.id}`);
    add('side-one', `/side/-/${p.id}`);
  }
  for (const a of B.provers) for (const b of B.provers) if (a !== b) add('side-two', `/side/${a.id}/${b.id}`);
  add('side-back', '/side?back=1');
  add('side-back', `/side/${p1.id}?back=1`);
  add('side-back', `/side/${p1.id}/${p2.id}?back=1`);

  add('not-run', '/not-run');
  for (const r of reasons) add('not-run-reason', `/not-run/${r}`);
  for (const n of B.notRun) add('not-run-card', `/not-run/${slug(n.reason)}${q({ s: n.id })}`);

  for (const m of B.models) add('model', `/m/${m.id}`);

  for (const p of B.provers) {
    add('prover', `/p/${p.id}`);
    add('prover-back', `/p/${p.id}?back=1`);
    for (const s of SECTIONS) add('prover-section', `/p/${p.id}/${s}`);
    add('prover-item', `/p/${p.id}/criteria/scope`);
    for (const c of p.criteria)
      for (const end of ['', '-evidence', '-why']) add('prover-item', `/p/${p.id}/criteria/${slug(c)}${end}`);
    for (const [s, list] of Object.entries(ITEMS)) for (const i of list) add('prover-item', `/p/${p.id}/${s}/${i}`);
  }
  add('prover-back', `/p/${p1.id}/cost?back=1`);

  add('learn-hub', '/learn');
  for (const p of B.provers) add('learn-hub', `/learn${q({ prover: p.id })}`);
  add('learn-hub', '/learn?side=back');
  for (const s of STEPS) {
    add('learn-step', `/learn/${s}`);
    for (const p of B.provers) add('learn-step-prover', `/learn/${s}${q({ prover: p.id })}`);
    /* the card on the side the step does not print */
    add('learn-step-side', `/learn/${s}${q({ prover: p1.id, side: BACK_STEPS.has(s) ? 'front' : 'back' })}`);
  }
  for (const s of RULE_STEPS) add('learn-step-open', `/learn/${s}${q({ prover: p1.id, open: 'rule' })}`);
  for (const a of B.articles) add('article', `/learn/read/${a}`);
  add('article-from', '/learn/read/proof-of-inference?from=statement');
  for (const p of B.provers)
    add('article-from', `/learn/read/proof-of-inference${q({ from: 'statement', prover: p.id })}`);

  add('rules', '/rules');
  for (const c of CHAPTERS) {
    add('rules-section', `/rules/${c}`);
    for (const i of B.rules[c] ?? []) add('rules-item', `/rules/${c}/${i}`);
  }
  add('about', '/about');
  for (const a of B.about) add('about-part', `/about/${a}`);
  add('rules-term', '/about?term=pinned-commit');
  add('glossary', '/glossary');
  for (const l of B.letters) add('glossary-letter', `/glossary${q({ at: l })}`);
  for (const t of B.terms) add('glossary-term', `/glossary/${t}`);
  add('rules-term', '/glossary/adapter?term=harness');
  add('autoresearch', '/autoresearch');

  add('lost', '/nothing-here');
  add('lost', '/p/nobody');
  add('lost', '/m/nobody');
  add('lost', '/rules/nowhere');
  return out;
}

const titleOf = (address: string): string => {
  const t = TITLES[address];
  return t ?? '';
};
export const ADDRESSES: Address[] = build().map(([kind, address]) => ({ kind, address, title: titleOf(address) }));
export const ALL = new Set(ADDRESSES.map((a) => a.address));
export const byKind = (kind: Kind): Address[] => ADDRESSES.filter((a) => a.kind === kind);
export const KINDS: Kind[] = [...new Set(ADDRESSES.map((a) => a.kind))];

/* ---------------- addresses written another way ---------------- */

export interface Rewrite {
  why: string;
  from: string;
  to: string;
}
function rewrites(): Rewrite[] {
  const [p1, p2] = BOARD.provers;
  const n = BOARD.notRun[0];
  if (!p1 || !p2 || !n) throw new Error('the rewrites are written for two provers and a system not run');
  const P = p1.id,
    crit = slug(p1.criteria[0] ?? '');
  return [
    { why: 'an upper-case path', from: `/P/${p1.name}/COST`, to: `/p/${P}/cost` },
    { why: 'an upper-case path keeps its query', from: `/Learn/Request?prover=${P}`, to: `/learn/request?prover=${P}` },
    { why: 'an unknown order', from: '/?order=nope', to: '/' },
    { why: 'the default order', from: '/?order=board', to: '/' },
    { why: 'an unknown model to open', from: '/?open=nope', to: '/' },
    { why: 'an unknown query key', from: `/p/${P}?x=1`, to: `/p/${P}` },
    { why: 'the axes without measures', from: '/axes', to: '/axes/size/proving' },
    { why: 'the same measure on both axes', from: '/axes/proving/proving', to: '/axes/size/proving' },
    { why: 'unknown measures', from: '/axes/nope/nope', to: '/axes/size/proving' },
    { why: 'an unknown prover side by side', from: '/side/nobody', to: '/side' },
    { why: 'one prover twice side by side', from: `/side/${P}/${P}`, to: `/side/${P}` },
    { why: 'side by side, back not 1', from: '/side?back=2', to: '/side' },
    { why: 'an unknown reason', from: '/not-run/nope', to: '/not-run' },
    { why: 'a reason no system holds', from: '/not-run/not-yet-run', to: '/not-run' },
    {
      why: 'a card drawn without its reason',
      from: `/not-run${q({ s: n.id })}`,
      to: `/not-run/${slug(n.reason)}${q({ s: n.id })}`,
    },
    { why: 'an unknown card drawn', from: `/not-run/${slug(n.reason)}?s=nobody`, to: `/not-run/${slug(n.reason)}` },
    { why: 'an unknown section', from: `/p/${P}/nothing`, to: `/p/${P}` },
    { why: 'an unknown item', from: `/p/${P}/cost/nothing`, to: `/p/${P}/cost` },
    { why: 'an unknown criterion fold', from: `/p/${P}/criteria/${crit}-nope`, to: `/p/${P}/criteria` },
    { why: 'a step by number', from: '/learn/3', to: '/learn/statement' },
    { why: 'a step by another name', from: `/learn/proof?prover=${p2.id}`, to: `/learn/statement?prover=${p2.id}` },
    { why: 'an unknown step', from: '/learn/nope', to: '/learn' },
    { why: 'an unknown prover in Learn', from: '/learn/request?prover=nobody', to: '/learn/request' },
    {
      why: 'the side a step prints anyway',
      from: `/learn/request?prover=${P}&side=front`,
      to: `/learn/request?prover=${P}`,
    },
    { why: 'an unknown article', from: '/learn/read/nope', to: '/learn' },
    { why: 'an article from an unknown step', from: '/learn/read/method?from=nope', to: '/learn/read/method' },
    { why: 'a chapter by another name', from: '/rules/glyph', to: '/rules/criteria' },
    { why: 'who runs it under rules', from: '/rules/about', to: '/about' },
    { why: 'the glossary under rules', from: '/rules/glossary', to: '/glossary' },
    { why: 'an unknown rule', from: '/rules/checks/nope', to: '/rules/checks' },
    { why: 'a rule by its name', from: '/rules/checks/verify-without-weights', to: '/rules/checks/no_weight_file' },
    { why: 'an unknown part', from: '/about/nope', to: '/about' },
    { why: 'an unknown term', from: '/glossary/nope', to: '/glossary' },
    { why: 'a letter in lower case', from: '/glossary?at=a', to: '/glossary?at=A' },
    { why: 'a letter no term starts with', from: '/glossary?at=Y', to: '/glossary' },
    { why: 'an unknown term opened in place', from: '/rules/checks?term=nope', to: '/rules/checks' },
    { why: 'autoresearch with more path', from: '/autoresearch/more', to: '/autoresearch' },
  ];
}
export const REWRITES = rewrites();
