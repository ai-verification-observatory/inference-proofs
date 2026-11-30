/* rules.js: Rules, Who runs it, the glossary, Autoresearch.
   Routes   #/rules                      the contents of the reference
            #/rules/<section>[/<item>]   checks, figures, order, criteria, not-run, compare; an item is one rule, opened
            #/about[/<part>]             who runs it, a place of its own: no row of chapters (#/rules/about is rewritten to it)
            #/glossary[/<term>]          the glossary (also #/rules/glossary); ?at=<letter> goes to a letter
            #/autoresearch               Autoresearch
            ?term=<id> on any of them    a term opened in place, under the paragraph that names it
   An item answers to the site's own anchor (model, no_weight_file, unforgeable, multiple, check-time) and to the slug of
   its name (verify-without-weights, integrity, cost-vs-serving, verify-time): App.rule('checks', check.id) and
   App.rule('criteria', criterion.id) land on the right rule.
   The words are the site's own, in data/rules.js (window.RULES, written by the site build from its pages). Retired words
   (glyph, petal, Level 1, rung, system page) are changed here, when the text is drawn. Every figure and every state
   is read from the board (App.board, IP, VIEW).
   One grid for the whole place: names, text at a measure, a margin. In a section of rules the margin says how the provers
   on the board stand on each rule: a column a prover while the board holds two at most, and an opened rule lists every
   prover, by model.
   History: a move to another chapter is one step; a move inside a chapter (a rule opened or closed, a part, a letter, a
   term) replaces the address. An address is written one way (canon). */
(function () {
  'use strict';
  const { esc, el, slug } = App;
  const IP = window.IP, R = window.RULES, V = window.VIEW || {}, F = Card.fmt;
  const val = o => (o && typeof o === 'object' && 'v' in o) ? o.v : o;
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const H = (...p) => '#/' + p.filter(x => x != null && x !== '').map(x => encodeURIComponent(x)).join('/');
  const plain = h => String(h || '').replace(/<[^>]+>/g, '');
  const first = t => { const m = /^([\s\S]*?[.?!])(?=\s|$)/.exec(t); return m ? m[1] : t; };
  const cap = t => t ? t[0].toUpperCase() + t.slice(1) : t;
  /* "a formula in letters the next rows define: what it means" says, closed, what it means; the opened rule prints the sentence whole */
  const plainHalf = t => { const m = /^[^:]*\b[bcm]\b[^:]*: (.+)$/.exec(t); return m ? cap(m[1]) : t; };
  const shortModel = m => String(m).split(' ').slice(0, 3).join(' ');
  const num = v => IP.sig(v);
  const xSVG = App.icon.close;                                  /* the cross that closes a term opened in place */

  /* ================= the words: retired ones are changed when drawn, the stored text is the site's ================= */
  /* the list is the frame's (App.words in core.js): Learn, a prover's page and the systems not run change the same words */
  const words = t => App.words(t);
  const shown = t => plain(words(String(t).replace(/&#x27;/g, "'")));           /* a name, as it is printed */

  /* ================= the board, read ================= */
  const systems = () => App.board.systems;                    /* by model, in the board's order */
  const cols = () => (systems().length <= 2 ? systems() : []);      /* the margin has room for two columns */
  const viewRow = s => { for (const r of (V.rungs || [])) for (const row of (r.rows || [])) if (row.system === s.id && r.id === s.rung) return row; return null; };
  const inked = (s, html) => `<span class="rules-tag" style="--m:${App.ink(s)}">${html}</span>`;

  /* ================= grades and states, drawn as on the card: a cell of ink and the word beside it ================= */
  const GRADE_INK = { 'Met': 'is-green', 'Mostly met': 'is-amber', 'Partly met': 'is-amber is-lower', 'Not met': 'is-red', 'Failed': 'is-red', 'Not stated': 'is-red is-open', 'Not decided': 'is-hollow' };
  const critInk = c => App.gradeInk(c);
  const cell = cls => App.cell(cls);
  const grade = (name, cls) => `<span class="mark">${cell(cls || GRADE_INK[name] || 'is-hollow')}<b>${esc(name)}</b></span>`;
  const CHECK = { held: ['Passed', 'is-green'], failed: ['Failed', 'is-red'], undecided: ['Not decided', 'is-hollow'] };
  const causeWords = c => c.cause === 'not run' ? 'not run yet' : c.cause || '';

  /* ================= the reference: the chapters, who runs it and the glossary, each a list of items ================= */
  const CK = Object.fromEntries(R.checks.sections.map(s => [s.id, s]));
  const TERM = Object.fromEntries(R.glossary.terms.map(t => [t.id, t]));
  R.glossary.terms.forEach(t => { t.dn = shown(t.name); t.key = t.dn.replace(/^The /, ''); });
  const TERMS = R.glossary.terms.slice().sort((a, b) => a.key.localeCompare(b.key, 'en', { sensitivity: 'base' }));
  const letters = () => [...new Set(TERMS.map(t => t.key[0].toUpperCase()))];
  const entry = (e, more) => Object.assign({ id: e.id || slug(e.name), name: e.name, sub: e.term || null, lead: e.lead || null, rows: e.rows || [] }, more);
  const fromTerm = (id, tid, more) => Object.assign({ id, name: TERM[tid].name, lead: null, rows: [{ k: '', h: TERM[tid].h }], also: [tid], term: tid }, more);
  /* the two multiples, as a card says them (js/card.js, the front and the back): each row of Figures says which sentence it rules */
  const ON_CARD = { proving: 'Proving one reply costs N× serving it', multiple: 'Writing a reply this prover’s way, then proving it, costs N× serving it' };
  /* a figure's row says which sentence of the card it rules */
  const FIG_MORE = {
    proving: { card: ON_CARD.proving, gloss: 'proving-vs-serving' },
    multiple: { card: ON_CARD.multiple, gloss: 'cost-vs-serving' },
    'one-time': { gloss: 'one-time-work' },
  };
  /* other names a rule is looked for by: never printed, the finder reads them */
  const FIG_FIND = { multiple: 'multiple writing then proving total', 'check-time': 'verify time time to check', 'fidelity-figure': 'same tokens', proving: 'proving cost proving multiple' };
  const figEntry = e => entry(e, Object.assign({ also: FIG_ALSO[e.id] || [], find: FIG_FIND[e.id] || '' }, FIG_MORE[e.id] && TERM[FIG_MORE[e.id].gloss] ? FIG_MORE[e.id] : null));
  /* the Checks page's figures by id, the two multiples and the one-time work first; one of the three that the page does
     not define is given by its glossary entry */
  const figItems = () => {
    const by = Object.fromEntries(CK.figures.entries.map(e => [e.id, e])), lead = ['proving', 'multiple', 'one-time'], gl = { proving: 'proving-vs-serving', 'one-time': 'one-time-work' };
    return [...lead.map(id => by[id] ? figEntry(by[id]) : gl[id] && TERM[gl[id]] ? fromTerm(id, gl[id], Object.assign({ find: FIG_FIND[id] || '' }, id === 'proving' ? { card: ON_CARD.proving } : null)) : null).filter(Boolean),
      ...CK.figures.entries.filter(e => !lead.includes(e.id)).map(figEntry)];
  };
  const aboutRow = (sec, k) => { const s = R.mandate.sections.find(s => s.id === sec), r = s && s.rows.find(r => r.k === k); return r ? [r.h] : []; };
  const FIG_ALSO = { proving: ['proving-vs-serving'], 'one-time': ['once', 'one-time-work'], multiple: ['cost-vs-serving', 'total', 'writing-then-proving'], rate: ['tokens-per-second'], cost: ['cost-per-reply', 'usd'], 'check-time': ['verify-time', 'verify'], 'proof-size': ['proof'], 'fidelity-figure': ['fidelity'], kl: ['kl-divergence'] };

  const noGlyph = id => String(id).replace(/glyph/g, 'criteria');        /* an address holds no retired word */
  /* names this file gives to what the site's page heads with one word: the anchors stay the site's */
  const ORDER_NAME = { above: 'Ranks ahead when', below: 'After the ranked', criteria: 'Criteria do not count', models: 'Never across models' };
  const PART_NAME = { ties: 'Our ties to the systems' };
  const KEY_NAME = { further: 'one more proved reply' };                  /* a row's key, as D2 names that scope */
  const orderId = r => noGlyph(r.id || slug(r.k));
  const SECS = [
    { id: 'checks', title: 'Checks', stand: true, lead: CK.checks.lead.filter(l => l.id === 'passed').map(l => l.h), side: CK.checks.lead.filter(l => !l.id).map(l => l.h),
      items: [
        ...CK.checks.entries.map(e => entry(e, IP.check_names[e.id] ? { check: e.id, also: [slug(IP.check_names[e.id])] } : { also: ['not-decided'] })),
        ...CK.checks.lead.filter(l => l.id && l.id !== 'passed').map(l => ({ id: l.id, name: cap(l.id.replace(/-/g, ' ')), lead: null, rows: [{ k: '', h: l.h }] })),
        { id: CK.checks.table.id, name: CK.checks.table.title, lead: null, rows: [], table: CK.checks.table },
      ] },
    { id: 'figures', title: 'Figures', stand: true, lead: aboutRow('how-to-check-us', 'Labels'),
      items: figItems() },
    { id: 'order', title: 'Order of the cards', stand: true, flat: true, lead: String(R.method.summary).split(/(?<=\.)\s+/).slice(1, 2).map(esc),
      items: CK.order.rows.map(r => ({ id: orderId(r), name: ORDER_NAME[orderId(r)] || cap(r.k), lead: null, rows: [{ k: '', h: r.h }], also: [slug(r.k), r.id || ''] })) },
    { id: 'criteria', title: 'Criteria and grades', stand: true, lead: CK.glyph.lead.map(l => l.h), scale: CK.glyph.scale,
      /* a criterion's closed row asks the card's question (Met is its yes); the site's longer question is in the opened rule */
      items: CK.glyph.entries.map(e => entry(e, IP.criteria_names[e.id] ? { criterion: e.id, say: (IP.criteria_asks || {})[e.id] || null, also: [slug(IP.criteria_names[e.id])] } : { id: e.id || 'why-low' })) },
    { id: 'not-run', title: 'Why a system is not run', lead: CK['not-run'].lead.map(l => l.h),
      items: CK['not-run'].entries.map(e => entry(e, { reason: e.name.toLowerCase(), id: e.id.replace(/^nr-/, ''), also: [e.id] })) },
    { id: 'compare', title: R.method.title, flat: true, lead: [esc(R.method.summary), ...R.method.intro.map(b => b.h)],
      items: R.method.parts.map(p => ({ id: noGlyph(p.id), name: p.name, blocks: p.blocks, also: [p.id] })) },
    /* who runs it is a place of its own (apart): not a chapter of the row, not in the contents. Its first part is headed by the page's h1 (bare) */
    { id: 'about', title: 'Who runs it', flat: true, apart: true, lead: [esc(R.mandate.belief)],
      items: R.mandate.sections.map(s => ({ id: s.id, name: PART_NAME[s.id] || s.title, rows: s.rows, quiet: s.id === 'who-runs-it', bare: s.id === 'who-runs-it' })) },
    { id: 'glossary', title: R.glossary.title, flat: true, lead: [esc(R.glossary.summary)], items: [] },
  ];
  const SEC = Object.fromEntries(SECS.map(s => [s.id, s]));
  const ROW = SECS.filter(s => !s.apart);                                 /* the chapters: the row under the bar, the contents */
  /* a rule whose body is a list or a table says, closed, how long it is: its names show when it opens */
  SECS.forEach(s => s.items.forEach(i => { i.sec = s; i.name = shown(i.name);
    if (i.table) i.count = [i.table.rows.length, 'lines'];
    else if (!i.lead && !i.say && (i.rows || []).length > 1 && i.rows.every(r => /^<span data-grade=/.test(r.h || ''))) i.count = [i.rows.length, 'reasons']; }));
  const secHref = s => s.id === 'about' ? H('about') : s.id === 'glossary' ? H('glossary') : H('rules', s.id);
  const itemHref = i => i.sec.id === 'about' ? H('about', i.id) : H('rules', i.sec.id, i.id);
  const SEC_ALIAS = { 'who-runs-it': 'about', mandate: 'about', glyph: 'criteria', 'criteria-and-grades': 'criteria', notrun: 'not-run', 'systems-not-run': 'not-run', method: 'compare', 'how-we-compare': 'compare', 'order-of-the-cards': 'order' };
  const findSec = id => SEC[id] || SEC[SEC_ALIAS[id]] || null;
  /* (an address holds no retired word: noGlyph() above; the site's own id still answers) */
  const ALSO = { once: 'one-time', 'one-time-work': 'one-time', sessions: 'the-figure', glyph: 'criteria', 'order-and-the-glyph': 'order-and-the-criteria' };
  const findItem = (s, id) => !id || !s ? null : s.items.find(i => i.id === id) || (ALSO[id] && s.items.find(i => i.id === ALSO[id])) || s.items.find(i => (i.also || []).includes(id) || slug(i.name) === id || slug(i.name.replace(/ check$/i, '')) === id) || s.items.find(i => (i.rows || []).some(r => r.id === id)) || null;
  const findTerm = id => !id ? null : TERM[id] || R.glossary.terms.find(t => String(t.name).split(/, | and /).some(p => slug(p) === id)) || R.glossary.terms.find(t => slug(t.name) === id || slug(t.dn) === id || slug(t.key) === id || slug(t.name) === String(id).replace(/s$/, '')) || null;

  /* an anchor of the site's pages, as an address here */
  const ANCH = {};
  SECS.forEach(s => { ANCH[s.id] = secHref(s); s.items.forEach(i => { ANCH[i.id] = itemHref(i); (i.rows || []).forEach(r => { if (r.id) ANCH[r.id] = itemHref(i); }); (i.also || []).forEach(a => { if (!ANCH[a]) ANCH[a] = itemHref(i); }); }); });
  ANCH.glyph = secHref(SEC.criteria); ANCH.passed = secHref(SEC.checks); ANCH.checks = secHref(SEC.checks);
  const NAME_AT = {};
  SECS.forEach(s => { s.items.forEach(i => { (i.also || []).forEach(a => { if (a) NAME_AT[a] = i.name; }); }); });
  SECS.forEach(s => { s.items.forEach(i => { NAME_AT[i.id] = i.name; }); });
  SECS.forEach(s => { NAME_AT[s.id] = s.title; }); NAME_AT.glyph = SEC.criteria.title; NAME_AT.passed = SEC.checks.title;
  /* the site's text, before it is read: a link it calls "the checks page" is named after the rule or the chapter it opens */
  const named = h => String(h || '').replace(/Each petal(?:'|&#x27;)s exact criteria live on the (?=<a data-t="rule")/g, "Each criterion's exact rules are under ")
    .replace(/(<a data-t="rule" data-to="([^"]*)">)(?:the )?checks page(?=<\/a>)/g, (m, a, to) => NAME_AT[to] ? a + esc(NAME_AT[to]) : m);
  const ABOUT = {}; SEC.about.items.forEach(i => { ABOUT[i.id] = itemHref(i); i.rows.forEach(r => { if (r.id) ABOUT[r.id] = itemHref(i); }); });

  /* ================= text, drawn: retired words, links that lead somewhere here, names that become links ================= */
  function linkTag(attrs) {
    const t = (/data-t="([^"]*)"/.exec(attrs) || [])[1], to = ((/data-to="([^"]*)"/.exec(attrs) || [])[1] || '').replace(/&amp;/g, '&'), href = (/href="([^"]*)"/.exec(attrs) || [])[1];
    if (t === 'ext') return `<a class="ext" href="${href}" target="_blank" rel="noopener noreferrer">`;
    if (t === 'term') { const tm = findTerm(to); return tm ? `<a class="term" data-term="${esc(tm.id)}" href="${H('glossary', tm.id)}">` : `<a class="lnk" href="${H('glossary')}">`; }
    const h = t === 'rule' ? (ANCH[to] || H('rules')) : t === 'compare' ? H('rules', 'compare', to) : t === 'about' ? (ABOUT[to] || H('about'))
      : t === 'read' ? H('learn', 'read', to.split('#')[0]) : t === 'prover' ? H('p', to) : t === 'model' ? H('m', to) : t === 'learn' ? H('learn') : t === 'auto' ? H('autoresearch') : '#/';
    return `<a class="lnk" href="${h}">`;
  }
  /* names the text may hold without a link: a prover, a model, a system not run, a check, a criterion, a figure, a term */
  const reOf = (n, flags) => new RegExp('(^|[^A-Za-z0-9-])(' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')(?![A-Za-z0-9])', flags || '');
  const NAMED = [];
  systems().forEach(s => NAMED.push({ n: s.name, kind: 'prover', id: s.id, href: H('p', s.id) }));
  App.board.rungs.forEach(r => { NAMED.push({ n: r.model, kind: 'model', id: r.id, href: H('m', r.id) }); if (shortModel(r.model) !== r.model) NAMED.push({ n: shortModel(r.model), kind: 'model', id: r.id, href: H('m', r.id) }); });
  IP.not_run.forEach(n => NAMED.push({ n: n.name, kind: 'notrun', id: n.id, href: H('not-run', slug(n.reason)) }));
  const REFS = [];
  Object.entries(IP.check_names).forEach(([id, n]) => { REFS.push({ n: n + ' check', self: id, href: H('rules', 'checks', id) }); if (/ /.test(n)) REFS.push({ n, self: id, href: H('rules', 'checks', id) }); });
  Object.entries(IP.criteria_names).forEach(([id, n]) => REFS.push({ n: n === 'Fidelity' ? 'Fidelity criterion' : n, self: id, href: H('rules', 'criteria', id) }));
  REFS.push({ n: 'Fidelity figure', self: 'fidelity-figure', href: H('rules', 'figures', 'fidelity-figure') }, { n: 'Cost vs serving', self: 'multiple', href: H('rules', 'figures', 'multiple') }, { n: 'Proving vs serving', self: 'proving', href: H('rules', 'figures', 'proving') });
  /* glossary terms that are safe to find in running text: more than one word, or a word that means one thing */
  const ONE_WORD = ['Soundness', 'Completeness', 'Commitment', 'Quantization', 'Harness', 'Adapter', 'Sumcheck', 'Witness', 'Lean', 'Fiat-Shamir', 'FRI', 'AIR'];
  const NO_TERM = ['Not decided', 'Not met', 'Not stated', 'Next step', 'Read as', 'Number format', 'Shown above', 'Missing for Met', 'Not decided (check)', 'Passed (check)', 'Failed (check)', 'Met, Mostly met, Partly met', 'Cost vs serving', 'Proving vs serving', 'Fidelity figure', 'Trust assumptions', 'Formally verified', 'Glyph'];
  const AUTO = R.glossary.terms.filter(t => !NO_TERM.includes(t.name) && !/ check$/.test(t.name) && (/[ -]/.test(t.name) || ONE_WORD.includes(t.name)) && t.name.length < 34).map(t => ({ n: t.name, term: t.id }));
  const PATS = [...NAMED.map(x => Object.assign({ re: reOf(x.n) }, x)), ...REFS.map(x => Object.assign({ re: reOf(x.n) }, x)), ...AUTO.map(x => Object.assign({ re: reOf(x.n, 'i') }, x))].sort((a, b) => b.n.length - a.n.length);

  const SELF_OF = { 'cost-vs-serving': 'multiple', 'proving-vs-serving': 'proving' };          /* a glossary entry does not link its own name to its rule */
  const LET = {}, mRow = ((CK.figures.entries.find(e => e.id === 'multiple') || {}).rows || []).find(r => r.k === 'm');
  if (mRow) LET.m = { id: 'm', dn: 'm', h: mRow.h, rule: ['figures', 'multiple'] };
  const M_RE = /\b(session|steady multiple|Steady GPU time) m\b/;
  /* rich(html, ctx): ctx {self: the item's own id, seen: Set (a term is linked once an item), auto: false to leave names alone} */
  function rich(h, ctx) {
    ctx = ctx || {}; const seen = ctx.seen || new Set(), local = new Set(), keep = [];
    const hold = html => { keep.push(html); return '\u0001' + (keep.length - 1) + '\u0002'; };
    let inA = 0;
    const out = named(h).replace(/&#x27;/g, "'").split(/(<[^>]+>)/).map(part => {
      if (part[0] === '<') {
        if (/^<a\b/.test(part)) { inA++; return linkTag(part); }
        if (part === '</a>') { inA = Math.max(0, inA - 1); return part; }
        const g = /^<span data-grade="([^"]*)">/.exec(part); if (g) return grade(g[1]) + '<span class="rules-gsp">';
        return part;
      }
      let t = words(part);
      if (inA || ctx.auto === false) return t;
      for (const p of PATS) {
        if (p.self && (p.self === ctx.self || p.self === SELF_OF[ctx.self])) continue;
        const key = p.term ? 't:' + p.term : (p.kind || 'r') + ':' + (p.id || p.self);
        if (p.term ? (seen.has(key) || ctx.self === p.term) : local.has(key)) continue;
        const m = p.re.exec(t); if (!m) continue;
        const at = m.index + m[1].length, word = m[2];
        const a = p.term ? `<a class="term" data-term="${esc(p.term)}" href="${H('glossary', p.term)}">${word}</a>` : `<a class="rules-ref" href="${p.href}">${word}</a>`;
        t = t.slice(0, at) + hold(a) + t.slice(at + word.length);
        (p.term ? seen : local).add(key);
      }
      if (LET.m && ctx.self !== 'multiple' && !seen.has('l:m') && M_RE.test(t)) { seen.add('l:m'); t = t.replace(M_RE, (all, w) => w + ' ' + hold(`<a class="term" data-term="m" href="${H('rules', 'figures', 'multiple')}">m</a>`)); }
      return t;
    }).join('');
    return out.replace(/\u0001(\d+)\u0002/g, (m, i) => keep[+i]);
  }
  const bare = h => plain(rich(String(h || '').replace(/<span data-grade="[^"]*"><\/span>/g, ''), { auto: false }));
  /* the cards a text names: provers, models, systems not run */
  function namedIn(h) {
    const t = plain(h), out = [], got = new Set();
    for (const x of NAMED) { if (got.has(x.kind + x.id)) continue; const m = reOf(x.n).exec(t); if (m) { got.add(x.kind + x.id); out.push({ kind: x.kind, id: x.id, at: m.index }); } }
    return out.sort((a, b) => a.at - b.at).map(({ kind, id }) => ({ kind, id }));
  }
  function smallCard(x) {
    if (x.kind === 'prover') { const s = App.system(x.id); return s ? App.card(s, { size: 'plate' }) : null; }
    if (x.kind === 'model') { const r = App.rung(x.id); if (!r) return null; const c = Card.create('model', r, { size: 'plate' }); c.addEventListener('click', () => App.go(H('m', r.id), { from: c })); return c; }
    const n = IP.not_run.find(n => n.id === x.id); if (!n) return null;
    const c = Card.create('notrun', n, { size: 'plate' }); c.addEventListener('click', () => App.go(H('not-run', slug(n.reason)), { from: c })); return c;
  }
  const cardsOn = (list, ctx) => { list = list.filter(x => !ctx.cards.has(x.kind + x.id)); list.forEach(x => ctx.cards.add(x.kind + x.id)); return list.length ? [{ h: `<div class="rules-on is-cards" data-cards="${esc(JSON.stringify(list))}"></div>` }] : []; };

  /* ================= how a prover stands on a rule: what is said at rest, and what is added when the rule is open ================= */
  const figText = (o, f) => val(o) == null ? null : f(val(o));
  const nil = '<span class="rules-nil">not measured</span>';
  const bareNum = t => String(t).replace(/[^\d.,]+$/, '');
  /* the spread of a figure, as a prover's page says it: "1,230 to 1,254×, n = 3" */
  const range = (o, f) => !o || !o.n ? [] : [(o.min != null && o.max != null && o.min !== o.max ? `${bareNum(f(o.min))} to ${f(o.max)}, ` : '') + `n = ${o.n}`];
  /* what a figure covers, in the record's own word. A card's two multiples, its rate and its cost are further-reply figures
     (VIEW further_reply_*, scope prove.session); the site's rule also defines a steady and a whole-session one. */
  const SCOPE = { 'prove.session': 'one more proved reply', 'prove.steady': 'steady', whole_wall: 'whole sessions' };
  const record = (s, key) => { const row = viewRow(s); return (row && row.figures && row.figures[key]) || null; };
  const scopeOf = (s, key) => { const f = record(s, key); return (f && SCOPE[f.scope]) || SCOPE['prove.session']; };
  /* a figure the rule defines beside the one the card prints: its scope, and its value or the record's reason for none */
  const defined = (s, key, f) => { const r = record(s, key); return r ? [{ k: SCOPE[r.scope] || String(r.scope || ''), v: r.value == null ? String(r.null_reason || 'none').replace(/_/g, ' ') : f(r.value) }] : []; };
  const gpuOf = r => String((r.serving && r.serving.gpu_model) || 'GPU').replace(/^NVIDIA\s+/, '');
  const rateUnit = s => 'tokens/s per ' + gpuOf(s.rungRef);                 /* one spelling of a rate, the GPU always named */
  const figU = (n, unit) => `<span class="fig is-u"><b>${esc(n)}</b><i>${esc(unit)}</i></span>`;
  /* -> {html: the figure, rest: lines under it at rest, more: lines when the rule is open, pairs: [{k, v}] the rule's other figures} */
  const figCell = (o, f, x) => { const t = figText(o, f); x = x || {}; return { html: t ? (x.html || App.fig(t)) : nil, rest: t ? (x.rest || []) : [], more: [...(t ? (x.range || range(o, f)) : []), ...(x.more || [])], pairs: x.pairs || [] }; };
  const FIG = {
    proving: s => figCell(s.proving_x, F.x, { rest: [scopeOf(s, 'further_reply_proving_multiple')], more: [`${s.replies_per_proof} ${s.replies_per_proof === 1 ? 'reply' : 'replies'} per proof`] }),
    multiple: s => figCell(s.total_x, F.x, { rest: [scopeOf(s, 'further_reply_multiple')], pairs: [...defined(s, 'multiple', F.x), ...defined(s, 'session_multiple', F.x)] }),
    'one-time': s => { const m = s.once && val(s.once.mark_replies); return figCell(s.once && s.once.gpu_s, F.gpuh, { more: m != null ? [`at most 5 % of the total from ${num(m)} replies`] : [] }); },
    rate: s => { const u = rateUnit(s), o = s.tokens_per_gpu_s, f = v => `${num(v)} ${u}`, served = val(s.rungRef.serving.tokens_per_gpu_s);
      return figCell(o, f, { html: figU(num(val(o)), u), rest: [scopeOf(s, 'further_reply_tokens_per_gpu_second')], range: o && o.n ? [(o.min != null && o.max != null && o.min !== o.max ? `${num(o.min)} to ${num(o.max)}, ` : '') + `n = ${o.n}`] : [],
        pairs: [...defined(s, 'session_reply_tokens_per_gpu_second', f), ...(served != null ? [{ k: 'served', v: f(served) }] : [])] }); },
    cost: s => { const f = v => num(v) + ' USD'; return figCell(s.usd_per_reply, f, { rest: [scopeOf(s, 'further_reply_usd_per_reply')], more: [`at ${num(IP.usd_per_gpu_hour)} USD per GPU-hour`], pairs: [...defined(s, 'steady_usd_per_reply', f), ...defined(s, 'session_usd_per_reply', f)] }); },
    'check-time': s => figCell(s.verify_s, F.s),
    'proof-size': s => figCell(s.proof_bytes, F.mb),
    'fidelity-figure': s => { const f = s.fidelity || {}, t = f.percent == null ? null : F.pct(f.percent); return { html: t ? App.fig(t) : nil, rest: [], more: t && f.n ? [(f.interval ? `${num(f.interval[0])} to ${F.pct(f.interval[1])}, ` : '') + `n = ${f.n}`] : [], pairs: [] }; },
    kl: s => { const row = viewRow(s), fd = row && row.fidelity, kl = fd && val(fd.kl); return { html: kl != null ? App.fig(num(kl) + ' nats') : nil, rest: [], more: fd && fd.kl_note ? [String(fd.kl_note).replace(/^not measured:\s*/, '')] : [], pairs: [] }; },
  };
  const FIG_SECTION = { 'fidelity-figure': 'fidelity', kl: 'fidelity' };
  /* -> {html, more: [lines], href: where on the prover's page} or null when the rule says nothing of one card */
  function stands(item, s) {
    const sec = item.sec.id;
    if (item.check) {
      const c = s.checks.find(c => c.id === item.check); if (!c) return null;
      const [w, ink] = CHECK[c.state] || CHECK.undecided;
      return { html: `<span class="mark">${cell(ink)}<b>${w}</b></span>${causeWords(c) ? `<small>${esc(causeWords(c))}</small>` : ''}`, group: w, more: [c.note].filter(Boolean), href: H('p', s.id, 'checks') };
    }
    if (sec === 'checks' && item.id === 'undecided') {
      const und = s.checks.filter(c => c.state === 'undecided');
      return { html: `<span class="rules-count"><b>${und.length}</b> of ${s.checks.length}</span>`, more: und.map(c => c.name + (causeWords(c) ? ': ' + causeWords(c) : '')), href: H('p', s.id, 'checks') };
    }
    if (sec === 'figures' && FIG[item.id]) return Object.assign(FIG[item.id](s), { href: H('p', s.id, FIG_SECTION[item.id] || 'cost') });
    if (item.criterion) {
      const c = s.criteria.find(c => c.id === item.criterion); if (!c) return null;
      const row = viewRow(s), g = row && (row.glyph || []).find(g => g.id === c.id);
      return { html: `<span class="mark">${cell(critInk(c))}<b>${esc(c.grade)}</b></span>${g && g.reading ? '<small>our reading</small>' : ''}`, grade: c.grade, group: c.grade, reason: c.reason, href: H('p', s.id, 'criteria') };
    }
    if (sec === 'order' && item.id === 'position') {
      const passed = s.rungRef.systems.filter(x => x.passed).length;
      return s.position ? { html: `<span class="rules-count"><b>${s.position}</b> of ${passed}</span>`, more: ['passed on ' + shortModel(s.rungRef.model)] } : { html: `<span class="rules-nil">No position</span>`, more: [s.standing.toLowerCase()] };
    }
    if (sec === 'order' && item.id === 'ranked') return { html: App.standing(s), more: [] };
    return null;
  }

  /* ================= drawing ================= */
  const dated = t => /^\s*\d{4}-\d{2}-\d{2}\b/.test(plain(t));
  /* the rows of an item: [{h: a row of text, on: [{h, span}] what stands beside it in the margin}] */
  function rowsOf(item, ctx) {
    const out = [], sec = item.sec.id;
    const own = [item.id, ...(item.also || [])];
    (item.rows || []).forEach((r, n) => {
      const sys = item.reason != null && r.k ? IP.not_run.find(x => x.name === r.k) : null;
      const k = KEY_NAME[r.k] || r.k;
      const label = r.grade ? grade(r.grade) : r.k && !(n === 0 && own.includes(slug(r.k))) ? `<span class="rules-k label">${r.klink ? linkTag(`data-t="${r.klink.t}" data-to="${r.klink.to || ''}"`) + esc(shown(k)) + '</a>' : esc(shown(k))}</span>` : '';
      const src = (r.src || []).map(x => `<a class="rules-src" href="${esc(x.href)}" target="_blank" rel="noopener noreferrer">${esc(x.label)}</a>`).join('');
      const names = r.id === 'partners';
      const c2 = sys || names ? Object.assign({}, ctx, { auto: false }) : ctx;
      const body = (r.h ? `<p>${rich(r.h, c2)}</p>` : '') + (r.list ? `<ul class="rules-ul${names ? ' is-names' : ''}">${r.list.map(li => `<li>${rich(li, c2)}</li>`).join('')}</ul>` : '');
      /* a tick a prover at the grade it stands at, while the board holds no more provers than the margin has columns */
      const at = r.grade && item.criterion && cols().length ? systems().filter(s => { const st = stands(item, s); return st && st.grade === r.grade; }) : [];
      const ticks = at.length ? `<span class="rules-ticks" aria-hidden="true">${at.map(s => `<i style="--m:${App.ink(s)}"></i>`).join('')}</span>` : '';
      const row = { h: `<div class="rules-r${r.grade ? ' is-grade' : ''}${at.length ? ' is-at-grade' : ''}${sys ? ' is-sys' : ''}"${r.id ? ` data-a="${esc(r.id)}"` : ''}>${ticks}${sys ? `<span class="rules-sys d">${esc(r.k)}</span>` : label || src ? `<span class="rules-kl">${label}${src}</span>` : ''}<div class="rules-v">${body}</div></div>`, on: [] };
      /* beside a row of a text: the small cards of what it names */
      if (sys) row.on = cardsOn([{ kind: 'notrun', id: sys.id }], ctx);
      else if (!item.sec.stand && !names && !item.quiet) row.on = cardsOn(namedIn([r.h || '', ...(r.list || [])].filter(t => !dated(t)).join(' ')), ctx);
      out.push(row);
    });
    if (item.table) out.push({ h: `<div class="rules-r is-wide"><table class="ledger rules-tb"><thead><tr>${item.table.head.map(x => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${item.table.rows.map(tr => `<tr>${tr.map(td => `<td>${rich(td, ctx)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` });
    (item.blocks || []).forEach(b => {
      if (b.t === 'p') out.push({ h: `<div class="rules-r"><div class="rules-v"><p>${rich(b.h, ctx)}</p></div></div>`, on: sec === 'autoresearch' ? [] : cardsOn(namedIn(b.h), ctx) });
      else if (b.t === 'ul') out.push({ h: `<div class="rules-r"><div class="rules-v"><ul class="rules-ul">${b.items.map(li => `<li>${rich(li, ctx)}</li>`).join('')}</ul></div></div>` });
      else if (b.t === 'note') out.push({ h: `<div class="rules-r"><aside class="rules-note"><span class="label">${esc(b.title)}</span>${b.h.map(p => `<p>${rich(p, ctx)}</p>`).join('')}</aside></div>` });
      else if (b.t === 'cells') b.items.forEach(c => out.push({ h: `<div class="rules-r is-step"><span class="rules-kl"><span class="rules-n">${esc(c.n)}</span><span class="d">${esc(c.name)}</span></span><div class="rules-v"><p>${rich(c.h, ctx)}</p></div></div>` }));
      else if (b.t === 'fig' && b.id === 'mea-rows') out.push({ h: `<div class="rules-r is-wide" data-fig="board"></div>` });
      else if (b.t === 'fig' && b.id === 'mea-baselines') out.push({ h: `<div class="rules-r" data-fig="serving"></div>` });
    });
    return out;
  }
  /* rows laid on the grid, from row `from`: a row of text, and beside it what the margin holds */
  function lay(rows, from) {
    const total = from + rows.length - 1; let h = '';
    rows.forEach((r, i) => {
      const n = from + i;
      h += r.h.replace('<div', `<div style="grid-row:${n}"`);
      (r.on || []).forEach(o => { h += o.h.replace(/<div( class="[^"]*")( data-col="\d")?( style="([^"]*)")?/, (m, c, d, a, st) => `<div${c}${d || ''} style="grid-row:${n}${o.span ? ` / span ${total - n + 1}` : ''};${st || ''}"`); });
    });
    return h;
  }
  function cellsHTML(item, open, span) {
    const st = span ? ` style="grid-row:1 / span ${span}"` : '';
    if (!item.sec.stand) {
      if (item.reason != null) { const n = IP.not_run.filter(x => x.reason === item.reason).length; return `<div class="rules-cells is-one"><span class="rules-count"><b>${n}</b> of ${IP.not_run.length}</span></div>`; }
      return '';
    }
    const list = cols().map(s => ({ s, st: stands(item, s) })); if (!list.length) return '';
    const flat = !!item.sec.flat;
    return `<div class="rules-cells"${st}>${list.map(({ s, st }, i) => `<div class="rules-c" data-col="${i}" style="--m:${App.ink(s)}">${st ? `<span class="rules-who">${esc(s.name)}</span>${st.html}${(st.rest || []).map(m => `<small>${esc(m)}</small>`).join('')}${open && flat ? `${(st.more || []).map(m => `<small class="is-more">${esc(words(m))}</small>`).join('')}${st.href ? `<a class="lnk rules-to" href="${st.href}">${esc(s.name)}, ${esc(st.href.split('/').pop())}</a>` : ''}` : ''}` : ''}</div>`).join('')}</div>`;
  }
  /* an opened rule starts with how every prover on the board stands on it, by model: a band in the text column, one row a
     prover, its name on its model's ink, the state, grade or figure, then the reason at a measure a sentence can be read at */
  const GROUPS = { check: ['Passed', 'Not decided', 'Failed'], grade: ['Met', 'Mostly met', 'Partly met', 'Not met', 'Not stated', 'Failed', 'Not decided'] };
  function bandHTML(item) {
    if (!item.sec.stand || item.sec.flat) return '';
    const list = systems().map(s => ({ s, st: stands(item, s) })).filter(x => x.st);
    if (!list.length) return '';
    const to = (s, st) => (st.href ? `<a class="lnk rules-to" href="${st.href}">${esc(s.name)}, ${esc(st.href.split('/').pop())}</a>` : '');
    const how = st => `${st.html}${(st.rest || []).map(m => `<small>${esc(m)}</small>`).join('')}`;
    if (cols().length) return `<div class="rules-hb" style="grid-row:2">${list.map(({ s, st }) => {
      const lines = [st.reason, ...(st.more || [])].filter(Boolean), pairs = st.pairs || [];
      return `<div class="rules-hr" style="--m:${App.ink(s)}"><div class="rules-hw">${inked(s, esc(s.name))}${how(st)}</div><div class="rules-ht">${lines.map(l => `<p>${esc(words(l))}</p>`).join('')}${pairs.length ? `<dl class="rules-hp">${pairs.map(p => `<div><dt>${esc(p.k)}</dt><dd>${esc(p.v)}</dd></div>`).join('')}</dl>` : ''}${to(s, st)}</div></div>`;
    }).join('')}</div>`;
    /* more provers than the margin has columns for: a grid of them, each a name, how it stands and the way to its page; over
       six, by state or by grade, in the one order of the grades */
    const order = GROUPS[item.check ? 'check' : 'grade'], by = list.length > 6 && list.every(x => x.st.group);
    const groups = by ? order.map(g => [g, list.filter(x => x.st.group === g)]).filter(g => g[1].length) : [[null, list]];
    return `<div class="rules-hb is-many" style="grid-row:2">${groups.map(([g, l]) => `${g ? `<p class="label">${esc(g)}</p>` : ''}<div class="rules-hg">${l.map(({ s, st }) => `<div class="rules-hc" style="--m:${App.ink(s)}">${inked(s, esc(s.name))}${how(st)}${to(s, st)}</div>`).join('')}</div>`).join('')}</div>`;
  }
  function itemHTML(item, open) {
    const sec = item.sec, flat = !!sec.flat, ctx = { self: item.check || item.criterion || item.term || item.id, seen: new Set(), cards: new Set() };
    open = open && !flat;
    const to = open ? secHref(sec) : itemHref(item);
    const toggle = `<a class="rules-pmb" href="${to}" tabindex="-1" aria-hidden="true"><i class="rules-pm"></i></a>`;
    const rows = open || flat ? rowsOf(item, ctx) : [], band = open ? bandHTML(item) : '', b = band ? 1 : 0;
    /* at rest: the rule in one sentence (a count, for a rule that is a list or a table). It stays when the rule opens. A rule
       with no sentence of its own shows the first of its text, and the open rule gives that text whole in its place. */
    const r0 = (item.rows || [])[0];
    const count = item.count ? `<span class="rules-count"><b>${item.count[0]}</b> ${esc(item.count[1])}</span>` : '';
    const say = count || `<p>${item.say ? esc(item.say) : item.lead ? (open ? rich(item.lead, ctx) : bare(item.lead)) : plainHalf(first(bare(r0 ? r0.h : '')))}</p>`;
    /* many provers: the rule's own text first, the provers after it */
    const after = band && !cols().length, top = after ? '' : band, end = after ? band.replace('grid-row:2', `grid-row:${rows.length + 3}`) : '', bt = after ? 0 : b;
    let rest;
    if (flat) rest = lay(rows.slice(0, 1), 1) + cellsHTML(item, true, rows.length) + lay(rows.slice(1), 2);
    else if (!open) rest = `<div class="rules-say">${say}</div>${cellsHTML(item, false, 0)}${toggle}`;
    else if (item.lead || item.say || count) rest = `<div class="rules-say">${say}</div>${cellsHTML(item, true, rows.length + 1 + b)}${toggle}${top}${lay(rows, 2 + bt)}${end}`;
    else rest = lay(rows.slice(0, 1), 1) + cellsHTML(item, true, rows.length + b) + toggle + top + lay(rows.slice(1), 2 + bt) + end;
    const name = item.bare ? '' : `<h2 class="h3">${flat ? `<a href="${itemHref(item)}">${esc(item.name)}</a>` : `<a class="rules-tg" href="${to}" aria-expanded="${open}">${esc(item.name)}</a>`}</h2>`;
    return `<section class="rules-item${flat ? ' is-flat' : ' is-fold'}${open ? ' is-open' : ''}${item.bare ? ' is-bare' : ''}" data-item="${esc(item.id)}"${item.bare ? ` aria-label="${esc(item.name)}"` : ''}><div class="rules-nm">${name}${item.sub ? `<p class="label">${esc(item.sub)}</p>` : ''}${item.card ? `<p class="rules-oncard">On a card: ${esc(item.card)}</p>` : ''}${open ? onwardHTML(item) : ''}</div><div class="rules-rest">${rest}</div></section>`;
  }
  function onwardHTML(item) {
    const out = [];
    if (item.reason != null && IP.not_run.some(n => n.reason === item.reason)) out.push(`<a class="lnk" href="${H('not-run', slug(item.reason))}">Systems not run: ${esc(item.reason)}</a>`);
    const g = item.term || item.gloss;
    if (g) out.push(`<a class="lnk" href="${H('glossary', g)}">Glossary: ${esc(TERM[g].dn.toLowerCase())}</a>`);
    return out.length ? `<p class="rules-onward">${out.map(a => `<span>${a}</span>`).join('')}</p>` : '';
  }
  const TERM_FIND = { 'cost-vs-serving': FIG_FIND.multiple, 'proving-vs-serving': FIG_FIND.proving };
  /* the grades in one order on every screen: the scale, then the three that are off it */
  const ON_SCALE = ['Met', 'Mostly met', 'Partly met', 'Not met'], OFF_SCALE = ['Not stated', 'Failed', 'Not decided'];
  const scaleHTML = list => { const part = names => names.filter(g => list.includes(g)).map(g => grade(g)).join(''), rest = list.filter(g => !ON_SCALE.includes(g) && !OFF_SCALE.includes(g)).map(g => grade(g)).join('');
    return `<p class="rules-scale"><span>${part(ON_SCALE)}</span><span>${part(OFF_SCALE)}${rest}</span></p>`; };
  const GRADES_TERM = 'met-mostly-met-partly-met';
  function termHTML(t) {
    const ctx = { self: t.id, seen: new Set(), cards: new Set() };
    return `<section class="rules-item is-flat is-term" data-item="${esc(t.id)}" id="rules-t-${esc(t.id)}"><div class="rules-nm"><h2 class="h3"><a href="${H('glossary', t.id)}">${esc(t.dn)}</a></h2></div><div class="rules-rest">${lay([{ h: `<div class="rules-r"><div class="rules-v">${t.id === GRADES_TERM && CK.glyph.scale ? scaleHTML(CK.glyph.scale) : ''}<p>${rich(t.h, ctx)}</p></div></div>`, on: cardsOn(namedIn(t.h), ctx) }], 1)}</div></section>`;
  }
  /* a section of the reference, drawn into `main` */
  function drawSection(main, sec, st) {
    const seen = new Set(), margin = sec.stand && cols().length > 0;
    const side = (sec.side || []).map(x => { const m = /data-to="([^"]*)"[^>]*>([^<]*)</.exec(x); return m ? `<a class="lnk" href="${H('learn', 'read', m[1])}">Learn: ${esc(m[2].toLowerCase())}</a>` : ''; }).join('');
    let h = `<header class="rules-head"><h1 class="h1" data-autofocus tabindex="-1">${esc(sec.title)}</h1>
      ${side ? `<p class="rules-headside">${side}</p>` : ''}
      <div class="rules-lead">${sec.lead.map(l => `<p class="prose">${rich(l, { seen })}</p>`).join('')}
      ${sec.scale ? scaleHTML(sec.scale) : ''}
      ${sec.id === 'glossary' ? `<nav class="rules-letters" aria-label="Letters">${letters().map(L => `<a class="d" href="${H('glossary')}?at=${L}">${L}</a>`).join('')}</nav>` : ''}</div>
      ${margin ? '<div class="rules-headcols" aria-hidden="true"></div>' : ''}<p class="rules-across label" hidden></p></header>`;
    h += `<div class="rules-list${margin ? ' has-cols' : ''}">`;
    if (sec.id === 'glossary') { let last = ''; TERMS.forEach(t => { const L = t.key[0].toUpperCase(); if (L !== last) { h += `<div class="rules-letter" id="rules-l-${L}" aria-hidden="true"><span>${L}</span></div>`; last = L; } h += termHTML(t); }); }
    else sec.items.forEach(item => { h += itemHTML(item, st.item === item); });
    h += '</div>';
    main.innerHTML = h;
    fill(main);
  }
  /* what HTML cannot hold: the small cards, the figures drawn from the board */
  function fill(root) {
    $$('.rules-on.is-cards', root).forEach(box => { if (box.firstChild) return; let list = []; try { list = JSON.parse(box.dataset.cards); } catch (e) { /* none */ } list.forEach(x => { const c = smallCard(x); if (c) box.append(c); }); });
    $$('[data-fig="board"]', root).forEach(box => {
      if (box.firstChild) return;
      const CAP = 4, heads = [['Cost vs serving', H('rules', 'figures', 'multiple')], ['Proving vs serving', H('rules', 'figures', 'proving')]];
      const cellOf = (o, l) => `<td class="n" data-l="${esc(l)}">${figText(o, F.x) ? App.fig(figText(o, F.x)) : nil}</td>`;
      box.innerHTML = `<p class="label">From the board, release ${esc(IP.release.id)}</p><table class="ledger rules-bt"><thead><tr><th>Model</th><th>Prover</th>${heads.map(([n, h]) => `<th class="n"><a class="term" href="${h}">${esc(n)}</a></th>`).join('')}</tr></thead>
        ${App.board.rungs.map(r => { const list = r.systems.slice(0, CAP), more = r.systems.length - list.length, n = Math.max(1, list.length + (more > 0 ? 1 : 0));
          const tag = `<th scope="rowgroup" rowspan="${n}"><a class="rules-tag" style="--m:${App.ink(r)}" href="${H('m', r.id)}">${esc(shortModel(r.model))}</a></th>`;
          const rows = list.map(s => `<td data-l="Prover"><a class="rules-bn d" href="${H('p', s.id)}">${esc(s.name)}</a>${App.standing(s)}</td>${cellOf(s.total_x, heads[0][0])}${cellOf(s.proving_x, heads[1][0])}`);
          if (!list.length) rows.push(`<td colspan="3"><span class="rules-nil">No prover run yet</span></td>`);
          if (more > 0) rows.push(`<td colspan="3"><a class="lnk rules-morep" href="#/">and ${more} more</a></td>`);
          return `<tbody>${rows.map((x, i) => `<tr>${i ? '' : tag}${x}</tr>`).join('')}</tbody>`; }).join('')}</table>`;
    });
    $$('[data-fig="serving"]', root).forEach(box => {
      if (box.firstChild) return;
      box.innerHTML = `<p class="label">From the board, release ${esc(IP.release.id)}</p><dl class="ledger rules-serv">${App.board.rungs.map(r => { const sv = r.serving, t = figText(sv.gpu_s, F.ms);
        return `<div><dt><a class="rules-tag" style="--m:${App.ink(r)}" href="${H('m', r.id)}">${esc(shortModel(r.model))}</a><span>${t ? `${sv.gpus} × ${esc(sv.gpu_model)}, ${esc(String(sv.concurrency))} replies served at once` : esc(sv.cause || 'not measured')}</span></dt><dd>${t ? App.fig(t) : nil}</dd></div>`; }).join('')}</dl>`;
    });
  }

  /* ================= the band: the chapters, and the provers as the heads of the margin's columns ================= */
  function drawHeads(band, sec) {
    const box = $('.rules-heads', band), list = sec && sec.stand ? cols() : [];
    box.hidden = !list.length; band.classList.toggle('has-cols', !!list.length);
    box.replaceChildren(...list.map((s, i) => { const col = el(`<span class="rules-col" data-col="${i}" style="--m:${App.ink(s)}"><span class="rules-plate"></span></span>`); col.firstChild.append(App.card(s, { size: 'plate' })); return col; }));
  }
  /* two provers on two models, where figures and positions are read: the site's own sentence, once */
  function across(root, sec) {
    const note = $('.rules-across', root); if (!note) return;
    const list = sec && sec.stand ? cols() : [], heads = $('.rules-headcols', root);
    if (heads) heads.innerHTML = list.map((s, i) => `<i data-col="${i}" style="--m:${App.ink(s)}"></i>`).join('');        /* each prover's column starts under its plate */
    const two = list.length === 2 && list[0].rung !== list[1].rung && (sec.id === 'figures' || sec.id === 'order');
    const rule = (CK.order.rows.find(r => r.k === 'models') || {}).h;
    note.hidden = !(two && rule); note.innerHTML = two && rule ? rich(rule, { auto: false }) : '';
  }

  /* ================= a term, opened in place ================= */
  function defHTML(t) {
    const body = t.short ? esc(words(t.short)) : first(bare(t.h)), ri = t.rule && findItem(SEC[t.rule[0]], t.rule[1]);
    return `<aside class="rules-def" data-def="${esc(t.id)}"><span class="d${t.rule ? ' is-letter' : ''}">${esc(t.dn)}</span><p>${body}</p>${ri ? `<a class="lnk" href="${itemHref(ri)}">Rules: ${esc(ri.name.toLowerCase())}</a>` : `<a class="lnk" href="${H('glossary', t.id)}">Glossary: ${esc(t.dn.toLowerCase())}</a>`}<button class="rules-defx" type="button" aria-label="Close ${esc(t.dn)}">${xSVG}</button></aside>`;
  }
  /* a definition arrives once, in 140 ms; it leaves at once */
  const defIn = d => { if (!App.reduced && !App.still) d.animate([{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], { duration: 140, easing: 'cubic-bezier(.22,.82,.24,1)' }); };
  const defHome = a => a.closest('.rules-v, .rules-say, .rules-lead, .rules-note, td') || a.parentNode;
  /* under the paragraph or the list that names the term, not at the foot of the whole text */
  const defPut = (a, d) => { const home = defHome(a); let b = a; while (b.parentNode && b.parentNode !== home) b = b.parentNode; if (b !== a && b.parentNode === home && /^(P|UL|OL|DIV)$/.test(b.tagName)) b.after(d); else home.append(d); };

  /* ================= the contents ================= */
  function drawIndex(main) {
    const row = s => `<section class="rules-item is-flat is-ix" data-s="${s.id}"><div class="rules-nm"><h2 class="h2"><a href="${secHref(s)}">${esc(s.title)}</a></h2></div><div class="rules-rest">
      ${s.id === 'glossary' ? `<p class="rules-ixl">${letters().map(L => `<a href="${H('glossary')}?at=${L}">${L}</a>`).join('')}</p>` : `<ul class="rules-ixu">${s.items.map(i => `<li><a href="${itemHref(i)}">${esc(i.name)}</a></li>`).join('')}</ul>`}
      <p class="rules-ixn label">${s.id === 'glossary' ? TERMS.length + ' terms' : ''}</p></div></section>`;
    main.innerHTML = `<header class="rules-head is-index"><h1 class="h1" data-autofocus tabindex="-1">Rules</h1><div class="rules-lead"><p class="prose">${rich(esc(R.method.summary), { auto: false })}</p></div></header><div class="rules-list">${ROW.map(row).join('')}</div>`;
  }

  /* an address of this place, read: #/rules, #/rules/<chapter>[/<rule>], #/about[/<part>], #/glossary[/<term>] */
  function read(route) {
    const [a, b, c] = route.path, term = route.q.get('term'), at = route.q.get('at');
    if (a === 'rules' && !b) return { sec: null, item: null, term };
    if (a === 'rules') { const s = findSec(b); if (!s) return null; return { sec: s.id, item: c || null, term, at }; }
    if (a === 'about') return { sec: 'about', item: b || null, term };
    if (a === 'glossary') return { sec: 'glossary', item: b || null, term, at };
    return null;
  }
  const routeOf = href => { const h = String(href || '').replace(/^#\/?/, ''), i = h.indexOf('?'); return { path: (i < 0 ? h : h.slice(0, i)).split('/').filter(Boolean).map(x => { try { return decodeURIComponent(x); } catch (e) { return x; } }), q: new URLSearchParams(i < 0 ? '' : h.slice(i + 1)) }; };
  const letterOf = at => { const L = String(at || '').toUpperCase(); return letters().includes(L) ? L : null; };

  /* ================= the view ================= */
  App.view('rules', {
    place: p => (p.sec === 'about' ? 'about' : 'rules'),
    match: read,
    /* the address, written one way: an item, a term, a part or a letter this place does not have is dropped (the chapter
       stays), a rule answers to its own id, who runs it is #/about */
    canon(p) {
      const s = SEC[p.sec], q = {};
      if (p.term && (LET[p.term] || findTerm(p.term))) q.term = (LET[p.term] || findTerm(p.term)).id;
      if (!s) return App.href(['rules'], q);
      if (s.id === 'glossary') { const t = findTerm(p.item); if (!t && letterOf(p.at)) q.at = letterOf(p.at); return App.href(['glossary', t && t.id], q); }
      const i = findItem(s, p.item);
      return App.href(s.id === 'about' ? ['about', i && i.id] : ['rules', s.id, i && i.id], q);
    },
    title(p) { const s = SEC[p.sec]; if (!s) return 'Rules'; if (s.id === 'glossary') { const t = findTerm(p.item); return t ? t.dn + ', Glossary' : s.title; } const i = findItem(s, p.item); return i && !i.bare ? i.name + ', ' + s.title : s.title; },
    up(p) { const s = SEC[p.sec]; if (!s || s.apart) return '#/'; return p.item && (s.id === 'glossary' ? findTerm(p.item) : findItem(s, p.item)) ? secHref(s) : H('rules'); },
    /* a row's tag says only what its group's head does not: a rule's chapter; nothing on a check, a criterion, a term */
    finder() {
      const out = [];
      SECS.forEach(s => {
        if (!s.apart && s.id !== 'glossary') out.push({ label: s.title, kind: 'rule', href: secHref(s), keys: s.id === 'not-run' ? 'systems not run reasons' : '' });
        s.items.forEach(i => { if (i.bare) return; out.push({ label: i.name, kind: i.check ? 'check' : i.criterion ? 'criterion' : 'rule', href: itemHref(i), sub: i.check || i.criterion ? '' : s.title,
          keys: [i.sub || '', i.card || '', i.find || '', (i.also || []).join(' '), i.criterion ? IP.criteria_asks[i.criterion] : '', plain(i.lead || ''), (i.rows || []).map(r => r.k).join(' ')].join(' ') }); });
      });
      TERMS.forEach(t => out.push({ label: t.dn, kind: 'term', href: H('glossary', t.id), keys: t.name + ' ' + (TERM_FIND[t.id] || '') }));
      return out;
    },
    mount(stage, p, from, how) {
      how = how || {};
      const root = el(`<div class="page rules"><div class="rules-band"><div class="rules-row"><a class="crumb" href="${H('rules')}">Rules</a><nav class="rules-secs" aria-label="Chapters of the rules">${ROW.map(s => `<a class="d" data-s="${s.id}" href="${secHref(s)}">${esc(s.title)}</a>`).join('')}<i class="rules-secs-on" aria-hidden="true"></i></nav></div><div class="rules-heads" role="group" aria-label="Provers" hidden></div></div><div class="rules-main"></div></div>`);
      stage.append(root);
      const band = $('.rules-band', root), row = $('.rules-row', band), nav = $('.rules-secs', band), main = $('.rules-main', root), st = { sec: undefined, item: null, term: null, termAt: null };
      let acted = null, actedAt = 0;
      root.addEventListener('pointerdown', e => { acted = e.target; actedAt = Date.now(); }, true);
      root.addEventListener('click', e => { acted = e.target; actedAt = Date.now(); }, true);
      root.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { acted = e.target; actedAt = Date.now(); } }, true);
      const recent = () => acted && Date.now() - actedAt < 900 && acted.isConnected ? acted : null;
      /* the rule an address named on arrival is put under the band again when the faces land, unless the reader has moved */
      let arrived = null, touched = false;
      const touch = () => { touched = true; }, TOUCH = ['wheel', 'touchstart', 'keydown', 'pointerdown'];
      TOUCH.forEach(t => addEventListener(t, touch, { capture: true, passive: true }));

      function mark(sec) {
        const on = $('.rules-secs-on', band);
        $$('a', nav).forEach(a => { if (sec && a.dataset.s === sec.id) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
        const a = $('a[aria-current]', nav);
        if (!a) { on.style.opacity = 0; return; }
        if (on.style.opacity !== '1' || App.still) { on.style.transition = 'none'; requestAnimationFrame(() => { on.style.transition = ''; }); }
        on.style.opacity = 1; on.style.transform = `translateX(${a.offsetLeft}px) scaleX(${a.offsetWidth / 100})`;
        if (nav.scrollWidth > nav.clientWidth + 2) nav.scrollTo({ left: Math.max(0, a.offsetLeft - 16), behavior: App.reduced || App.still ? 'auto' : 'smooth' });
      }
      /* the y a part of the page is brought to: under the sticky line (--stick) and the row of chapters */
      const topOf = () => {
        const stick = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--stick')), d = getComputedStyle(band).display;
        return (isNaN(stick) ? 0 : stick) + (d === 'none' ? 0 : d === 'contents' ? row.offsetHeight : band.offsetHeight) + 12;
      };
      /* always: one screen for one address. Otherwise only when the part is out of sight or low in the window */
      function show(node, smooth, always) { if (!node) return; const r = node.getBoundingClientRect(), top = topOf(); if (always || r.top < top - 2 || r.top > innerHeight * .62) App.scrollTo(Math.max(0, scrollY + r.top - top), smooth); }

      /* how: the frame's {pop, first, same, y}. A screen put back (Back, Forward, a reload) is not scrolled here: the frame
         puts the reader where they were */
      function setSection(q, firstTime, how) {
        const sec = SEC[q.sec] || null, kept = !!(how.pop || (how.first && how.y != null));
        settle();
        st.sec = sec; st.item = sec && sec.id !== 'glossary' ? findItem(sec, q.item) : null; st.termAt = sec && sec.id === 'glossary' ? findTerm(q.item) : null; st.term = null;
        /* the chapter's name on the page, its content and the top of the page change together: no frame shows the old content
           under the new chapter's layout */
        const draw = () => { root.dataset.sec = sec ? sec.id : 'index'; if (sec) drawSection(main, sec, st); else drawIndex(main); drawHeads(band, sec); across(root, sec); if (!firstTime && !kept) window.scrollTo(0, 0); };
        if (firstTime) draw(); else App.move(null, draw);
        mark(sec);
        /* what arrives: the head, the plates where they stand in the page (not in the band), the rules */
        if (!firstTime) { const heads = $('.rules-heads', band); App.reveal([...$$('.rules-head > *', main), ...(getComputedStyle(band).display === 'contents' && !heads.hidden ? [heads] : []), ...$$('.rules-item, .rules-letter', main)].slice(0, 14), { stagger: 16, y: 8 }); }
        arrived = kept ? null : q; touched = false;
        if (kept) { place(q, false, true); if (!firstTime && how.y == null) window.scrollTo(0, 0); }
        else if (firstTime) requestAnimationFrame(() => { place(q, false); seeDef(); });       /* after the frame has put the page at its top */
        else place(q, false);
      }
      /* the part of a section the address names: scrolled to (unless `only`), and marked */
      function place(q, smooth, only) {
        $$('.rules-item.is-at', main).forEach(n => n.classList.remove('is-at'));
        if (!st.sec) return;
        let node = null;
        if (st.termAt) node = $('#rules-t-' + CSS.escape(st.termAt.id), main);
        else if (st.item) node = $(`.rules-item[data-item="${CSS.escape(st.item.id)}"]`, main);
        if (node && st.sec.flat && !(st.item && st.item.bare)) node.classList.add('is-at');
        if (!node && letterOf(q.at) && st.sec.id === 'glossary') {
          node = $('#rules-l-' + CSS.escape(letterOf(q.at)), main);
          if (node && !only) { App.scrollTo(Math.max(0, scrollY + node.getBoundingClientRect().top - topOf() + 4), smooth); const f = recent() && node.nextElementSibling && $('a', node.nextElementSibling); if (f) f.focus({ preventScroll: true }); }
          return;
        }
        if (node) { if (!only) show(node, smooth, true);
          /* the keys start from the rule the address names, not from a title that is out of sight */
          const f = document.activeElement; if (f && (f.id === 'stage' || (f.tagName === 'H1' && main.contains(f)))) { const t = $('.rules-tg', node) || $('a[href], button', node); if (t) t.focus({ preventScroll: true }); } }
      }
      /* a rule opens or closes in place, and the one that was open closes with it. The row acted on stays where it is: the page
         scrolls by what changed above it, in the same frame. Every other row travels from where it was. The body that opens is
         unclipped as the rows under it make room; the body that closes is gone at once (two layouts of one row are never shown
         together), and the rows under it come up. One clock and one easing, 200 to 300 ms, transform, opacity and clip only; a
         second gesture takes over. A screen put back (how.pop) is drawn as it rests. */
      let moving = [];
      const settle = () => { const m = moving; moving = []; m.forEach(a => { try { a.cancel(); } catch (e) { /* done */ } }); };
      const nodeOf = it => it ? $(`.rules-item[data-item="${CSS.escape(it.id)}"]`, main) : null;
      const shownEl = n => !!n && getComputedStyle(n).display !== 'none';
      function setItem(q, how) {
        const sec = st.sec, next = findItem(sec, q.item), was = st.item, kept = !!how.pop;
        if (sec.flat || sec.id === 'glossary') {
          st.item = sec.id === 'glossary' ? null : next; st.termAt = sec.id === 'glossary' ? findTerm(q.item) : null; place(q, true, kept);
          if (kept && how.y == null && !st.item && !st.termAt && !letterOf(q.at)) window.scrollTo(0, 0);      /* Back took the part or the letter away, and the entry kept no position */
          return;
        }
        if (next === was) { if (how.same && next) show(nodeOf(next), true, true); return; }
        const r = recent(), af = document.activeElement, focused = af && af.closest && main.contains(af) ? af.closest('.rules-item') : null;
        const acting = r ? r.closest('.rules-item') : null, anchor = acting || focused || nodeOf(was), key = anchor && anchor.dataset.item;
        const movers = () => [$('.rules-head', main), ...$$('.rules-item', main)].filter(Boolean), idOf = n => n.dataset.item || ' head';
        /* where everything is, as the eye has it (a move under way counts) */
        const first = new Map(movers().map(n => [idOf(n), n.getBoundingClientRect()]));
        settle();
        const wN = nodeOf(was), hadCells = !!wN && shownEl($('.rules-cells', wN));
        const old = {};
        for (const it of [was, next]) { const o = nodeOf(it); if (!o) continue; const n = el(itemHTML(it, it === next)); o.replaceWith(n); fill(n); old[it.id] = o; }
        st.item = next; st.term = null;
        const a2 = key && $(`.rules-item[data-item="${CSS.escape(key)}"]`, main);
        if (a2 && first.get(key) && !kept) window.scrollBy(0, a2.getBoundingClientRect().top - first.get(key).top);
        const nN = nodeOf(next), nW = nodeOf(was);
        if (!App.reduced && !App.still) {
          const last = new Map(movers().map(n => [idOf(n), n.getBoundingClientRect()]));
          let far = 0; last.forEach((b, id) => { const a = first.get(id); if (a) far = Math.max(far, Math.abs(a.top - b.top), Math.abs(a.height - b.height)); });
          const T = { duration: Math.round(Math.min(300, 200 + far * .1)), easing: 'cubic-bezier(.3,.72,.2,1)' }, run = (n, kf, o) => { const a = n.animate(kf, Object.assign({}, T, o)); moving.push(a); return a; };
          movers().forEach(n => { const a = first.get(idOf(n)), b = last.get(idOf(n)), dy = a && b ? a.top - b.top : 0; if (Math.abs(dy) >= 1) run(n, [{ transform: `translateY(${dy}px)` }, { transform: 'none' }]); });
          if (nN && old[next.id]) {
            const h0 = first.get(next.id).height, h1 = last.get(next.id).height;
            if (h1 > h0 + 1) run(nN, [{ clipPath: `inset(-2px -14px ${h1 - h0}px -14px)` }, { clipPath: 'inset(-2px -14px -2px -14px)' }]);
            /* where the list of provers stands in for the closed row's two states (the narrow layouts), it is there at once */
            const swap = !shownEl($('.rules-cells', nN));
            $$('.rules-r, .rules-hb, .rules-onward', nN).forEach(n => { if (!(swap && n.classList.contains('rules-hb'))) run(n, [{ opacity: 0 }, { opacity: 1 }], { easing: 'ease-out' }); });
          }
          /* the closed row: what it adds to the opened one (its states, where the opened rule had put them away) arrives in 120 ms */
          if (nW && old[was.id] && !hadCells) { const c = $('.rules-cells', nW); if (c) run(c, [{ opacity: 0 }, { opacity: 1 }], { duration: 120, easing: 'ease-out' }); }
        }
        if (nN && !acting && !kept) show(nN, true, true);
        if (acting && a2) { const tg = $('.rules-tg', a2); if (tg) { tg.focus({ preventScroll: true }); acted = tg; } }
      }
      function closeDef() { const d = $('.rules-def', main); if (!d) return null; const from = d._from; d.remove(); if (from && from.isConnected) from.setAttribute('aria-expanded', 'false'); return from; }
      /* a definition that fails never leaves the view half drawn */
      const setTerm = (id, from) => { try { openTerm(id, from); } catch (e) { console.error(e); } };
      function openTerm(id, from) {
        const t = id ? (LET[id] || findTerm(id)) : null, open = $('.rules-def', main);
        if (open && t && open.dataset.def === t.id && (!from || open._from === from)) { st.term = t.id; return; }
        closeDef(); st.term = t ? t.id : null;
        if (!t) return;
        const sel = `.term[data-term="${CSS.escape(t.id)}"]`, a = from || $('.rules-item.is-open ' + sel, main) || $(sel, main);
        if (!a) return;
        const d = el(defHTML(t)); d._from = a; a.setAttribute('aria-expanded', 'true');
        defPut(a, d);
        $('.rules-defx', d).addEventListener('click', () => { App.go(addr(), { replace: true }); if (a.isConnected) a.focus({ preventScroll: true }); });
        if (!cold) defIn(d);                                           /* a screen drawn for the first time rests: nothing arrives */
        if (!App.still) App.scrollTo(d, !cold, { block: 'nearest' });
      }
      /* a term the address opened is in sight once the page is placed */
      const seeDef = () => { const d = $('.rules-def', main); if (d && !touched) App.scrollTo(d, false, { block: 'nearest' }); };
      const addr = term => { const sec = st.sec, base = !sec ? H('rules') : sec.id === 'glossary' ? H('glossary', st.termAt && st.termAt.id) : st.item ? itemHref(st.item) : secHref(sec); return base + (term ? '?term=' + encodeURIComponent(term) : ''); };

      let fromTerm = null;
      root.addEventListener('click', e => {
        if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        /* a term opens here, under its paragraph, in place of a move to the glossary */
        const t = e.target.closest('a.term[data-term]');
        if (t && main.contains(t)) {
          e.preventDefault(); e.stopPropagation();
          const open = $('.rules-def', main), same = open && open._from === t;
          fromTerm = same ? null : t;
          if (!same && st.term === t.dataset.term) { setTerm(t.dataset.term, t); fromTerm = null; return; }      /* the same term, named elsewhere: the address does not change */
          App.go(addr(same ? null : t.dataset.term), { replace: true });
          return;
        }
        /* a move inside this chapter (a rule opened or closed, a part, a letter, a term of the glossary) is not a step of the
           history: the address is replaced. The address already shown, asked again, is told to the view as it is (how.same). */
        const a = e.target.closest('a[href^="#/"]'); if (!a || a.target === '_blank' || a.classList.contains('crumb')) return;
        const href = a.getAttribute('href'), q = read(routeOf(href));
        if (!q || (q.sec || null) !== (st.sec ? st.sec.id : null)) return;
        e.preventDefault();
        App.go(href, App.href(href) === (location.hash || '#/') ? { from: a } : { replace: true, from: a });
      });
      /* arrows walk the rules of a list */
      root.addEventListener('keydown', e => {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        const tg = e.target.closest && e.target.closest('.rules-nm a'); if (!tg) return;
        const all = $$('.rules-nm h2 a', main), n = all[all.indexOf(tg) + (e.key === 'ArrowDown' ? 1 : -1)];
        if (n) { e.preventDefault(); n.focus(); }
      });
      App.keys({ Escape: () => { if (st.term) { const from = $('.rules-def', main) && $('.rules-def', main)._from; App.go(addr(), { replace: true }); if (from && from.isConnected) from.focus({ preventScroll: true }); return; } App.back(); } });

      /* the window changed size, or the faces landed: the line under the chapter, and on a cold arrival the rule the address names */
      App.onLayout(why => { mark(st.sec); if (why === 'fonts' && arrived && !touched) { place(arrived, false); seeDef(); } });

      let cold = !!how.first;
      setSection(p, true, how);
      if (p.term) setTerm(p.term);
      cold = false;
      if (!how.first) App.reveal($$('.rules-row > .crumb, .rules-secs a', band), { stagger: 14, y: 4 });
      return {
        update(q, route, how) {
          how = how || {};
          const sec = SEC[q.sec] || null;
          if (sec !== st.sec) { setSection(q, false, how); if (q.term) setTerm(q.term); const h1 = $('h1', main); if (h1) h1.focus({ preventScroll: true }); return; }
          if (sec) setItem(q, how);
          if (how.same && !q.item && !letterOf(q.at)) App.scrollTo(0, true);       /* the chapter shown, asked again: its top */
          const from = fromTerm && fromTerm.isConnected ? fromTerm : null; fromTerm = null;
          if ((q.term || null) !== st.term || (q.term && !$('.rules-def', main)) || from) setTerm(q.term, from);
        },
        unmount() { settle(); TOUCH.forEach(t => removeEventListener(t, touch, true)); },
      };
    },
  });

  /* ================= Autoresearch: a page beside the board, not a rule ================= */
  App.view('autoresearch', {
    place: null,                                                  /* reached from the foot: no place of the bar is lit */
    match(route) { return route.path[0] === 'autoresearch' ? {} : null; },
    canon() { return H('autoresearch'); },
    title() { return R.autoresearch.title; },
    up() { return '#/'; },
    mount(stage, p, from, how) {
      how = how || {};
      const A = R.autoresearch, M = A.mock, ctx = () => ({ seen: new Set(), cards: new Set() });
      const CELL = { ca: 'is-yes', cr: 'is-no', ck: 'is-kept', crun: 'is-run' };
      /* the last squares of the strip are the rows of the table: square i is try i + 1 */
      const nOf = i => { const r = M.rows.find(r => +r.n === i + 1); return r ? r.n : ''; };
      const mock = `<figure class="rules-mock sheet" role="group" aria-label="${esc(M.label)}">
        <p class="rules-mock-bar"><span class="d">${esc(M.app)}</span><span class="label">${M.path}</span><span class="tag">${esc(M.note)}</span></p>
        <div class="rules-mock-in"><div class="rules-mock-task"><p class="label">${esc(M.heads[0])}</p><p class="rules-mock-st">${M.statement}</p><p class="label">${esc(M.heads[1])}</p><pre class="rules-code scroll">${esc(M.code)}</pre>
          <dl class="ledger">${M.facts.map(f => `<div><dt>${esc(f.k)}</dt><dd>${esc(f.v)}</dd></div>`).join('')}</dl></div>
        <div class="rules-mock-loop"><p class="label">${esc(M.heads[2])}</p><p class="rules-mock-cells" aria-hidden="true">${M.cells.map((c, i) => `<span><i class="${CELL[c] || ''}"></i>${nOf(i) ? `<b>${esc(nOf(i))}</b>` : ''}</span>`).join('')}</p>
          <div class="rules-mock-tw scroll"><table class="ledger rules-mock-t"><thead><tr>${M.head.map((x, i) => `<th>${i === 0 || i === M.head.length - 1 ? `<span class="sr">${esc(x)}</span>` : esc(x)}</th>`).join('')}</tr></thead>
          <tbody>${M.rows.map(r => `<tr class="is-${esc(r.state)}"><td class="n">${esc(r.n)}</td><td>${esc(r.variant)}</td><td><span class="rules-verdict">${esc(r.verdict)}</span></td>${r.nil.map(x => `<td>${x ? `<span class="rules-nil">${esc(r.nil_words)}</span>` : ''}</td>`).join('')}<td>${r.kept ? `<span class="tag">${esc(r.kept)}</span>` : ''}</td></tr>`).join('')}</tbody></table></div></div></div></figure>`;
      const items = A.parts.map(p => `<section class="rules-item is-flat" data-item="${esc(p.id)}"><div class="rules-nm"><h2 class="h3">${esc(p.name)}</h2></div><div class="rules-rest">${lay(rowsOf({ sec: { id: 'autoresearch' }, blocks: p.blocks }, ctx(), []), 1)}</div></section>`).join('');
      const root = el(`<div class="page rules" data-sec="autoresearch"><div class="rules-main"><a class="crumb" href="#/">Provers</a><header class="rules-head is-auto"><h1 class="h1" data-autofocus tabindex="-1">${esc(A.title)}</h1><p class="rules-headside"><span class="tag">${esc(A.soon)}</span></p><div class="rules-lead"><p class="prose">${rich(esc(A.summary), ctx())}</p></div></header>${mock}<div class="rules-list">${items}</div></div></div>`);
      stage.append(root);
      const main = $('.rules-main', root);
      const close = () => { const d = $('.rules-def', main); if (!d) return null; const f = d._from; d.remove(); f.setAttribute('aria-expanded', 'false'); return f; };
      root.addEventListener('click', e => {
        const t = e.target.closest('a.term[data-term]'); if (!t || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault(); e.stopPropagation();
        if (close() === t) return;
        const tm = findTerm(t.dataset.term); if (!tm) return;
        const d = el(defHTML(tm)); d._from = t; t.setAttribute('aria-expanded', 'true'); defPut(t, d);
        $('.rules-defx', d).addEventListener('click', () => { close(); t.focus({ preventScroll: true }); });
        defIn(d);
        App.scrollTo(d, true, { block: 'nearest' });
      });
      App.keys({ Escape: () => { const f = close(); if (f) { f.focus({ preventScroll: true }); return; } App.back(); } });
      if (!how.first) App.reveal($$('.rules-main > .crumb, .rules-head > *, .rules-mock, .rules-item', main), { stagger: 24, y: 8 });
      return { unmount() {} };
    },
  });
})();
