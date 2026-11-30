/* prover.js: a prover's page at full depth. Route: #/p/<id>[/<section>[/<item>]].
   The card is held beside a data sheet of six sections (Criteria, Statement, Checks, Cost, Fidelity, Sessions).
   Every figure, state, grade and count, at rest and opened, is read from IP (the board's record of the prover) and VIEW (its
   full row) through one formatter. data/prover.js (PROVER_DATA, written by the site build) holds sentences only: where one
   needs a figure it holds a slot this file fills from the record, and a sentence written for another state of the record is
   not printed. A section with no record says so where its table would stand. */
(function () {
  'use strict';
  const { esc, el } = App, IP = window.IP, VIEW = window.VIEW || {}, DATA = window.PROVER_DATA || {};
  const val = o => (o && typeof o === 'object' && 'v' in o) ? o.v : o;
  /* the page's one formatter: four significant figures, a zero is 0, a count is a whole number */
  const sig = (v, n) => Number(v) === 0 ? '0' : IP.sig(v, n), count = v => Math.round(Number(v)).toLocaleString('en-US');
  const plain = v => String(Number(Number(v).toPrecision(3)));
  const SECTIONS = [['criteria', 'Criteria'], ['statement', 'Statement'], ['checks', 'Checks'], ['cost', 'Cost'], ['fidelity', 'Fidelity'], ['sessions', 'Sessions']];
  const STATE = { held: ['passed', 'green'], failed: ['failed', 'red'], undecided: ['not decided', 'hollow'] };
  const CAUSE = { 'not run': 'not run yet' };
  const WHY = { missing_input: 'not measured', not_applicable: 'not applicable' };
  /* where the site's own anchors lead here */
  const CHECK_IDS = ['run', 'model', 'prompt', 'reply', 'no_weight_file', 'fidelity', 'passed', 'cause-not-run'];
  const CRIT_IDS = ['unforgeable', 'weights_hidden', 'faithful_model', 'machine_checked', 'no_trusted_party', 'reading'];
  const PAGE_ANCHOR = { checks: 'checks', fidelity: 'fidelity', scope: 'criteria', proved: 'fidelity', tokens: 'cost', sides: 'cost', 'one-time': 'cost', parts: 'cost', glyph: 'criteria', statement: 'statement', sessions: 'sessions' };
  const RULES = { criteria: ['criteria'], statement: ['checks', 'what-we-test'], checks: ['checks'], cost: ['figures'], fidelity: ['figures', 'fidelity-figure'], sessions: ['compare', 'the-figure'] };
  const LEARN = { criteria: 'criteria', statement: 'statement', checks: 'run-check', cost: 'proving', fidelity: 'fidelity', sessions: 'one-time-work' };
  /* what opens in each section: its state rides in the address (#/p/<id>/<section>/<item>). A criterion is its own slug, with -evidence or -why. */
  const ITEMS = { statement: ['claim-card'], checks: ['records'], cost: ['hardware'], fidelity: ['copies'] };
  const itemOk = (s, section, item) => section === 'criteria' ? item === 'scope' || s.criteria.some(c => App.slug(c.name) === item.replace(/-(evidence|why)$/, '')) : (ITEMS[section] || []).includes(item);
  /* the sixth check is the Fidelity check, as the card's back names it: Fidelity alone is the criterion */
  const checkName = c => c.id === 'fidelity' ? 'Fidelity check' : c.name;

  const viewRung = s => (VIEW.rungs || []).find(r => r.id === s.rung) || null;
  const viewRow = s => { const r = viewRung(s); return (r && r.rows.find(x => x.system === s.id)) || null; };
  const blob = path => `${VIEW.repository}/blob/${VIEW.link_ref || 'main'}/${String(path).replace(/\/$/, '')}`;
  /* three kinds of link on the page: .lnk leads to a place of the site, .term is a word of the glossary or a rule, .ext leaves the site */
  /* a link named like others on the page (source, record, manifest) says which one it is to a screen reader: label */
  const out = (href, text, cls, label) => `<a class="${cls || 'ext'}" href="${esc(href)}" target="_blank" rel="noopener noreferrer"${label ? ` aria-label="${esc(label)}"` : ''}>${text}</a>`;
  const rec = (path, text, label) => out(blob(path), text || 'record', null, label);
  const gpuOf = s => (s.machine && s.machine.gpu_model && s.machine.gpu_model[0]) || (s.rungRef.serving.gpu_model || 'GPU').replace(/^NVIDIA /, '');
  const short = (c, n) => String(c || '').slice(0, n || 7);
  const plural = (n, one, many) => `${count(n)} ${n === 1 ? one : many || one + 's'}`;
  const sup = t => esc(t).replace(/\^(-?)(\d+)/g, (m, neg, d) => `<sup>${neg ? '−' : ''}${d}</sup>`);
  /* "2026-11-11-flashprove-…-hosted-1" is printed "2026-11-11 · 1", as the site does */
  const runName = id => { const m = /^(\d{4}-\d\d-\d\d)-.*?-(\d+)$/.exec(String(id)); return m ? `${m[1]} · ${m[2]}` : String(id); };
  const runDir = path => { const m = /^(.*\/(\d{4}-\d\d-\d\d-[^/]+))\//.exec(String(path) + '/'); return m ? m[2] : null; };

  /* ---------- figures ---------- */
  /* '40.85', '×' -> the frame's .fig; a unit is always there. On this page a quantity keeps the card's unit: the GPU time,
     the size and the time of one reply are GPU-s, MB and s (the table of each figure's record keeps the stored units). */
  const fig = (num, unit, cls) => `<span class="fig${cls ? ' ' + cls : ''}"><b>${esc(num)}</b>${unit === '×' ? '<i class="x">×</i>' : unit ? `<i>${esc(unit)}</i>` : ''}</span>`;
  const UNIT = {
    x: { u: '×', f: v => v }, gpus: { u: 'GPU-s', f: v => v }, gpuh: { u: 'GPU-h', f: v => v / 3600 }, mb: { u: 'MB', f: v => v / 1e6 },
    s: { u: 's', f: v => v }, pct: { u: '%', f: v => v }, usd: { u: 'USD', f: v => v }, usd1: { u: 'USD', f: v => v }, gb: { u: 'GB', f: v => v * 1.048576 / 1000 },
    tok: { u: 'tokens/s', f: v => v }, rate: { u: 'replies/GPU-s', f: v => v }, tokens: { u: 'tokens', f: v => v }, gput: { u: 'GPU-s/reply token', f: v => v }, nats: { u: 'nats/token', f: v => v },
  };
  const num = (v, kind) => sig(UNIT[kind].f(v));
  const nilWord = o => (o && o.why && WHY[o.why]) || 'not measured';
  const figOf = (o, kind, cls, unit) => { const v = val(o); return v == null ? `<span class="fig is-nil${cls ? ' ' + cls : ''}"><b>${esc(nilWord(o))}</b></span>` : fig(num(v, kind), unit || UNIT[kind].u, cls); };
  /* n and range: "n = 3 · 40.69 to 41.11×". Two ends that print alike say how close they are; a measured zero has no range. */
  function span(o, kind, opts) {
    opts = opts || {}; if (!o || val(o) == null) return '';
    const u = opts.unit || UNIT[kind].u, tail = u === '×' ? '×' : ' ' + u, bits = [];
    if (o.n != null && opts.n !== false) bits.push(`n = ${o.n}`);
    if (o.min != null && o.max != null && !(o.min === 0 && o.max === 0)) {
      const a = num(o.min, kind), b = num(o.max, kind), dec = (a.split('.')[1] || '').length;
      bits.push(a === b ? `range under ${dec ? '0.' + '0'.repeat(dec - 1) + '1' : '1'}${tail}` : `${a} to ${b}${tail}`);
    }
    return bits.join(' · ');
  }
  /* a GPU time restated as the card states it: "= 40.85× serving it". The multiple is the board's, never computed here. */
  const eq = o => val(o) == null ? '' : `<p class="prover-eq">= ${fig(sig(val(o)), '×')}<span>serving it</span></p>`;
  /* a count in an upper-cased caption keeps its lower-case n */
  const nIs = n => `<span class="u">n</span> = ${esc(n)}`;
  /* one figure with its name, its n and range, and a note: the unit of the data sheet */
  function cell(label, o, kind, opts) {
    opts = opts || {};
    const sub = opts.sub != null ? opts.sub : span(o, kind, opts);
    return `<div class="prover-cell${opts.cls ? ' ' + opts.cls : ''}"${opts.part ? ` data-part="${opts.part}"` : ''}>
      <p class="label">${label}</p><p class="prover-cell-fig">${figOf(o, kind, opts.size || 'is-m', opts.unit)}</p>${opts.eq || ''}
      ${sub ? `<p class="prover-sub">${esc(sub)}</p>` : ''}${opts.note ? `<p class="prover-note">${opts.note}</p>` : ''}</div>`;
  }
  /* a figure of VIEW ({value, unit, n, stats}) in the unit the page prints that quantity in */
  const VUNIT = { ratio: ['×', 1], 'gpu_s/request': ['GPU-s/reply', 1], 'gpu_s/token': ['GPU-s/reply token', 1], gpu_s: ['GPU-h', 1 / 3600], 'USD/request': ['USD/reply', 1], USD: ['USD', 1], 'USD/gpu_hour': ['USD/GPU-h', 1],
    's/request': ['s/reply', 1], 'B/request': ['MB/reply', 1e-6], 'token/gpu_s': ['tokens/s per GPU', 1], 'request/gpu_s': ['replies/GPU-s', 1], count: ['replies', 1], '%': ['%', 1], MiB: ['GB', 1.048576 / 1000], 'nat/token': ['nats/token', 1] };
  function vfig(f) {
    if (!f || f.value == null) return null;
    const m = VUNIT[f.unit] || [f.unit || '', 1], p = v => f.unit === 'count' ? count(v) : sig(v * m[1]), st = f.stats;
    return { num: p(f.value), unit: m[0], range: st && st.min != null && st.max != null ? (p(st.min) === p(st.max) ? '' : `${p(st.min)} to ${p(st.max)}`) : '', n: f.n };
  }

  /* ---------- links ---------- */
  function resolve(root, s) {
    root.querySelectorAll('a[data-to]').forEach(a => {
      const [page, anchor] = a.dataset.to.split('#'); let href = null;
      if (page === 'glossary') href = App.term(anchor);
      else if (page === 'checks') href = CHECK_IDS.includes(anchor) ? App.rule('checks', anchor) : CRIT_IDS.includes(anchor) ? App.rule('criteria', anchor) : App.rule('figures', anchor);
      else if (page === 'model') href = App.model(anchor);
      else if (page === 'mandate') href = App.href('about');
      else if (page === 'page') href = App.prover(s.id, PAGE_ANCHOR[anchor] || (/^ck-/.test(anchor) ? 'checks' : null));
      else if (page === 'statement') href = App.href(['learn', 'read', 'statement']);
      else href = App.href(['learn', 'read', page]);
      a.setAttribute('href', href); a.removeAttribute('data-to'); a.classList.add(page === 'glossary' || page === 'checks' ? 'term' : 'lnk');
    });
    /* the site's own table of stated bounds: a name for the table, and for each of its links the row and the column it stands in */
    root.querySelectorAll('.prover-x table[data-c~="scard"]').forEach(t => {
      const heads = [...t.querySelectorAll('thead tr > *')].map(h => h.textContent.trim()); t.setAttribute('aria-label', 'Stated security, one row a property');
      t.querySelectorAll('tbody tr').forEach(tr => { const rh = tr.querySelector('th'); [...tr.children].forEach((c, i) => c.querySelectorAll('a').forEach(a => a.setAttribute('aria-label', `${a.textContent.trim()}: ${rh ? rh.textContent.trim() + ', ' : ''}${heads[i] || ''}`))); });
    });
    /* an extracted link that leaves the site is drawn as every other one; a quote keeps its own form */
    root.querySelectorAll('.prover-x a[href^="http"]').forEach(a => { if (!/\bqt\b/.test(a.dataset.c || '')) a.classList.add('ext'); });
    return root;
  }
  const term = (word, text, label) => `<a class="term" href="${App.term(word)}"${label ? ` aria-label="${esc(label)}"` : ''}>${esc(text || word)}</a>`;
  const rule = (section, item, text, label) => `<a class="term" href="${App.rule(section, item)}"${label ? ` aria-label="${esc(label)}"` : ''}>${esc(text)}</a>`;
  /* extracted words of the site, kept as they are */
  const W = html => App.words(html || '');                    /* the site's words, its retired ones changed when drawn */
  const X = (html, cls) => `<div class="prover-x${cls ? ' ' + cls : ''}">${W(html)}</div>`;
  const none = words => `<p class="prover-none empty">${esc(words)}</p>`;
  const noRecord = (s, what) => none(`The board holds no ${what} for this prover`);
  /* a sentence of data/prover.js with its slots filled from the record; null when a slot has no record */
  const fill = (text, ctx) => { let ok = true; const o = String(text || '').replace(/\{(\w+)\}/g, (m, k) => { if (ctx[k] == null) { ok = false; return ''; } return ctx[k]; }); return ok && o ? o : null; };
  /* an extracted passage says which record it was read from (the file's name: its path is the link) */
  const readFrom = path => path ? `<p class="prover-from"><span class="label">Read from</span> ${rec(path, esc(String(path).split('#')[0].split('/').pop()), `record ${path}`)}</p>` : '';
  const cap = t => String(t).charAt(0).toUpperCase() + String(t).slice(1);

  /* ---------- SVG: plots are drawn in percent of their own width, so they hold at any width with type at its true size ---------- */
  const pc = v => (Math.round(v * 1e4) / 100) + '%';
  const svg = (h, inner, label, cls) => `<svg class="prover-plot${cls ? ' ' + cls : ''}" width="100%" height="${h}" role="img" aria-label="${esc(label)}">${inner}</svg>`;
  function logScale(lo, hi) {
    const a = Math.floor(Math.log10(lo) + 1e-9), b = Math.ceil(Math.log10(hi) - 1e-9), ticks = [];
    for (let e = a; e <= b; e++) ticks.push(e);
    return { at: v => (Math.log10(v) - a) / (b - a), ticks, word: e => sig(Math.pow(10, e), 1) };
  }
  const grid = (sc, h) => sc.ticks.map(e => { const x = (e - sc.ticks[0]) / (sc.ticks.length - 1); return `<line class="prover-grid-l" x1="${pc(x)}" x2="${pc(x)}" y1="0" y2="${h}"/>`; }).join('');
  function axis(sc, unitWords) {
    const n = sc.ticks.length - 1;
    /* with many decades every other one is named, the last always */
    return svg(26, sc.ticks.map((e, i) => `${n < 5 || (n - i) % 2 === 0 ? `<text class="prover-tick" x="${pc(i / n)}" y="12" text-anchor="${i === 0 ? 'start' : i === n ? 'end' : 'middle'}">${esc(sc.word(e))}</text>` : ''}<line class="prover-tick-l" x1="${pc(i / n)}" x2="${pc(i / n)}" y1="19" y2="26"/>`).join(''), unitWords, 'is-axis');
  }
  /* a square mark at x, hollow or solid; drawn with a nested svg so that its place is a percentage and its size is in px */
  const mark = (x, y, solid, size) => { const z = size || 11; return `<svg x="${pc(x)}" y="${y - z / 2}" width="1" height="1" overflow="visible"><rect class="prover-mark${solid ? ' is-solid' : ''}" x="${-z / 2}" y="0" width="${z}" height="${z}"/></svg>`; };
  /* the two hatches of the page's drawings: one-time work (as the Learn drawing prints it) and writing */
  const DEFS = `<svg class="prover-defs" width="0" height="0" aria-hidden="true"><defs>
    <pattern id="prover-h-once" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="1" height="6" fill="#fff" opacity=".55"/></pattern>
    <pattern id="prover-h-gen" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect class="prover-h-gen" width="1" height="7"/></pattern></defs></svg>`;

  /* ================= the head ================= */
  /* one shape for every prover: how many of our checks passed, then how many did not and why. Which ones: the Checks table. */
  function standingWords(s) {
    const n = s.checks.length, held = s.checks.filter(c => c.state === 'held').length, failed = s.checks.filter(c => c.state === 'failed').length;
    const open = s.checks.filter(c => c.state !== 'held' && c.state !== 'failed');
    const rest = [failed ? `${failed} failed` : '', open.length ? `${open.length} ${open.every(c => c.cause === 'not run') ? 'not run yet' : 'not decided'}` : ''].filter(Boolean);
    return esc(`${held} of our ${n} checks passed${rest.length ? ', ' + rest.join(', ') : ''}`);
  }
  function modelWords(r) {
    const t = r.parameters_total, a = r.parameters_active;
    return `${esc(r.publisher)} · ${a && a !== t ? `Mixture of experts, ${IP.params(t)} total, ${IP.params(a)} active` : `Dense, ${IP.params(t)}`}`;
  }
  /* a position counts among the provers that have one; a prover that passed and is not ranked says so, with the board's reason */
  function rankWords(s, row) {
    const list = s.rungRef.systems, placed = list.filter(x => x.position != null).length, all = list.filter(x => x.passed).length;
    if (s.position != null && placed < 2) return '';   /* one prover placed on this model: no place to print, as on the card */
    if (s.position != null) return `<p class="prover-rank" data-part="position"><b>${esc(s.position)}</b><span class="d">of ${placed} ${placed === all ? 'passed' : 'ranked'}</span></p>`;
    if (s.passed) return `<p class="prover-rank is-none"><span class="d">Passed, not ranked${row && row.unranked_reason ? ': ' + esc(row.unranked_reason) : ''}</span></p>`;
    return '';
  }
  function head(s) {
    const r = s.rungRef, row = viewRow(s), sys = (VIEW.systems || {})[s.id] || null, gpu = gpuOf(s), n = s.sessions ? s.sessions.length : 0;
    const served = val(r.serving.gpu_s), gen = val(s.generation_gpu_s), prov = val(s.proving_gpu_s);
    const baseCause = served == null ? r.serving.cause : null, cause = baseCause ? `<p class="prover-sub">${esc(baseCause)}</p>` : '';
    const px = val(s.proving_x), tx = val(s.total_x), per = `${plural(s.replies_per_proof, 'reply', 'replies')} per proof`;
    /* the card's own figure first, with what the card does not print (its n, its range); then the other multiple, one size down */
    const lead = px == null
      ? `<p class="label">${rule('figures', 'proving', 'Proving vs serving')}</p><p class="prover-claim-fig">${figOf(s.proving_x, 'x', 'is-l')}</p>${cause}<p class="prover-terms" data-part="replies-per-proof">${esc(per)}</p>`
      : `<p class="label">${rule('figures', 'proving', 'Proving one reply costs')}</p>
        <p class="prover-claim-fig">${fig(sig(px), '×', 'is-l')}<span class="label">serving it</span></p>
        <p class="prover-terms">${esc(span(s.proving_x, 'x'))}</p><p class="prover-terms" data-part="replies-per-proof">${esc(per)}</p>`;
    const sum = tx != null && gen != null && prov != null && served != null ? `<p class="prover-sub">${App.nb(esc(`${num(gen, 'gpus')} GPU-s writing + ${num(prov, 'gpus')} GPU-s proving, over ${num(served, 'gpus')} GPU-s serving`))}</p>` : '';
    const rate = val(s.tokens_per_gpu_s) != null ? `<p class="prover-sub">${esc(sig(val(s.tokens_per_gpu_s)))} proved tokens/s per ${esc(gpu)}</p>` : '';
    const total = tx == null
      ? `<p class="label">${rule('figures', 'multiple', 'Cost vs serving')}</p><p class="prover-claim-fig">${figOf(s.total_x, 'x', 'is-m')}</p>${cause}${rate}`
      : `<p class="label">${rule('figures', 'multiple', 'Writing a reply this prover’s way, then proving it, costs')}</p>
        <p class="prover-claim-fig">${fig(sig(tx), '×', 'is-m')}<span class="label">serving it</span></p><p class="prover-sub">${esc(span(s.total_x, 'x'))}</p>${sum}${rate}`;
    const pin = sys && sys.pin, facts = [];
    facts.push(['Model', `<a class="lnk" href="${App.model(r.id)}">${esc(r.model).replace(/(\S+-\S+)/g, '<span class="prover-nw">$1</span>')}</a><span class="prover-sub">${modelWords(r)}</span>`, 'model']);
    if (s.repo) facts.push(['Source', `${out(pin ? pin.url : `https://github.com/${s.repo}/tree/${s.commit}`, esc(s.repo) + (pin ? ` #${esc(pin.pull)}` : ''))}<span class="prover-sub">at commit ${esc(short(s.commit))}</span>`, 'imprint']);
    else facts.push(['Source', `<span class="muted">not stated</span>`, 'imprint']);
    if (sys && sys.paper) facts.push(['Paper', out(sys.paper, 'PDF, at the pinned commit')]);
    facts.push(['Scope', `${term('further reply', 'one more proved reply')}, after the one-time work<span class="prover-sub">${n ? `${plural(n, 'session')} · ` : ''}${esc(IP.request.prompt_tokens)} prompt tokens, ${esc(IP.request.output_tokens)} reply tokens, ${esc(IP.request.decoding)}</span>`]);
    if (pin) facts.push(['Version', `${out(pin.url, 'PR #' + esc(pin.pull))}${pin.merged ? '' : ' · not merged upstream'}${pin.by_owner ? ` · <a class="lnk" href="${App.href('about')}">by this project’s owner</a>` : ''}
      <span class="prover-sub">upstream ${esc(short(pin.upstream_commit))}: ${esc(pin.upstream_outcome)} (${rec(pin.record)})</span>`, 'pin', 'is-wide']);
    return `<header class="prover-head">
      <div class="prover-title"><h1 class="h1 prover-name">${esc(s.name)}</h1>${rankWords(s, row)}
        <p class="prover-standing" data-part="standing">${App.standing(s)}<span>${standingWords(s)}</span></p></div>
      <div class="prover-claims">
        <div class="prover-claim is-lead" data-part="proving">${lead}</div>
        <div class="prover-claim is-total" data-part="total">${total}</div>
      </div>
      <dl class="prover-facts">${facts.map(f => `<div${f[2] ? ` data-part="${f[2]}"` : ''}${f[3] ? ` class="${f[3]}"` : ''}><dt class="label">${f[0]}</dt><dd>${f[1]}</dd></div>`).join('')}</dl>
    </header>`;
  }

  /* ================= sections ================= */
  const secHead = (s, key, name, meta) => `<header class="prover-sh"><h2 class="h2" id="prover-h-${key}" tabindex="-1">${name}</h2>
    <p class="prover-sh-to"><a class="lnk" href="${App.rule.apply(null, RULES[key])}" aria-label="Rules: ${name.toLowerCase()}">Rules</a><a class="lnk" href="${App.learn(LEARN[key], s.id)}" aria-label="Learn: ${name.toLowerCase()}">Learn</a></p></header>${meta ? `<div class="prover-meta">${meta}</div>` : ''}`;
  /* a part of a section that opens: one gesture down. Its state rides in the address (#/p/<id>/<section>/<item>). */
  /* a fold the page itself opens (an address, Back) is drawn open and still; the reader's own gesture plays its arrival (prover.css) */
  const fold = (key, item, summary, body, open) => `<details class="disclosure prover-fold${open ? ' is-still' : ''}" data-item="${key}/${item}"${open ? ' open' : ''}><summary><span class="prover-fold-s">${summary}</span></summary><div class="prover-fold-b">${body}</div></details>`;
  const kvRow = (k, v) => v ? `<div><dt class="label">${k}</dt><dd>${v}</dd></div>` : '';

  /* ----- criteria ----- */
  const STEPS = [['amber_lower', 'Partly met'], ['amber_upper', 'Mostly met'], ['green', 'Met']];
  const stepRank = c => c.ink === 'green' ? 3 : c.step === 'amber_upper' ? 2 : c.step === 'amber_lower' ? 1 : 0;
  /* the grades in their one order: the four of the scale, then the three that are off it. No sign between them: a gap. */
  const SCALE = [['Met', 'is-green'], ['Mostly met', 'is-amber'], ['Partly met', 'is-amber is-lower'], ['Not met', 'is-red']], OFF_SCALE = [['Not stated', 'is-red is-open'], ['Failed', 'is-red'], ['Not decided', 'is-hollow']];
  const gradeMark = g => `<a class="mark" href="${App.term(g[0])}">${App.cell(g[1])}<b>${g[0]}</b></a>`;
  const COUNTS = [['quotes', 'Publisher’s quotes at {commit}'], ['forms', 'Zero knowledge, as stated'], ['visible', 'What stays visible'], ['notes', 'Our reading notes'], ['docs', 'Documents checked']];
  function criteria(s, open) {
    const d = DATA[s.id] && DATA[s.id].criteria, row = viewRow(s), vr = viewRung(s);
    const scale = `<div class="prover-scale"><span class="prover-scale-g"><span class="label">Grades</span>${SCALE.map(gradeMark).join('')}</span><span class="prover-scale-g">${OFF_SCALE.map(gradeMark).join('')}</span></div>`;
    const rows = s.criteria.map((c, ci) => {
      const g = (row && row.glyph && row.glyph.find(x => x.id === c.id)) || null, slug = App.slug(c.name), isOpen = !!open && (open === slug || open.indexOf(slug + '-') === 0);
      const have = stepRank(c), need = STEPS.map(st => g ? ((g.to_met || []).find(t => t.to === st[0]) || { items: [] }).items : []), missing = need.reduce((a, l) => a + l.length, 0);
      /* the sentences of the file are printed only for the record they were written for */
      let x = d && d.rows.find(r => r.id === c.id);
      if (x && !(g && x.for_step === g.step && x.for_grade === c.grade && x.steps.every((t, i) => t.length === need[i].length))) x = null;
      const f = (g && g.facts) || {}, items = need.reduce((a, l) => a.concat(l), []), exp = items.find(i => i.need === 'exponent'), fit = items.find(i => i.need === 'fitted');
      const ctx = { batch: s.replies_per_proof, fitted: fit ? fit.k : null, floor: exp ? exp.floor : null, term: exp && exp.terms && exp.terms.length === 1 ? exp.terms[0] : null, bound: f.expression ? sup(f.expression) : null,
        docs: g && g.sources && g.sources.length ? g.sources.length : null, upper: f.upper ? sig(f.upper.value) : null, green: f.green ? sig(f.green.value) : null, mean: f.mean != null ? sig(f.mean) : null, commit: short(s.commit) };
      const n = g ? { quotes: (g.quotes || []).length, forms: (g.forms || []).length, visible: (g.visible || []).length, notes: (g.read_facts || []).length, docs: (g.sources || []).length } : {};
      const counts = COUNTS.filter(k => n[k[0]]).map(k => `${fill(k[1], ctx)} (${k[0] === 'visible' && g.visible_at_least ? 'at least ' : ''}${n[k[0]]})`);
      const track = g ? `<div class="prover-track" aria-label="${esc(STEPS.map((st, i) => `${st[1]}: ${have > i ? 'reached' : need[i].length + ' missing'}`).join('. '))}">${STEPS.map((st, i) => `<span class="prover-tk${have > i ? ' is-has' : ''}"><span class="label">${st[1]}</span><span class="prover-tk-b">${'<i></i>'.repeat(have > i ? 0 : need[i].length)}</span></span>`).join('')}</div>` : '';
      /* what the evidence holds, in one line: it opens the row at its evidence */
      const countsWords = counts.map(esc).join(' · ');
      const countsLine = counts.length ? `<p class="prover-sub prover-counts"${isOpen ? ' hidden' : ''}>${x && x.evidence ? `<a class="lnk" href="${App.href(['p', s.id, 'criteria', slug + '-evidence'])}">${countsWords}</a>` : countsWords}</p>` : '';
      let body = '', k = 0;
      if (g) {
        const kv = x ? x.kv.map(q => { const v = fill(q.v, ctx); return v ? `<div><dt class="label">${esc(q.k)}</dt><dd>${W(v)}</dd></div>` : ''; }).join('') : '';
        const who = [...new Set(items.map(i => i.by).filter(Boolean))], oneWho = who.length === 1 && missing > 1 ? who[0] : null;
        const steps = STEPS.map((st, i) => `<div class="prover-step${have > i ? ' is-has' : ''}"><p class="label">${st[1]}</p><span class="prover-tk-b"></span>
          ${have > i ? `<p class="prover-sub">reached</p>` : need[i].length ? `<ol>${need[i].map((it, j) => { const t = x && fill(x.steps[i][j], ctx); return `<li><b>${++k}</b><span>${t ? W(t) : '<span class="muted">no record on this board</span>'}</span>${it.by && !oneWho ? `<em class="tag">${esc(it.by)}</em>` : ''}</li>`; }).join('')}</ol>` : ''}</div>`).join('');
        body = `<div class="prover-crb" id="prover-crb-${slug}"${isOpen ? '' : ' hidden'}>
          ${kv ? `<dl class="prover-kv">${kv}</dl>` : ''}<div class="prover-steps">${steps}</div>
          ${oneWho ? `<p class="prover-who"><span class="label">Who can change it</span> ${esc(oneWho)}</p>` : ''}${x && x.extra ? X(x.extra) : ''}${c.id === 'faithful_model' ? tokenBars(s, g, row, vr) : ''}
          ${x && x.evidence ? fold('criteria', slug + '-evidence', esc(x.evidence_label || 'Evidence') + (counts.length ? `<span class="prover-sub">${counts.map(esc).join(' · ')}</span>` : ''), X(x.evidence) + readFrom(row.record ? `${row.record}/glyph/${ci}` : null), open === slug + '-evidence') : ''}
          ${x && x.why ? fold('criteria', slug + '-why', 'Why this grade', X(x.why) + readFrom(row.record ? `${row.record}/glyph/${ci}` : null), open === slug + '-why') : ''}</div>`;
      }
      const sentence = (x && fill(x.sentence, ctx)) || (c.reason ? esc(c.reason) : '');
      return `<div class="prover-cr${isOpen ? ' is-open' : ''}" data-part="criterion:${esc(c.id)}" data-crit="${slug}">
        <div class="prover-cr-q"><p class="label">${rule('criteria', c.id, c.name, `${c.name}, the criterion in Rules`)}</p><h3 class="h3">${esc(c.ask)}</h3></div>
        <div class="prover-cr-g">${App.grade(c, 'is-l')}${g && g.reading ? `<a class="term prover-sub" href="${App.rule('criteria', 'reading')}">our reading</a>` : ''}</div>
        <div class="prover-cr-m">${sentence ? `<p class="prover-cr-s">${W(sentence)}</p>` : ''}${track}</div>
        ${countsLine}
        ${body ? `<button class="prover-cr-t" type="button" aria-expanded="${isOpen}" aria-controls="prover-crb-${slug}"><span>${missing ? `${missing} missing for Met` : 'More'}</span><i></i></button>` : ''}
        ${body}</div>`;
    }).join('');
    let foot = '';
    if (row && row.honest_accepted != null) {
      const asked = vr && vr.requests_per_session && row.sessions ? vr.requests_per_session * row.sessions.length : null;
      const line = `${term('completeness', 'Completeness')}: ${esc(count(row.honest_accepted))}${asked ? ` of ${esc(count(asked))}` : ''} replies accepted, our <a class="term" href="${App.rule('checks', 'run')}">Run check</a>`;
      foot = `<div class="prover-cr-foot"><p class="prover-foot-line">${line}</p>${d && d.foot ? fold('criteria', 'scope', 'Stated security, and which code it covers', X(d.foot.html) + readFrom(row.security && row.security.source), open === 'scope') : ''}</div>`;
    }
    return `<section class="prover-sec" data-sec="criteria" data-part="criteria">${secHead(s, 'criteria', 'Criteria', scale)}
      <div class="prover-crs">${rows}</div>${foot}${row ? '' : noRecord(s, 'quotes, reading notes or missing items')}</section>`;
  }
  const copyName = id => { const m = /^q(\d+)_/.exec(id); return m ? `${m[1]}-bit copy` : /^reference/.test(id) ? 'the original, run again' : id === 'smaller-model' ? 'a smaller model' : id === 'drop-every-4th-block' ? 'a quarter of blocks cut' : id; };
  const copyId = id => /^q\d/.test(id) ? ` <span class="muted">(${esc(id.toUpperCase())})</span>` : '';
  const copyTerm = id => /^q(8_0|4_k_m)$/.test(id) ? 'q8-0-and-q4-k-m' : 'quantization';
  /* the drawing under Fidelity's criterion: matched leading tokens, the prover among the copies and the two thresholds */
  function tokenBars(s, g, row, vr) {
    const fid = vr && vr.fidelity, f = g.facts || {}, me = s.fidelity && s.fidelity.matched_leading_tokens, max = IP.request.output_tokens;
    if (!fid || !fid.controls) return '';
    const bar = fid.bar && fid.bar.control, list = [];
    fid.controls.filter(c => c.mean_prefix != null && (c.kind === 'honest' || c.id === bar)).forEach(c => list.push({ kind: 'copy', v: c.mean_prefix,
      label: `${esc(copyName(c.id).replace(/^t/, 'T'))}${c.id === bar ? `, <a class="term" href="${App.term('bar')}">the bar</a>` : ''}` }));
    if (f.green) list.push({ kind: 'need', v: f.green.value, label: 'Met needs' });
    if (f.upper) list.push({ kind: 'need', v: f.upper.value, label: 'Mostly met needs' });
    if (me != null) list.push({ kind: 'me', v: me, label: esc(s.name) });
    list.sort((a, b) => b.v - a.v);
    return `<figure class="prover-bars"><figcaption class="label">matched leading tokens, mean${row.fidelity && row.fidelity.n ? `, n = ${esc(count(row.fidelity.n))} prompts` : ''}</figcaption>
      ${list.map(r => { const v = r.v / max; return `<div class="prover-bar is-${r.kind}"><span class="prover-bar-l">${r.label}</span><span class="prover-bar-v data">${esc(sig(r.v))}</span>
        ${svg(16, r.kind === 'need' ? `<line class="prover-need" x1="${pc(v)}" x2="${pc(v)}" y1="0" y2="16"/><line class="prover-need-l" x1="0" x2="${pc(v)}" y1="8" y2="8"/>` : `<rect class="prover-grow${r.kind === 'me' ? ' is-ink' : ''}" x="0" y="3" width="${pc(v)}" height="10"/>`, `${sig(r.v)} of ${max} tokens`)}</div>`; }).join('')}
      <p class="prover-bars-ends data"><span>0</span><span>${esc(count(max))} tokens</span></p></figure>`;
  }

  /* ----- statement: what the verifier is given and what an accept means, each row from the claim card the board holds ----- */
  function statement(s, open) {
    const row = viewRow(s), st = row && row.statement;
    if (!st) return `<section class="prover-sec" data-sec="statement">${secHead(s, 'statement', 'Statement')}${s.security_words ? `<p class="prover-prose">${esc(s.security_words)}</p>` : ''}${noRecord(s, 'statement')}</section>`;
    const said = id => ((st.rows || []).find(r => r.id === id) || {}).said || [], ls = row.level_statement || {};
    const src = (list, of) => !list.length ? '' : list.length === 1 ? out(list[0].url, 'source', null, `source: ${of}`) : `sources ${list.map((q, i) => out(q.url, String(i + 1), null, `source ${i + 1}: ${of}`)).join(' ')}`;
    const files = n => plural(n, 'file');
    const rows = [
      ['Verifier', `<code>${esc(st.program)}</code>`, st.card ? rec(st.card, 'claim card') : ''],
      ['An accept means', `the committed model’s own ${esc(IP.request.decoding)} reply to the prompt <span class="muted">(${ls.reading ? `<a class="term" href="${App.rule('criteria', 'reading')}">our reading</a>: no single sentence states it` : ls.stated ? 'stated' : 'not stated'})</span>`, ls.quotes || []],
      ['From our commit record', `the commitment, ${esc(files((st.verifier_files || []).length))}`, said('commit_record')],
      ['From the request', `the prompt (${esc(count(st.prompt_tokens))} token ids)${st.reply === 'record' ? `, our ${esc(count(st.output_tokens))}-token reply` : ''}`, said('request')],
      ['From the proof', `${esc(files(st.proof_files))}${st.reply === 'proof' ? ', and the verifier reads the reply from them' : ''}${st.proof_caveat ? `<span class="prover-sub prover-cav">${esc(st.proof_caveat.replace(/^b/, 'B'))}. <a class="lnk" href="${App.href(['learn', 'read', 'statement'])}">The seams</a></span>` : ''}`, said('proof')],
      ['Decoding', `${esc(IP.request.decoding)}, at every reply position`, said('decoding')],
      ['Not checked by any call', said('unchecked').length ? 'listed by the publisher' : '<span class="muted">not stated</span>', said('unchecked')],
      ['Architecture', st.architecture_visible ? `visible: ${esc(st.architecture_visible)}` : '<span class="muted">not stated</span>', said('architecture')],
    ].map(r => [r[0], r[1], typeof r[2] === 'string' ? r[2] : src(r[2], r[0])]);
    /* the claim card in full: the publisher's words behind each row, as the board holds them */
    const NAMES = { commit_record: 'From our commit record', request: 'From the request', proof: 'From the proof', decoding: 'Decoding', unchecked: 'Not checked by any call', architecture: 'Architecture' };
    const quotes = (st.rows || []).reduce((a, r) => a + (r.said || []).length, 0), e = st.erratum; let qn = 0;
    const card = `${e ? `<p class="prover-cn">Erratum: the card’s ${e.fields.map(f => `<code>${esc(f)}</code>`).join(' and ')} describe ${esc(e.says)}. For this request: ${out(e.level_1.url, '“' + esc(e.level_1.quote) + '”', 'ext prover-qt')}</p>` : ''}
      <dl class="prover-said">${(st.rows || []).map(r => `<div><dt class="label">${esc(NAMES[r.id] || r.id)}</dt><dd>${(r.said || []).length ? r.said.map(q => `<p>${esc(q.text)} ${out(q.url, 'source', null, `source of quote ${++qn}`)}</p>`).join('') : '<span class="muted">not stated</span>'}</dd></div>`).join('')}</dl>${readFrom(st.card)}`;
    return `<section class="prover-sec" data-sec="statement">${secHead(s, 'statement', 'Statement')}
      <table class="prover-table prover-st" aria-label="Statement, one row a part of what the verifier is given"><tbody>${rows.map(r => `<tr><th class="label" scope="row">${r[0]}</th><td class="prover-st-v">${r[1]}</td><td class="prover-st-s">${r[2]}</td></tr>`).join('')}</tbody></table>
      ${fold('statement', 'claim-card', `Claim card in full (${plural(quotes, 'quote')})`, card, open === 'claim-card')}</section>`;
  }

  /* ----- checks ----- */
  const EVID = [[/run\.json/, 'run record'], [/controls\.json/, 'controls'], [/verify-trace/, 'verify traces'], [/fidelity\.json/, 'fidelity record']];
  const evName = p => (EVID.find(e => e[0].test(p)) || [0, 'record'])[1];
  /* what a counted trial did, in the site's words; the numbers are the record's */
  const TRIAL = { P1: 'proving with one modified weight', C3: 'checking an honest proof against the modified weights’ commitment', C2: 'changing one prompt token',
    'C1:first': 'changing the first reply token', 'C1:last': 'changing the last reply token', 'C1:interior': 'changing one interior reply token' };
  function checks(s, open) {
    const row = viewRow(s), d = DATA[s.id] && DATA[s.id].checks, vc = id => (row && row.checks.find(c => c.id === id)) || null;
    /* a check's note names runs and controls: it stands in the fold, beside the records it speaks of. Without a record to fold, it stays in the row. */
    const noteOf = c => String(c.note).replace(/\d{4}-\d\d-\d\d-[\w.-]*?-\d+(?=[:;,]|$)/g, runName), anyCause = s.checks.some(c => c.cause || (!row && c.note));
    const rows = s.checks.map(c => {
      const v = vc(c.id), ev = v && v.evidence && v.evidence[0];
      const cause = c.cause ? `<a class="term" href="${App.rule('checks', 'cause-' + App.slug(c.cause))}">${esc(CAUSE[c.cause] || c.cause)}</a>` : '';
      return `<tr data-part="check:${esc(c.id)}"><th scope="row"><a class="h3 lnk" href="${App.rule('checks', c.id)}">${esc(checkName(c))}</a></th>
        <td class="prover-ck-s">${App.state(c)}</td>
        ${anyCause ? `<td class="prover-ck-c">${cause}${!row && c.note ? `<span class="prover-sub">${esc(noteOf(c))}</span>` : ''}</td>` : ''}
        ${row ? `<td class="prover-ck-r" data-l="Record">${ev ? rec(ev, evName(ev), `${evName(ev)}, ${checkName(c)}`) : '<span class="muted">none</span>'}</td>` : ''}</tr>`;
    }).join('');
    /* a control's code is spelled out with what its trial does, in the site's words (TRIAL) */
    const spell = t => t.replace(/^C1 at the (first|last|interior) position(?=:)/, (m, p) => `${cap(TRIAL['C1:' + p])} (C1)`).replace(/^(P1|C2|C3)(?=:)/, (m, k) => `${cap(TRIAL[k])} (${k})`);
    /* every record and trial: one link a file, what ran, and the trials kept outside the counted suite */
    let records = 0, down = '';
    if (row) {
      down = `<dl class="prover-said">${s.checks.map(c => {
        const v = vc(c.id) || { evidence: [], trials: [] }, files = [];
        v.evidence.forEach(p => { const file = String(p).split('#')[0], f = files.find(x => x.file === file); if (f) f.n++; else files.push({ file, path: p, n: 1 }); });
        records += files.length;
        const ran = (v.trials || []).map(t => { const w = TRIAL[t.control + (t.position ? ':' + t.position : '')]; return w ? `${w}: ${plural(t.trials, 'trial')}, ${t.inputs === 1 ? 'the same input each time' : 'a new input each time'}, ${t.no_proof ? `and in ${count(t.no_proof)} the prover stopped without producing a proof` : `${count(t.refused)} rejected by the verifier`}` : null; }).filter(Boolean);
        const notes = c.note ? noteOf(c).split('; ').map(t => `<p>${esc(spell(t))}</p>`).join('') : '';
        const kept = (row.trials_kept || []).filter(t => t.place === c.id).map(t => { const w = d && d.kept && d.kept[t.id];
          return `The verifier accepted ${count(t.accepted)} of ${plural(t.honest, 'honest proof')}${t.counted && t.counted !== t.honest ? ` (${count(t.counted)} from counted sessions)` : ''}.${w ? ` ${esc(w.what)}: ${count(t.changed_rejected)} of ${count(t.changed)} refused.${w.note ? ' ' + esc(w.note) : ''}` : ` ${count(t.changed_rejected)} of ${count(t.changed)} changed inputs refused.`} ${rec(t.record, 'trial record', `trial record: ${w ? w.what : t.id}`)}`; });
        return `<div><dt class="label">${esc(checkName(c))}</dt><dd>${notes}${ran.length ? `<p><span class="label">What ran</span> ${esc(ran.map(cap).join('. '))}.</p>` : ''}${kept.map(k => `<p><span class="label">Outside the counted suite</span> ${k}</p>`).join('')}
          ${files.length ? `<p class="prover-evs">${files.map(f => { const dir = runDir(f.file); return rec(f.n > 1 ? f.file : f.path, `${dir ? esc(runName(dir)) + ': ' : ''}${f.n > 1 ? plural(f.n, 'control') : /controls\.json/.test(f.file) ? '1 control' : evName(f.file)}`, `${checkName(c)}: ${dir ? runName(dir) + ', ' : ''}${evName(f.file)}`); }).join('')}</p>` : notes ? '' : '<span class="muted">none</span>'}</dd></div>`;
      }).join('')}</dl>${readFrom(row.record)}`;
    }
    return `<section class="prover-sec" data-sec="checks" data-part="checks">${secHead(s, 'checks', 'Checks')}
      <table class="prover-table prover-ck" aria-label="Checks, one row a check"><thead><tr><th class="label">Check</th><th class="label">State</th>${anyCause ? '<th class="label">Cause</th>' : ''}${row ? '<th class="label">Record</th>' : ''}</tr></thead><tbody>${rows}</tbody></table>
      ${row ? fold('checks', 'records', `Every record and trial (${plural(records, 'record')})`, down, open === 'records') : noRecord(s, 'record or trial')}</section>`;
  }

  /* ----- cost ----- */
  /* GPU time to scale: the one-time work, then one tick a reply up to the reply after which it is a set share of the total;
     under it one reply enlarged, in its parts. Each part leads to its figure. */
  function onceDrawing(s) {
    const once = val(s.once && s.once.gpu_s), per = val(s.total_gpu_s), n = val(s.once && s.once.mark_replies), r = s.rungRef, served = val(r.serving.gpu_s), prov = val(s.proving_gpu_s), gen = val(s.generation_gpu_s);
    if (per == null) return '';
    const total = (once || 0) + (n || 0) * per, w0 = total ? (once || 0) / total : 0, wr = n ? (1 - w0) / n : 0, H = 40, Z = 28;
    let top;
    if (once && n) {
      const ticks = n <= 400 ? Array.from({ length: n }, (_, i) => `<line class="prover-reply" x1="${pc(w0 + (i + 1) * wr)}" x2="${pc(w0 + (i + 1) * wr)}" y1="0" y2="${H}"/>`).join('') : '';
      top = `<p class="prover-cap"><span class="label">GPU time, to scale</span></p>
        <p class="prover-bar-n"><span class="label"><b>Once</b> ${esc(num(once, 'gpuh'))}&nbsp;<span class="u">GPU-h</span></span><span class="label">then one tick a reply, <b>${esc(num(per, 'gpus'))}</b>&nbsp;<span class="u">GPU-s</span> each</span></p>
        ${svg(H + Z + 22, `<rect class="prover-strip${ticks ? '' : ' is-many'}" x="${pc(w0)}" y="0.5" width="${pc(1 - w0)}" height="${H - 1}"/><g class="prover-ticks">${ticks}</g><rect class="prover-reply-1" x="${pc(w0)}" y="0" width="${pc(wr)}" height="${H}"/>
          <rect class="prover-once" x="0.5" y="0.5" width="${pc(w0)}" height="${H - 1}" fill="url(#prover-h-once)"/>
          <line class="prover-zoom" x1="${pc(w0)}" y1="${H}" x2="0" y2="${H + Z}"/><line class="prover-zoom" x1="${pc(w0 + wr)}" y1="${H}" x2="100%" y2="${H + Z}"/>
          <text class="prover-zoom-t" x="0" y="${H + Z + 15}">One reply, enlarged</text>`, `One-time work, ${num(once, 'gpuh')} GPU-hours, then ${count(n)} replies of ${num(per, 'gpus')} GPU-seconds each, to scale`, 'is-once')}`;
    } else top = `<p class="prover-cap"><span class="label">One reply, GPU time to scale</span><span class="label">one-time work: ${once == null ? esc(nilWord(s.once && s.once.gpu_s)) : `${once === 0 ? '0' : esc(num(once, 'gpuh'))}&nbsp;<span class="u">GPU-h</span>`}</span></p>`;
    /* one reply: served, proving, writing, on one scale; a leader takes each part to its figure under the bar */
    const wp = prov != null ? prov / per : 0, wg = gen != null ? gen / per : 0, third = (i, inner) => `<svg class="prover-lead-l" x="${pc(i / 3)}" y="0" width="1" height="1" overflow="visible"><g transform="translate(${(i * 16 / 3).toFixed(2)},0)">${inner}</g></svg>`;
    const bar = `${prov != null ? `<rect class="prover-part is-ink" x="0" y="6" width="${pc(wp)}" height="28"/>` : ''}${gen != null ? `<rect class="prover-part is-gen" x="${pc(wp)}" y="6.5" width="${pc(wg)}" height="27" fill="url(#prover-h-gen)"/>` : ''}
      ${served != null ? `<rect class="prover-part is-served" x="0" y="0" width="2" height="40"/>` : ''}`;
    /* a leader goes straight down where the figure's column starts under its part, and by an elbow where it does not */
    const lead = (i, a, w, y) => a <= i / 3 && i / 3 <= a + w ? third(i, `<line x1="0.5" x2="0.5" y1="34" y2="60"/>`)
      : `<line x1="${pc(a + w / 2)}" x2="${pc(a + w / 2)}" y1="34" y2="${y}"/><line x1="${pc(Math.min(a + w / 2, i / 3))}" x2="${pc(Math.max(a + w / 2, i / 3))}" y1="${y}" y2="${y}"/>${third(i, `<line x1="${(-i * 16 / 3).toFixed(2)}" x2="0.5" y1="${y}" y2="${y}"/><line x1="0.5" x2="0.5" y1="${y}" y2="60"/>`)}`;
    const leaders = `<g class="prover-leaders">${served != null ? `<line x1="1" x2="1" y1="40" y2="60"/>` : ''}${prov != null ? lead(1, 0, wp, 46) : ''}${gen != null ? lead(2, wp, wg, 52) : ''}</g>`;
    return `${top}${svg(60, bar + leaders, `One reply: ${served != null ? `served ${num(served, 'gpus')}, ` : ''}${prov != null ? `proving ${num(prov, 'gpus')}, ` : ''}${gen != null ? `writing ${num(gen, 'gpus')} ` : ''}GPU-seconds, to scale`, 'is-parts')}`;
  }
  function sidesBlock(s, d) {
    const sd = s.sides, r = s.rungRef;
    const rowsDef = sd && sd.prompt && val(sd.prompt.proving_x) != null ? [
      ['prompt', 'Reading the prompt', '', sd.prompt.proving_x, sd.prompt.serving_gpu_s, sd.prompt.proving_gpu_s],
      ['reply', 'Writing the reply', '', sd.reply.proving_x, sd.reply.serving_gpu_s, sd.reply.proving_gpu_s],
      ['all', 'Whole reply', '', s.proving_x, r.serving.gpu_s, s.proving_gpu_s]] : null;
    /* no figure for the two sides: no band for it here. One line under the parts of one reply says so (cost()). */
    if (!rowsDef) return '';
    const headLine = `<p class="prover-cap"><span class="label">${rule('figures', 'proving', 'Proving vs serving')}, reading and writing</span><span class="label">log scale</span></p>`;
    const all = rowsDef.flatMap(x => [val(x[4]), val(x[5])]).filter(v => v > 0), sc = logScale(Math.min(...all), Math.max(...all));
    const words = (d && d.sides_words) || {}, pos = sd.positions || {};
    const note = (d && fill(d.sides_note, { prompt_positions: pos.prompt, reply_positions: pos.reply })) || (pos.prompt != null ? `${sd.proving_core === 'adapter_phases' ? 'proving of each side as the adapter reports it' : 'proving apportioned by position'}: ${pos.prompt} prompt, ${pos.reply} reply` : '');
    return `<div class="prover-block prover-sides">${headLine}
      <div class="prover-side is-axis"><span></span><span></span><span class="label prover-side-u"><span class="u">GPU-s</span></span>${axis(sc, 'GPU-seconds per reply, log scale')}</div>
      ${rowsDef.map(x => { const a = sc.at(val(x[4])), b = sc.at(val(x[5])); return `<div class="prover-side is-${x[0]}"${x[0] === 'all' ? ' data-part="proving"' : ''}>
        <p class="prover-side-n"><span class="d">${esc(x[1])}</span>${words[x[0]] && words[x[0]].gloss ? `<span class="prover-sub">${esc(words[x[0]].gloss)}</span>` : ''}</p>
        <p class="prover-side-x">${figOf(x[3], 'x', 'is-m')}<span class="prover-sub">${esc(span(x[3], 'x'))}</span></p>
        <dl class="prover-side-k"><div><dt><i class="prover-key"></i>served</dt><dd class="data">${esc(num(val(x[4]), 'gpus'))}</dd></div><div><dt><i class="prover-key is-solid"></i>proving</dt><dd class="data">${esc(num(val(x[5]), 'gpus'))}</dd></div></dl>
        ${svg(44, `${grid(sc, 44)}<line class="prover-span prover-grow" x1="${pc(a)}" x2="${pc(b)}" y1="22" y2="22"/>${mark(a, 22, false)}${mark(b, 22, true)}`, `${x[1]}: served ${num(val(x[4]), 'gpus')}, proving ${num(val(x[5]), 'gpus')} GPU-seconds per reply`)}</div>`; }).join('')}
      <p class="prover-sub prover-foot-note">${esc(note)}${sd.cause ? ` · writing: ${esc(sd.cause)}` : ''}</p></div>`;
  }
  function tokensBlock(s, d) {
    const r = s.rungRef, gpu = gpuOf(s), p = val(s.tokens_per_gpu_s), q = val(r.serving.tokens_per_gpu_s);
    const cap = `<p class="prover-cap"><span class="label">${rule('figures', 'rate', 'Tokens per second')}</span>${p != null && q != null ? `<span class="label"><span class="u">tokens/s</span> per ${esc(gpu)}, log scale</span>` : ''}</p>`;
    /* the two figures stand on one decimal point: each whole part is set flush right in a box as wide as the widest of them */
    const wholes = [p, q].filter(v => v != null).map(v => sig(v).split('.')[0]);
    const onPoint = v => { const [a, b] = sig(v).split('.'); return `<span class="fig is-m"><b class="prover-whole">${wholes.map(w => `<span aria-hidden="true">${esc(w)}</span>`).join('')}<span>${esc(a)}</span></b>${b ? `<b>.${esc(b)}</b>` : ''}<i>tokens/s per ${esc(gpu)}</i></span>`; };
    const rowOf = (name, v, solid, sc) => `<div class="prover-rate${solid ? ' is-me' : ''}"><p class="d">${name}</p><p class="prover-rate-f">${v == null ? `<span class="fig is-nil"><b>not measured</b></span>` : onPoint(v)}</p>
      ${sc && v != null ? svg(52, `<rect class="prover-gap" x="${pc(sc.at(p))}" y="0" width="${pc(sc.at(q) - sc.at(p))}" height="52"/>${grid(sc, 52)}${mark(sc.at(v), 26, solid)}`, `${name}: ${sig(v)} tokens per second per ${gpu}`) : '<span></span>'}</div>`;
    const sc = p != null && q != null ? logScale(Math.min(p, q), Math.max(p, q)) : null;
    return `<div class="prover-block prover-rates">${cap}${sc ? `<div class="prover-rate is-axis"><span></span><span></span>${axis(sc, `tokens per second per ${gpu}, log scale`)}</div>` : ''}
      ${rowOf('proved', p, true, sc)}${rowOf('served', q, false, sc)}
      ${q == null && r.serving.cause ? `<p class="prover-sub prover-foot-note">served: ${esc(r.serving.cause)}</p>` : d && d.tokens_note ? `<p class="prover-sub prover-foot-note">${esc(d.tokens_note)}</p>` : ''}</div>`;
  }
  function ladder(s) {
    const L = s.rungRef.serving.ladder || []; if (!L.length) return '';
    const max = Math.max(...L.map(l => l.replies_per_gpu_s)), full = s.rungRef.serving.concurrency;
    return `<h3 class="d prover-h4">Replies served at once, ${plural(L.length, 'load')}</h3>
      <table class="prover-table prover-ladder" aria-label="Replies served at once, one row a load"><thead><tr><th class="label n">Concurrent requests</th><th class="label n">Rate<span>replies/GPU-s</span></th><th></th></tr></thead><tbody>
      ${L.map(l => `<tr${l.concurrency === full ? ' class="is-full"' : ''}><td class="n data">${esc(count(l.concurrency))}${l.concurrency === full ? ' <span class="prover-sub">full load</span>' : ''}</td><td class="n data">${esc(sig(l.replies_per_gpu_s))}</td>
        <td>${svg(14, `<rect class="prover-grow${l.concurrency === full ? ' is-white' : ''}" x="0" y="2" width="${pc(l.replies_per_gpu_s / max)}" height="10"/>`, `${sig(l.replies_per_gpu_s)} replies per GPU-second`)}</td></tr>`).join('')}</tbody></table>`;
  }
  /* the two sides as a table: every figure of each side, one unit a column */
  function sidesTable(s, headWords) {
    const sd = s.sides; if (!sd || !sd.prompt) return '';
    const cols = [['Served', 'GPU-s', 'serving_gpu_s', 'gpus'], ['Proving', 'GPU-s', 'proving_gpu_s', 'gpus'], ['Proving vs serving', '×', 'proving_x', 'x'], ['Writing', 'GPU-s', 'generation_gpu_s', 'gpus'], ['One more proved reply', 'GPU-s', 'total_gpu_s', 'gpus'], ['Cost vs serving', '×', 'total_x', 'x']];
    const td = (o, kind, l, u) => val(o) == null ? `<td class="n" data-l="${l}"><span class="muted">none</span></td>` : `<td class="n data" data-l="${l}" data-u="${u}">${esc(num(val(o), kind))}${o.min != null && num(o.min, kind) !== num(o.max, kind) ? `<span class="prover-sub">${esc(num(o.min, kind))} to ${esc(num(o.max, kind))}</span>` : ''}</td>`;
    return `<h3 class="d prover-h4">${esc(headWords || 'Reading the prompt and writing the reply')}</h3><div class="prover-scroll scroll"><table class="prover-table prover-sdt prover-stack" aria-label="Reading the prompt and writing the reply, one row each"><thead><tr><th class="label"><span class="sr">Part of the reply</span></th>${cols.map(c => `<th class="label n">${c[0]}<span>${c[1]}</span></th>`).join('')}</tr></thead>
      <tbody>${[['Reading the prompt', sd.prompt], ['Writing the reply', sd.reply]].map(([n, o]) => `<tr><th scope="row">${n}</th>${cols.map(c => td(o[c[2]], c[3], c[0], c[1])).join('')}</tr>`).join('')}</tbody></table></div>
      ${sd.cause ? `<p class="prover-sub prover-foot-note">none: ${esc(sd.cause)}</p>` : ''}`;
  }
  /* each figure of the row in the unit and precision the page prints it in, with its range, n, scope, grade, tier and record (RFC-0004's labels) */
  function recordsTable(s) {
    const row = viewRow(s); if (!row || !row.figures) return '';
    /* a record's key in the page's names: the two multiples as the site names them, the writing part, one more proved reply */
    const name = k => k.replace(/_/g, ' ').replace(/\bgpu\b/g, 'GPU').replace(/\busd\b/g, 'USD').replace(/^further reply\b/, 'one more proved reply:').replace(/:$/, '')
      .replace(/\bgeneration\b/g, 'writing').replace(/^((?:one more proved reply: |session )?)multiple$/, '$1cost vs serving').replace(/\bmultiple$/, 'vs serving');
    const unitOf = f => f.unit === 'token/gpu_s' ? `tokens/s per ${gpuOf(s)}` : (VUNIT[f.unit] || [f.unit || ''])[0];
    const list = Object.entries(row.figures).concat(Object.entries((row.sides && row.sides.figures) || {}));
    return `<h3 class="d prover-h4">Each figure’s record</h3><div class="prover-scroll scroll"><table class="prover-table prover-rec prover-stack" aria-label="Each figure’s record, one row a figure"><thead><tr><th class="label">Figure</th><th class="label n">Value</th><th class="label">Unit</th><th class="label">Range</th><th class="label n">n</th><th class="label">Scope</th><th class="label">Grade</th><th class="label">Tier</th><th class="label">Record</th></tr></thead><tbody>
      ${list.map(([k, f]) => { const v = vfig(f), u = unitOf(f); return `<tr><th scope="row">${esc(name(k))}</th><td class="n data" data-l="Value">${v ? esc(v.num) : `<span class="muted">${esc((f.null_reason || 'none').replace(/_/g, ' '))}</span>`}</td><td class="muted" data-l="Unit">${esc(u)}</td><td class="muted data" data-l="Range">${v && v.range ? esc(v.range) : ''}</td><td class="n data" data-l="n">${f.n == null ? '' : esc(f.n)}</td><td class="muted" data-l="Scope">${esc(f.scope || '')}</td><td class="muted" data-l="Grade">${esc(f.grade || '')}</td><td class="muted" data-l="Tier">${esc(f.tier || '')}</td><td data-l="Record">${f.source ? rec(f.source, null, `record of ${name(k)}`) : ''}</td></tr>`; }).join('')}</tbody></table></div>`;
  }
  /* how the figures were taken: the serving run, the proving sessions, the split, the verifier's host, the files of a proof */
  function conditions(s, row, vr, d, more) {
    const r = s.rungRef, gpu = gpuOf(s), m = row.machine || {}, st = row.statement || {}, b = vr.baseline || {}, sp = row.further_split || {}, C = VIEW.constants || {}, eng = VIEW.engine, first = a => (a || [])[0];
    const serving = b.release ? `${esc(b.release.publisher)}’s ${esc(b.release.precision)} release${eng ? `, ${esc(eng.name === 'vllm' ? 'vLLM' : eng.name)} ${esc(eng.version)}` : ''}, ${esc(b.gpus)} × ${esc(b.gpu)}, full load at ${esc(count(b.concurrency))} concurrent requests${C.timed_batches ? ` · n = ${esc(C.timed_batches)} timed batches` : ''}${b.run_id ? `, 1 run (${rec(`results/${VIEW.release.id}/ref-serve/${b.run_id}/run.json`, esc(runName(b.run_id)))})` : ''}` : '';
    const vis = first(m.gpus_visible), bound = first(m.gpus_bound);
    const proving = bound != null ? `${vis != null && vis !== bound ? `${esc(vis)} × ${esc(gpu)} rented, ${esc(bound)} given to the job and priced` : `${esc(bound)} × ${esc(gpu)}`}, ${esc(m.sessions)} ${term('whole session', 'whole sessions')} of ${esc(count(vr.requests_per_session))} replies` : '';
    const split = sp.source === 'generation_marks' ? 'generation from the system’s own generation phase'
      : sp.source === 'adapter_phases' ? `generation as the adapter reports it${sp.phase ? ` (its ${esc(sp.phase)} phase)` : ''}${(sp.sessions || []).length ? `; its phases sum to ${sp.sessions.map(x => `${esc(sig(x.phases_seconds))} s of ${esc(sig(x.prove_call_seconds))} s`).join(', ')} of the timed prove call${sp.tolerance != null ? `, within ${esc(plain(sp.tolerance * 100))} %` : ''}` : ''}` : '';
    const gt = vfig(row.figures && row.figures.generation_gpu_seconds_per_reply_token);
    const generation = [d && d.generation ? W(d.generation) : '', gt ? `<b class="data">${esc(gt.num)}</b> <span class="muted">${esc(gt.unit)}${gt.range ? ` · ${esc(gt.range)}` : ''}${gt.n ? ` · n = ${esc(gt.n)}` : ''}</span>` : ''].filter(Boolean).join(' · ');
    const verifying = st.program ? `<code>${esc(st.program)}</code>${first(m.verifier_cpus) ? ` on ${esc(first(m.verifier_cpus))} CPUs of an ${esc(first(m.cpu_model))}` : ''}${first(m.verifier_host) === 'same_as_prover' ? ', the prover’s host' : ''}${first(m.verify_gpu_visible) === false ? ', no GPU visible' : ''}${val(s.verify_s) != null ? ` · ${esc(span(s.verify_s, 's'))}, the sessions’ means` : ''}${(st.untimed || []).length ? ` · ${esc(st.untimed.join(', ').replace(/^t/, 'T'))}: not timed in the sessions` : ''}` : '';
    const parts = st.proof_parts || [], size = parts.length ? `the bytes of the ${esc(plural(parts.reduce((a, p) => a + p.count, 0), 'file'))} a proof is released as, as written: <code>${parts.map(p => `${p.count > 1 ? esc(p.count) + ' × ' : ''}${esc(p.kind)}`).join(', ')}</code>` : '';
    const img = first(m.image), sha = img && /([^/@]+)@sha256:(\w{8})/.exec(img), commit = c => c ? out(`${VIEW.repository}/commit/${c}`, `<code>${esc(short(c, 8))}</code>`) : '';
    const ran = (m.provider || []).length ? `${esc(m.provider.join(', '))}${sha ? `, image <code>${esc(sha[1])}@sha256:${esc(sha[2])}</code>` : ''}${first(m.harness_commit) ? `, harness ${commit(first(m.harness_commit))}` : ''}${first(m.adapter_commit) ? `, adapter ${commit(first(m.adapter_commit))}` : ''}` : '';
    const price = VIEW.price && VIEW.price.usd_per_gpu_hour ? `<b class="data">${esc(sig(VIEW.price.usd_per_gpu_hour.value))}</b> <span class="muted">USD/GPU-h · as of ${esc(VIEW.price.date)}</span>` : '';
    return `<dl class="prover-said is-flat">${kvRow('Serving', serving)}${kvRow('Proving', proving)}${kvRow('Split', split)}${kvRow('Writing', generation)}${more || ''}${kvRow('Verifying', verifying)}${kvRow('Proof size', size)}${kvRow('Ran on', ran)}${kvRow(`${esc(gpu)} price`, price)}</dl>`;
  }
  function cost(s, open) {
    const d = DATA[s.id] && DATA[s.id].cost, r = s.rungRef, row = viewRow(s), vr = viewRung(s), gpu = gpuOf(s), n = s.sessions ? s.sessions.length : 0, bound = s.machine && s.machine.gpus_bound && s.machine.gpus_bound[0];
    const scope = `<p class="prover-line">${term('further reply', 'one more proved reply')}${n ? ` · ${esc(plural(n, 'session'))}` : ''}${bound ? ` · ${esc(bound)} × ${esc(gpu)}` : ''}${row ? ` · ${term('evidence-our-runs-only-not-rerun-by-anyone-else', 'our runs only, not rerun by anyone else')}` : ''}</p>`;
    const tileNote = k => { const t = d && d.tiles.find(x => x.k === k); return t && t.note ? esc(t.note) : ''; };
    const served = val(r.serving.gpu_s), servedSub = served == null ? (r.serving.cause || '') : (d && d.served_note) || '';
    const setups = (s.once && s.once.setups) || [];
    const onceNote = setups.length ? `of which ${setups.length === 1 ? 'one setup run' : esc(count(setups.length)) + ' setup runs'}, loaded by every session ${setups.map(u => rec(u.record, `<b class="data">${esc(num(u.gpu_seconds, 'gpuh'))}</b> GPU-h`)).join(', ')}` : '';
    const sp = row && row.further_split, partsNote = d && sp && sp.source === 'adapter_phases' && sp.tolerance != null ? fill(d.parts_note, { tolerance: plain(sp.tolerance * 100) }) : null;
    const usdRow = (name, o, kind) => `<div><dt>${name}</dt><dd>${val(o) == null ? `<span class="muted">${esc(nilWord(o))}</span>` : `<b class="data">${esc(num(val(o), kind))}</b> <span class="muted">USD</span>`}</dd></div>`;
    const usd = usdRow('one more proved reply', s.usd_per_reply, 'usd') + usdRow('serving it', r.serving.usd_per_reply, 'usd') + usdRow('one-time work', s.once && s.once.usd, 'usd1')
      + `<div><dt>${esc(gpu)}, per GPU-h</dt><dd><b class="data">${esc(sig(IP.usd_per_gpu_hour))}</b> <span class="muted">USD</span></dd></div>`;
    /* one gesture down, beside the records they rest on: from which reply the one-time work is a set share of the total, and why the two sides have no figure */
    const sd = s.sides, sidesNil = !(sd && sd.prompt && val(sd.prompt.proving_x) != null), marks = val(s.once && s.once.mark_replies), share = VIEW.constants && VIEW.constants.plateau != null ? plain(VIEW.constants.plateau * 100) : null;
    const markRec = row && row.figures && row.figures.one_time_mark_replies && row.figures.one_time_mark_replies.source;
    const more = kvRow('One-time work', marks != null && share ? `at most ${esc(share)} % of the total from <b class="data">${esc(count(marks))}</b> replies on${markRec ? ` (${rec(markRec, null, 'record of the reply after which one-time work is a set share')})` : ''}` : '')
      + kvRow('Reading the prompt, writing the reply', sidesNil ? (sd && sd.cause ? `not measured: ${esc(sd.cause)}` : val(s.proving_x) == null ? esc(nilWord(s.proving_x) + (r.serving.cause ? ': ' + r.serving.cause : '')) : 'not measured: the board holds neither figure for this prover') : '');
    const down = (row && vr ? conditions(s, row, vr, d, more) : `<dl class="prover-said is-flat">${more}${kvRow('Prove GPU utilisation', val(s.gpu_util_pct) == null ? '' : `<b class="data">${esc(num(val(s.gpu_util_pct), 'pct'))}</b> <span class="muted">% · ${esc(span(s.gpu_util_pct, 'pct'))}</span>`)}${kvRow('Prove peak GPU memory', val(s.gpu_memory_mib) == null ? '' : `<b class="data">${esc(num(val(s.gpu_memory_mib), 'gb'))}</b> <span class="muted">GB · ${esc(span(s.gpu_memory_mib, 'gb'))}</span>`)}
        ${kvRow('Ran on', s.machine ? `${esc((s.machine.provider || []).join(', '))}, ${esc(bound)} × ${esc(gpu)}; verifier on ${esc((s.machine.verifier_cpus || [])[0])} CPUs of an ${esc((s.machine.cpu_model || [])[0])}` : '')}</dl>`)
      + sidesTable(s, d && d.sides_head) + ladder(s) + recordsTable(s);
    return `<section class="prover-sec" data-sec="cost">${secHead(s, 'cost', 'Cost', scope)}
      <div class="prover-block prover-two">
        ${cell(rule('figures', 'one-time', 'One-time work'), s.once && s.once.gpu_s, 'gpuh', { size: 'is-l', part: 'one-time', note: onceNote })}
        ${cell(term('further reply', 'One more proved reply'), s.total_gpu_s, 'gpus', { size: 'is-l', part: 'total', eq: eq(s.total_x) })}
      </div>
      <div class="prover-block prover-scale-fig">${onceDrawing(s)}
        <div class="prover-three">
          ${cell('<i class="prover-key is-served"></i>served', r.serving.gpu_s, 'gpus', { sub: servedSub })}
          ${cell('<i class="prover-key is-solid"></i>proving', s.proving_gpu_s, 'gpus', { eq: eq(s.proving_x) })}
          ${cell(`<i class="prover-key is-gen"></i>${term('generation', 'writing')}`, s.generation_gpu_s, 'gpus')}
        </div>${d && d.routes ? `<p class="prover-prose prover-routes">${esc(d.routes)}</p>` : ''}
        ${partsNote ? `<p class="prover-sub prover-foot-note">${esc(partsNote)}</p>` : ''}${sidesNil ? `<p class="prover-sub prover-foot-note">Reading the prompt, writing the reply: not measured</p>` : ''}
      </div>
      ${sidesBlock(s, d)}${tokensBlock(s, d)}
      <div class="prover-block prover-tiles">
        ${cell(rule('figures', 'check-time', 'Time to check'), s.verify_s, 's', { part: 'verify-time', note: tileNote('Verify time') })}
        ${cell(rule('figures', 'proof-size', 'Proof size'), s.proof_bytes, 'mb', { part: 'proof-size', note: tileNote('Proof size') })}
        <div class="prover-cell"><p class="label">${rule('figures', 'cost', 'In USD')}</p><dl class="prover-usd is-ends">${usd}</dl></div>
      </div>
      ${fold('cost', 'hardware', esc((d && d.summary) || 'GPU time, hardware and serving'), down, open === 'hardware')}</section>`;
  }

  /* ----- fidelity ----- */
  /* a p-value as the site prints it: two figures; at the lowest value the test can return it is a bound */
  function pWords(p, t) {
    if (p == null) return '';
    const R = VIEW.constants && VIEW.constants.fidelity_resamples, mc = !t || t.method === 'monte-carlo', floor = mc ? (R ? 1 / (R + 1) : null) : (t.n ? Math.pow(2, -t.n) : null), at = floor != null && p <= floor * 1.0000001;
    const e = Math.floor(Math.log10(p)), w = p >= 0.001 ? p.toPrecision(2) : `${(p / Math.pow(10, e)).toFixed(1)} × 10<sup>−${-e}</sup>`;
    return `p ${at && mc ? '&lt;' : '='} ${w}${at ? ', the test’s floor' : ''}`;
  }
  function copiesFold(s, row, vr) {
    const T = vr.teacher_forced, F = vr.fidelity || {}, me = T && T.rows && T.rows[s.id], pr = row.precision, pos = (T && T.positions) || IP.request.output_tokens, bar = F.bar && F.bar.control, o = vr.original;
    const prefix = id => { const c = (F.controls || []).find(x => x.id === id); return c && c.mean_prefix != null ? c.mean_prefix : null; };
    const fixed = id => { const c = (F.controls || []).find(x => x.id === id); return c && c.kl && c.kl.value != null ? c.kl : null; }, anyFixed = (F.controls || []).some(c => c.kl && c.kl.value != null && /^q\d/.test(c.id));
    const nf = t => t.replace(/_/g, '-').replace(/^./, c => c.toUpperCase());
    const proved = pr ? `${rec(pr.record, esc(pr.proved))} (${esc(pr.proved_words)}), ${esc(plain(pr.bits))} bits per weight${pr.bits_covers === 'part' ? ' for part of the weights' : ''}, ${out(pr.bits_source, pr.bits_basis === 'computed' ? 'computed from its files' : 'as the publisher states it')}.${pr.number_format ? ` ${esc(nf(pr.number_format.weights.value))} weights, ${esc(pr.number_format.activations.value.replace(/_/g, '-'))} activations, as the publisher states: ${[...new Map(pr.number_format.weights.quotes.concat(pr.number_format.activations.quotes).map(q => [q.url, q])).values()].map(q => out(q.url, '“' + esc(q.text) + '”', 'ext prover-qt')).join(' ')}` : ''}` : '';
    const agree = c => c.percent == null ? '<span class="muted">none</span>' : `<span class="prover-nw"><b class="data">${esc(sig(c.percent))}</b> <span class="muted">%</span></span>${c.median != null ? `<span class="prover-sub prover-nw">median ${esc(sig(c.median / pos * 100))}&nbsp;%</span>` : ''}`;
    const klCell = k => k && k.value != null ? `<b class="data">${esc(sig(k.value))}</b>` : '<span class="muted">not measured</span>', klUnit = k => k && k.value != null ? ' data-u="nats/token"' : '';
    const list = ((T && T.controls) || []).filter(c => /^q\d/.test(c.id) && c.percent != null).map(c => ({ v: c.percent, html: `<tr${c.id === bar ? ' class="is-bar"' : ''}><th scope="row"><a class="term prover-nw" href="${App.term(copyTerm(c.id))}">${esc(copyName(c.id))}</a>${copyId(c.id)}</th><td data-l="Kind">${term('honest and damaged copies', c.kind)}${c.id === bar ? ', the bar' : ''}</td><td data-l="Top-token agreement">${agree(c)}</td>
        <td class="n" data-l="Matched leading tokens"${prefix(c.id) != null ? ' data-u="tokens"' : ''}>${prefix(c.id) != null ? `<b class="data">${esc(sig(prefix(c.id)))}</b>` : ''}</td><td class="n" data-l="KL divergence"${klUnit(c.kl)}>${klCell(c.kl)}</td>${anyFixed ? `<td class="n" data-l="KL on fixed texts"${klUnit(fixed(c.id))}>${klCell(fixed(c.id))}</td>` : ''}</tr>` }));
    if (me) {
      const rf = row.fidelity || {}, fx = rf.kl != null ? (rf.kl.value != null ? rf.kl : { value: rf.kl }) : null;
      const notes = [
        me.percent_interval ? ['Top-token agreement', `${T.alpha != null ? esc(plain((1 - T.alpha) * 100)) + '&nbsp;% ' : ''}interval ${esc(sig(me.percent_interval[0]))} to ${esc(sig(me.percent_interval[1]))}&nbsp;%`] : null,
        rf.mean_prefix != null ? ['Matched leading tokens', `n = ${esc(count(rf.n))} replies · above the bar: ${pWords(rf.p_above_bar, (me.tests || [])[0])}`] : null,
        !fx && rf.kl_note ? [anyFixed ? 'KL on fixed texts' : 'KL to the original weights', esc(App.words(rf.kl_note))] : null,
      ].filter(Boolean).map(x => `<p><span class="label">${x[0]}</span> ${x[1]}</p>`).join('');
      list.push({ v: me.percent, html: `<tr class="is-me"><th scope="row">${esc(s.name)}</th><td data-l="Kind">this prover</td><td data-l="Top-token agreement">${agree(me)}</td>
        <td class="n" data-l="Matched leading tokens"${rf.mean_prefix != null ? ' data-u="tokens"' : ''}>${rf.mean_prefix != null ? `<b class="data">${esc(sig(rf.mean_prefix))}</b>` : ''}</td>
        <td class="n" data-l="KL divergence"${klUnit(me.kl)}>${klCell(me.kl)}</td>${anyFixed ? `<td class="n" data-l="KL on fixed texts"${klUnit(fx)}>${klCell(fx)}</td>` : ''}</tr>
        <tr class="is-me is-note"><td colspan="${anyFixed ? 6 : 5}">${notes}<p>${esc(s.name)}’s top-token agreement and KL divergence: ${esc(me.label)}. What ran: ${esc(me.computed_by)}.</p>${me.run ? rec(me.run, esc(String(me.run).split('/').pop())) : ''}</td></tr>` });
    }
    list.sort((a, b) => b.v - a.v);
    const table = list.length ? `<div class="prover-scroll scroll"><table class="prover-table prover-cps prover-stack${anyFixed ? ' is-six' : ''}" aria-label="The copies and this prover, one row each"><colgroup><col class="prover-c-copy"><col class="prover-c-kind"><col class="prover-c-tta"><col class="prover-c-mlt"><col class="prover-c-kl">${anyFixed ? '<col class="prover-c-kl">' : ''}</colgroup>
      <thead><tr><th class="label">Replies</th><th class="label">Kind</th><th class="label">Top-token agreement</th><th class="label n">Matched leading tokens<span>tokens</span></th><th class="label n">KL divergence<span>nats/token</span></th>${anyFixed ? '<th class="label n">KL on fixed texts<span>nats/token</span></th>' : ''}</tr></thead><tbody>${list.map(x => x.html).join('')}</tbody></table></div>` : '';
    const ref = T && T.reference_pass && T.reference_pass.mean != null ? ` When fed its own reply, the original engine repeats its own token at ${esc(sig(T.reference_pass.mean / pos * 100))} % of positions, setting the reference ceiling.` : '';
    const original = o ? `${out(`https://huggingface.co/${o.repo}/tree/${o.revision}`, esc(o.repo))} at ${esc(short(o.revision))}${/16$/.test(o.dtype || '') ? ' (16-bit)' : ''}.${o.publisher_repo && o.publisher_repo.split('/')[0] !== o.repo.split('/')[0] ? ` A Hugging Face Hub mirror, not ${esc(vr.publisher)}’s own repository.` : ''}${ref}` : '';
    const ENG = { vllm: 'vLLM', 'llama.cpp': 'llama.cpp' }, engines = (F.runs || []).map(u => `${u.part ? 'the quantized controls' : 'the original model' + ((F.runs || []).length > 1 ? ' and co-run controls' : ' and the controls')} in ${esc(ENG[u.engine] || u.engine)}${u.slots > 1 ? ` (${esc(u.slots)} requests at a time)` : u.engine === 'llama.cpp' ? ' (one request at a time)' : ', all prompts in one batch'}`).join('; ');
    const K = VIEW.corpus, prompts = K ? `${esc(count(IP.request.prompt_tokens))}-token excerpts from ${esc(plural(K.texts, 'text'))} hosted on ${esc((K.hosts || []).join(', '))} (${esc((K.licences || []).join(', '))}), with no chat template` : '';
    /* the tests come in pairs: this prover above a copy, and below it */
    const tests = (me && me.tests) || [], pairs = []; tests.forEach(t => { const other = t.a === s.id ? t.b : t.a; let p = pairs.find(x => x.id === other); if (!p) pairs.push(p = { id: other }); p[t.a === s.id ? 'above' : 'below'] = t; });
    const testsList = tests.length ? `<h3 class="d prover-h4">${esc(plural(tests.length, 'test'))} on top-token agreement (diagnostic only; sets no state)</h3><dl class="prover-said is-flat">${pairs.map(p => kvRow(esc(copyName(p.id)) + copyId(p.id), `${p.above ? `${esc(s.name)} above it: ${pWords(p.above.p, p.above)}` : ''}${p.above && p.below ? ' · ' : ''}${p.below ? `below it: ${pWords(p.below.p, p.below)}` : ''}`)).join('')}</dl>` : '';
    return `<dl class="prover-said is-flat">${kvRow('Proved copy', proved)}</dl>${table}<dl class="prover-said is-flat">${kvRow('Original', original)}${kvRow('Engines', engines ? engines.replace(/^t/, 'T') : '')}${kvRow('Prompts', prompts)}</dl>${testsList}${readFrom(T && T.record)}`;
  }
  function fidelity(s, open) {
    const d = DATA[s.id] && DATA[s.id].fidelity, r = s.rungRef, row = viewRow(s), vr = viewRung(s), f = s.fidelity || {}, T = vr && vr.teacher_forced, me = row && T && T.rows && T.rows[s.id];
    /* the share of same tokens as the card prints it: one decimal (the fold's table keeps the stored digits) */
    const pct = v => App.pct(v).replace(/\s*%$/, '');
    const copies = (r.fidelity_copies || []).map(c => { const m = /^q(\d+)_/.exec(c.id); return m && c.percent != null ? { name: `${m[1]}-bit copy`, v: c.percent, id: c.id } : null; }).filter(Boolean);
    const rows = copies.concat(f.percent != null ? [{ name: s.name, v: f.percent, me: true }] : []).sort((a, b) => b.v - a.v);
    let plot;
    if (rows.length) {
      const lo = Math.floor(Math.min(...rows.map(x => x.v)) / 10) * 10, at = v => (v - lo) / (100 - lo), ticks = []; for (let t = lo; t <= 100; t += 10) ticks.push(t);
      const g = h => ticks.map(t => `<line class="prover-grid-l" x1="${pc(at(t))}" x2="${pc(at(t))}" y1="0" y2="${h}"/>`).join('');
      plot = `<div class="prover-fid is-axis"><span></span><span></span>${svg(26, ticks.map((t, i) => `<text class="prover-tick" x="${pc(at(t))}" y="12" text-anchor="${i === 0 ? 'start' : i === ticks.length - 1 ? 'end' : 'middle'}">${t} %</text><line class="prover-tick-l" x1="${pc(at(t))}" x2="${pc(at(t))}" y1="19" y2="26"/>`).join(''), 'top-token agreement, percent', 'is-axis')}</div>
        ${rows.map(x => `<div class="prover-fid${x.me ? ' is-me' : ''}"${x.me ? ' data-part="fidelity"' : ''}><p class="${x.me ? 'd' : 'prover-fid-n'}">${x.me ? esc(x.name) : `<a class="term" href="${App.term(copyTerm(x.id))}">${esc(x.name)}</a>`}</p><p class="prover-fid-v">${fig(pct(x.v), '%', x.me ? 'is-m' : '')}</p>
          ${svg(36, `${g(36)}<line class="prover-dots" x1="0" x2="100%" y1="18" y2="18"/>${mark(at(x.v), 18, !!x.me, x.me ? 13 : 11)}`, `${x.name}: ${pct(x.v)} % top-token agreement`)}</div>`).join('')}
        ${f.percent == null ? `<div class="prover-fid is-me" data-part="fidelity"><p class="d">${esc(s.name)}</p><p class="prover-fid-v"><span class="fig is-nil"><b>not measured</b></span></p><span></span></div>` : ''}`;
    } else plot = `<div class="prover-fid is-me" data-part="fidelity"><p class="d">${esc(s.name)}</p><p class="prover-fid-v"><span class="fig is-nil"><b>not measured</b></span></p><span class="prover-sub">no fidelity run stored for this model</span></div>`;
    const cap = `<p class="prover-cap"><span class="label">${rule('figures', 'fidelity-figure', 'Same tokens')}: top-token agreement${f.n ? `, ${nIs(count(f.n))} prompts` : ''}</span>${f.interval ? `<span class="label">${T && T.alpha != null ? esc(plain((1 - T.alpha) * 100)) + '&nbsp;% ' : ''}interval ${esc(pct(f.interval[0]))} to ${esc(pct(f.interval[1]))}&nbsp;%</span>` : ''}</p>`;
    const note = k => { const t = d && d.tiles.find(x => x.k === k); return t ? t.notes.join(' ') : ''; };
    const ck = s.checks.find(c => c.id === 'fidelity'), st = STATE[(ck && ck.state) || 'undecided'], pr = row && row.precision, pt = me && me.proved_tokens;
    const bar = vr && vr.fidelity && vr.fidelity.bar ? ((vr.fidelity.controls || []).find(c => c.id === vr.fidelity.bar.control) || {}).mean_prefix : null;
    const fmtWords = pr && pr.number_format ? `${plain(pr.bits)}-bit ${pr.number_format.weights.value.replace(/_/g, '-')} weights, ${pr.number_format.activations.value.replace(/_/g, '-')} activations${pr.bits_covers === 'part' ? ', for part of the weights' : ''}` : s.proved_copy ? `${plain(s.proved_copy.bits)} bits per weight, ${s.proved_copy.words}` : 'not stated';
    const kl = row && row.fidelity ? row.fidelity.kl : null, klv = kl != null ? vfig(typeof kl === 'object' ? kl : { value: kl, unit: 'nat/token' }) : null;
    /* four cells on shared rows: a name on two lines moves every value together. What a cell rests on (the copy's code, why a figure is absent) is in the fold. */
    const four = (label, body, part) => `<div class="prover-cell"${part ? ` data-part="${part}"` : ''}><p class="label">${label}</p><div class="prover-cell-b">${body}</div></div>`;
    const tiles = `<div class="prover-block prover-four">
      ${four(term('proved', 'Proved copy'), `<p class="prover-lead">${esc(fmtWords)}</p>`)}
      ${four(rule('figures', 'fidelity-figure', 'Against the proofs'), pt ? `<p class="prover-lead">${esc(count(pt.agreeing))} of ${esc(count(pt.positions))} positions</p><p class="prover-sub">${esc(count(pt.split_agreeing))} of ${esc(count(pt.split_positions))} where the two replies diverge</p>${pt.agreeing === pt.positions && note('Against the proofs') ? `<p class="prover-note">${esc(note('Against the proofs'))}</p>` : ''}` : `<p class="prover-lead">no record on this board</p>`)}
      ${four(rule('checks', 'fidelity', 'Fidelity check'), `<p class="prover-lead">${App.mark(st[0], 'is-' + st[1])}</p>
        <dl class="prover-usd is-ends"><div><dt>${esc(s.name)}</dt><dd>${f.matched_leading_tokens == null ? '<span class="muted">not measured</span>' : `<b class="data">${esc(sig(f.matched_leading_tokens))}</b> <span class="muted">tokens</span>`}</dd></div>${bar != null ? `<div><dt>pass bar</dt><dd><b class="data">${esc(sig(bar))}</b> <span class="muted">tokens</span></dd></div>` : ''}</dl>
        <p class="prover-note">matched leading tokens, mean</p>`, 'check:fidelity')}
      ${four(rule('figures', 'kl', 'KL to the original weights'), klv ? `<p class="prover-lead"><span class="prover-nw"><b class="data">${esc(klv.num)}</b> <span class="muted">${esc(klv.unit)}</span></span></p>${klv.n ? `<p class="prover-sub">n = ${esc(klv.n)}</p>` : ''}` : `<p class="prover-lead">not measured</p>`)}</div>`;
    return `<section class="prover-sec" data-sec="fidelity">${secHead(s, 'fidelity', 'Fidelity')}
      <div class="prover-block prover-fids">${cap}${plot}</div>${tiles}
      ${row && vr ? fold('fidelity', 'copies', esc((d && d.summary) || 'The copies, the tests and the sources'), copiesFold(s, row, vr), open === 'copies') : ''}</section>`;
  }

  /* ----- sessions ----- */
  function sessions(s) {
    const row = viewRow(s), list = s.sessions || [];
    if (!list.length) return `<section class="prover-sec" data-sec="sessions">${secHead(s, 'sessions', 'Sessions')}${noRecord(s, 'session')}</section>`;
    const hasSession = list.some(x => x.session_gpu_s_per_reply != null), vs = (row && row.sessions) || [];
    const cols = [['One more proved reply', x => sig(x.further_reply_gpu_s), 'further reply'], ['Writing', x => sig(x.generation_gpu_s), 'generation']];
    if (hasSession) cols.push(['Whole session', x => x.session_gpu_s_per_reply == null ? null : sig(x.session_gpu_s_per_reply), 'whole session']);
    if (vs.length) cols.push(['Steady state', (x, i) => vs[i] && vs[i].steady && vs[i].m != null ? sig(vs[i].m) : null, 'steady state']);
    const groups = list[0].proof_groups ? `${plural(list[0].proof_groups.length, 'release group')} in each session` : '', setups = (s.once && s.once.setups) || [];
    const scope = `<p class="prover-line">${esc(count(list.length))} counted${setups.length ? ` · ${setups.length === 1 ? 'one setup run' : esc(count(setups.length)) + ' setup runs'}, loaded by each ${setups.map(u => rec(u.record, `<b class="data">${esc(num(u.gpu_seconds, 'gpuh'))}</b> GPU-h`)).join(', ')}` : ''}</p>`;
    const base = row ? `results/${VIEW.release.id}/${s.id}/` : null;
    const run = x => base ? `${rec(base + x.run_id + '/run.json', esc(runName(x.run_id)), `record of run ${runName(x.run_id)}`)}${rec(base + x.run_id + '/manifest.json', 'manifest', `manifest of run ${runName(x.run_id)}`)}${rec(base + x.run_id + '/logs/harness.jsonl', 'log', `log of run ${runName(x.run_id)}`)}` : esc(runName(x.run_id));
    /* a figure the board does not hold for a slot is "none" in its cell; why is said once, under the table */
    const why = {}; vs.forEach(v => { if (!(v.steady && v.m != null)) { const k = v.cause || 'not recorded'; (why[k] = why[k] || []).push(v.slot); } });
    const whyLine = Object.keys(why).map(k => `Steady state: none for ${why[k].length === 1 ? 'slot' : 'slots'} ${why[k].length > 1 ? why[k].slice(0, -1).join(', ') + ' and ' + why[k][why[k].length - 1] : why[k][0]}, ${k}`).join(' · ');
    const kept = row ? ['incomplete', 'replaced', 'ineligible'].map(k => `${(row[k] || []).length} ${k}`).join(' · ') : '';
    const extra = row ? ['incomplete', 'replaced', 'ineligible'].flatMap(k => (row[k] || []).map(x => `<li><span class="label">${k}</span> ${esc(x.run_id || x.id || '')} <span class="prover-sub">${esc(x.cause || x.reason || '')}</span></li>`)).join('') : '';
    return `<section class="prover-sec" data-sec="sessions">${secHead(s, 'sessions', 'Sessions', scope)}
      <div class="prover-scroll scroll"><table class="prover-table prover-ses prover-stack" aria-label="Sessions, one row a session"><colgroup><col class="prover-c-slot"><col><col class="prover-c-n">${cols.map(() => '<col class="prover-c-n">').join('')}</colgroup><thead>
        <tr class="prover-ses-g"><th colspan="2"></th><th class="label n">GPU-h</th><th class="label n" colspan="${cols.length}"><span>GPU-s/reply</span></th></tr>
        <tr><th class="label">Slot</th><th class="label">Run</th><th class="label n">${term('one-time work', 'One-time work', 'One-time work, in the glossary')}</th>${cols.map(c => `<th class="label n">${term(c[2], c[0])}</th>`).join('')}</tr></thead>
      <tbody>${list.map((x, i) => `<tr><td class="data" data-l="Slot">${esc(x.slot)}</td><td class="prover-run" data-l="Run">${run(x)}</td><td class="n data" data-l="One-time work" data-u="GPU-h">${esc(num(x.one_time_gpu_s, 'gpuh'))}</td>${cols.map(c => { const v = c[1](x, i); return `<td class="n data" data-l="${c[0]}"${v == null ? '' : ' data-u="GPU-s/reply"'}>${v == null ? '<span class="muted">none</span>' : esc(v)}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>
      ${groups ? `<p class="prover-sub prover-foot-note">${esc(groups)}</p>` : ''}${whyLine ? `<p class="prover-sub prover-foot-note">${esc(whyLine)}</p>` : ''}${kept ? `<p class="prover-sub prover-foot-note">not counted: ${esc(kept)}</p>${extra ? `<ul class="prover-kept">${extra}</ul>` : ''}` : ''}</section>`;
  }

  /* ----- the foot: the other provers on this model, as the same small cards; then the two ways out of a card ----- */
  function others(s) {
    const list = s.rungRef.systems.filter(x => x !== s), show = list.slice(0, 6);
    return `${list.length ? `<footer class="prover-others"><p class="label">Also on ${esc(s.rungRef.model)}</p><div class="prover-minis" data-minis="${show.map(x => x.id).join(',')}"></div>${list.length > show.length ? `<a class="lnk" href="${App.href('')}">and ${list.length - show.length} more</a>` : ''}</footer>` : ''}
      <p class="prover-ends"><a class="lnk" href="${App.href(['about', 'changes-and-corrections'])}">Contest this card</a><a class="lnk" href="${App.rule('compare', 'getting-a-row')}">Getting a card</a></p>`;
  }

  App.view('prover', {
    place: 'provers',
    /* the address as the page reads it: a section it has, an item that section has, the side of the card. The rest is dropped (canon). */
    match(route) {
      if (route.path[0] !== 'p' || !route.path[1]) return null;
      const s = App.system(route.path[1]), section = s && SECTIONS.some(x => x[0] === route.path[2]) ? route.path[2] : null, item = section && route.path[3] && itemOk(s, section, route.path[3]) ? route.path[3] : null;
      return { id: route.path[1], section, item, back: !!s && route.q.get('back') === '1' };
    },
    canon(p) { return App.system(p.id) ? App.href(['p', p.id, p.section, p.item], p.back ? { back: 1 } : null) : null; },
    title(p) { const s = App.system(p.id), sec = SECTIONS.find(x => x[0] === p.section); return s ? s.name + (sec ? ': ' + sec[1] : '') : 'No such prover'; },
    up() { return App.href(''); },
    /* a row's name says the prover and the section; the prover's card, with its model, stands in the group above */
    finder() { return App.board.systems.flatMap(s => SECTIONS.map(x => ({ label: `${s.name}: ${x[1]}`, kind: 'prover page', keys: [s.name, x[1]], href: App.prover(s.id, x[0]) }))); },
    mount(stage, params, from, how) {
      how = how || {};
      let s = App.system(params.id);
      if (!s) { stage.append(App.lost('No prover at this address', '#/p/' + params.id)); return {}; }
      /* the name strip (under 1180 px) is fixed under the bar, outside the sheet: it slides in and out there, whatever the
         page does under it, and is never seen in the page itself */
      stage.innerHTML = `<div class="page prover"><a class="crumb" href="${App.href('')}">Provers</a><a class="prover-id" tabindex="-1" aria-hidden="true"></a>
        <div class="prover-grid"><aside class="prover-held hand-size"><div class="prover-acts"><button class="btn" type="button" data-turn aria-pressed="${!!params.back}">${App.icon.turn}<span>Turn over</span></button><a class="btn" data-pair hidden></a></div></aside>
        <div class="prover-sheet"></div></div></div>`;
      const root = stage.querySelector('.prover'), held = stage.querySelector('.prover-held'), sheet = stage.querySelector('.prover-sheet'), turnBtn = stage.querySelector('[data-turn]');
      const card = App.card(s, { size: 'hand', open: false, side: params.back ? 'back' : 'front' }); card.setAttribute('data-autofocus', '');
      held.prepend(card);
      let cur = null, quiet = 0, spyOff = 0, io = null, markT = 0, litT = 0, turning = 0, gone = false;

      /* the side of the card rides in the address (?back=1), as side by side has it: Back and a reload put the card back as it
         was. A turn is no step of the history. Every address the page writes keeps the side the card shows. */
      const isBack = () => card.dataset.side === 'back';
      const addr = (section, item, back) => App.href(['p', s.id, section, item], (back == null ? isBack() : back) ? { back: 1 } : null);
      const write = (section, item, back) => { quiet++; try { App.go(addr(section, item, back), { replace: true }); } finally { quiet--; } };
      const side = back => { Card.flip(card, back ? 'back' : 'front'); turnBtn.setAttribute('aria-pressed', String(!!back)); };
      const turn = () => { turning++; try { App.go(addr(params.section, params.item, !isBack()), { replace: true }); } finally { turning--; } };
      turnBtn.addEventListener('click', turn);

      function pair() {
        /* the one other prover on the same model is named; else the second card is picked there */
        const a = stage.querySelector('[data-pair]'), sibs = s.rungRef.systems.filter(x => x !== s), any = App.board.systems.some(x => x !== s);
        a.hidden = !any; if (!any) return;
        a.href = App.side(s.id, sibs.length === 1 ? sibs[0].id : null); a.textContent = sibs.length === 1 ? 'Side by side with ' + sibs[0].name : 'Side by side';
      }
      /* where the band of the card stands, so that the head's two statements start at its height (css: --band-top, --band-h).
         Read on the front, whichever side is up: a turn is about the upright axis and moves no height. */
      function band() {
        const b = [...card.querySelectorAll('[data-part="proving"]')].find(n => !n.closest('.ipc-back')), cr = card.getBoundingClientRect();
        if (!b || !cr.height || !card.offsetHeight) return;
        const br = b.getBoundingClientRect(), k = card.offsetHeight / cr.height;
        if (!br.height) return;
        root.style.setProperty('--band-top', Math.round((br.top - cr.top) * k) + 'px'); root.style.setProperty('--band-h', Math.round(br.height * k) + 'px');
      }
      /* the held column stays stuck only where the window holds the card and its buttons (one row of them, or two):
         css reads the buttons' height (--acts-h); under that the column scrolls with the page (.is-loose) */
      function fit() {
        const acts = held.querySelector('.prover-acts'), cs = getComputedStyle(held);
        root.style.setProperty('--acts-h', acts.offsetHeight + 'px');
        held.classList.remove('is-loose');
        held.classList.toggle('is-loose', cs.position === 'sticky' && (parseFloat(cs.top) || 0) + held.offsetHeight + 16 > innerHeight);
      }
      function draw() {
        App.inked(root, s);
        const p = params, at = k => (p.section === k ? p.item : null);
        const strip = root.querySelector('.prover-id'); strip.setAttribute('href', App.prover(s.id));
        strip.innerHTML = `<b class="d">${esc(s.name)}</b>${App.standing(s)}<span class="prover-id-m inkband d">${esc(s.rungRef.model.split(' ').slice(0, 3).join(' '))}</span>${val(s.proving_x) != null ? fig(sig(val(s.proving_x)), '×') : ''}`;
        sheet.innerHTML = DEFS + head(s)
          + `<nav class="prover-rail" aria-label="Sections of ${esc(s.name)}’s page">
              <div class="prover-tabs">${SECTIONS.map(x => `<a class="d" href="${App.prover(s.id, x[0])}" data-tab="${x[0]}">${x[1]}</a>`).join('')}<i class="prover-tabs-on"></i></div></nav>`
          + criteria(s, at('criteria')) + statement(s, at('statement')) + checks(s, at('checks')) + cost(s, at('cost')) + fidelity(s, at('fidelity')) + sessions(s) + others(s);
        resolve(sheet, s); App.retire(sheet);
        const minis = sheet.querySelector('[data-minis]');
        if (minis) minis.dataset.minis.split(',').forEach(id => { const o = App.system(id); if (!o) return; const m = Card.create('prover', o, { size: 'mini' }); m.addEventListener('click', () => App.go(App.prover(o.id, cur && cur !== 'criteria' ? cur : null), { from: m })); minis.append(m); });
        pair(); fit(); watch(); place(true);
      }
      /* a plot draws itself when its section comes into view; a page put back as it was (Back, a reload) is drawn whole */
      function watch() {
        if (io) io.disconnect();
        const secs = sheet.querySelectorAll('.prover-sec');
        const whole = !('IntersectionObserver' in window) || App.reduced || App.still;
        sheet.classList.toggle('is-whole', whole);                      /* drawn in its resting state: no mark fades in */
        if (whole) { secs.forEach(n => n.classList.add('is-in')); return; }
        io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -12% 0px' });
        secs.forEach(n => io.observe(n));
      }
      /* the rail sticks at --stick. Under 1180 px the name strip joins it once it sticks (--prover-id-h): the two are one block. */
      const railTop = () => parseFloat(getComputedStyle(sheet.querySelector('.prover-rail')).top) || 0;
      const railH = () => sheet.querySelector('.prover-rail').offsetHeight + (parseFloat(getComputedStyle(root).getPropertyValue('--prover-id-h')) || 0);
      /* a change of state that is no move of the reader's (the first placement, a size, a page put back) is made in one frame */
      const flatly = (n, fn) => { n.classList.add('is-flat'); fn(); void n.offsetWidth; requestAnimationFrame(() => requestAnimationFrame(() => n.classList.remove('is-flat'))); };
      function light(now, flat) {
        const rail = sheet.querySelector('.prover-rail'), on = rail.querySelector('.prover-tabs-on'), tabs = rail.querySelector('.prover-tabs'), tab = now && rail.querySelector(`[data-tab="${now}"]`);
        rail.querySelectorAll('[data-tab]').forEach(a => a.toggleAttribute('aria-current', a === tab));
        const set = () => { if (tab) { on.style.transform = `translateX(${tab.offsetLeft}px) scaleX(${tab.offsetWidth / 100})`; on.style.opacity = 1; } else on.style.opacity = 0; };
        if (flat) flatly(rail, set); else if (on.style.opacity !== '1') flatly(on, set); else set();
        /* a row of tabs wider than a narrow window scrolls: the current tab is brought into it */
        if (tab && tabs.scrollWidth > tabs.clientWidth + 1) { const x = Math.max(0, Math.min(tab.offsetLeft - (tabs.clientWidth - tab.offsetWidth) / 2, tabs.scrollWidth - tabs.clientWidth)); if (flat || App.reduced) tabs.scrollLeft = x; else tabs.scrollTo({ left: x, behavior: 'smooth' }); }
      }
      function stick(flat) {
        const rail = sheet.querySelector('.prover-rail'); if (!rail) return;
        const stuck = rail.getBoundingClientRect().top <= railTop() + 1;
        if (stuck === root.classList.contains('is-stuck')) return;
        if (flat || App.still) flatly(root, () => root.classList.toggle('is-stuck', stuck)); else root.classList.toggle('is-stuck', stuck);
      }
      /* where the reader is: the rail says it, and so does the address. While the page travels to a section the rail
         already says that section, and does not run through the ones on the way. */
      function place(first) {
        const rail = sheet.querySelector('.prover-rail'); if (!rail || gone) return;
        stick(first);
        if (spyOff && !first) return;
        const line = railTop() + railH() + 28; let now = null;
        sheet.querySelectorAll('.prover-sec').forEach(n => { if (n.getBoundingClientRect().top <= line) now = n.dataset.sec; });
        if (now && innerHeight + scrollY >= document.documentElement.scrollHeight - 2) now = SECTIONS[SECTIONS.length - 1][0];
        if (now !== cur || first) {
          cur = now; light(now, first);
          if (!first && !quiet && !document.documentElement.classList.contains('is-finding') && (params.section || null) !== now && !(now == null && params.item)) {
            params = { id: s.id, section: now, item: null, back: isBack() }; write(now, null);
          }
        }
      }
      /* a mark on the card is the reader's: it never comes from the page moving under a pointer at rest */
      let armed = false, px = -1, py = -1;
      const letGo = () => { armed = false; clearTimeout(markT); Card.mark(card, null); };
      let raf = 0; const onScroll = () => { if (armed || card.classList.contains('has-mark')) letGo(); if (!raf) raf = requestAnimationFrame(() => { raf = 0; place(false); }); };
      addEventListener('scroll', onScroll, { passive: true });
      /* the window changed size, or the faces landed: measure again, in the same frame, and play nothing */
      App.onLayout(() => { fit(); band(); place(true); });
      function goTo(section, smooth, item) {
        const slug = item ? item.replace(/-(evidence|why)$/, '') : null;
        const sec = section && sheet.querySelector(`.prover-sec[data-sec="${section}"]`);
        const n = (item && (sheet.querySelector(`.prover-fold[data-item="${section}/${item}"]`) || sheet.querySelector(`.prover-cr[data-crit="${slug}"]`))) || sec;
        /* a section lands with its own air under the rail and nothing of the section before it in sight; an item lands 20 px under the rail */
        const y = n ? n.getBoundingClientRect().top + scrollY - railTop() - railH() - (n === sec ? -1 : 20) : 0;
        if (sec) { sec.classList.add('is-in'); cur = section; light(section, !smooth); }
        letGo(); spyOff++; const took = App.scrollTo(Math.max(0, y), smooth);
        if (!took) stick(true);
        setTimeout(() => { spyOff--; place(false); }, took + 40);
      }
      /* open one fold or one criterion; the address keeps it */
      function setItem(section, item, on) { params = { id: s.id, section, item: on ? item : null, back: isBack() }; write(section, on ? item : null); }
      function openCrit(slug, on) {
        sheet.querySelectorAll('.prover-cr').forEach(r => {
          const mine = r.dataset.crit === slug && on, b = r.querySelector('.prover-crb'), t = r.querySelector('.prover-cr-t'); if (!b) return;
          const was = !b.hidden; r.classList.toggle('is-open', mine); b.hidden = !mine; t.setAttribute('aria-expanded', mine);
          const counts = r.querySelector(':scope > .prover-counts'); if (counts) counts.hidden = mine;
          if (mine && !was) App.reveal(b.children, { stagger: 30, y: 8 });
        });
      }
      /* a fold the page opens itself (an address, Back) is drawn open, still */
      function openFold(section, item) {
        sheet.querySelectorAll('.prover-fold').forEach(d => { if (d.dataset.item === section + '/' + item && !d.open) { quiet++; d.classList.add('is-still'); d.open = true; setTimeout(() => quiet--, 0); } });
      }
      sheet.addEventListener('click', e => {
        const t = e.target.closest('.prover-cr-t');
        if (t) { const r = t.closest('.prover-cr'), on = t.getAttribute('aria-expanded') !== 'true'; openCrit(r.dataset.crit, on); setItem('criteria', r.dataset.crit, on); return; }
        const tab = e.target.closest('[data-tab]');
        if (tab && !e.metaKey && !e.ctrlKey) { e.preventDefault(); e.stopPropagation(); params = { id: s.id, section: tab.dataset.tab, item: null, back: isBack() }; write(tab.dataset.tab, null); goTo(tab.dataset.tab, true); const h = sheet.querySelector(`#prover-h-${tab.dataset.tab}`); if (h) h.focus({ preventScroll: true }); }
      }, true);
      /* the arrival of a fold's content is the style sheet's (it starts in the frame the fold opens in); here only the address */
      sheet.addEventListener('toggle', e => {
        const d = e.target; if (!d.matches || !d.matches('.prover-fold')) return;
        const [section, item] = d.dataset.item.split('/');
        if (!d.open) d.classList.remove('is-still');
        if (!quiet) setItem(section, item, d.open);
      }, true);
      /* the card and the page are the same thing: pointing at one marks the other. A row, a figure, a block: not a whole
         section, and never a tab of the rail (the rail says where the reader is, nothing else). The standing and the lead
         figure never step back: they are what the card is for. */
      const partOf = e => { const n = e.target.closest && e.target.closest('[data-part]:not(.prover-sec)'); return n && sheet.contains(n) ? n : null; };
      const markCard = part => { Card.mark(card, part); if (part) card.querySelectorAll('[data-part="standing"],[data-part="proving"],[data-part="total"]').forEach(n => n.classList.remove('is-dim')); };
      const point = e => { const n = partOf(e); clearTimeout(markT); markT = setTimeout(() => markCard(n ? n.dataset.part : null), n ? 110 : 60); };
      /* only a pointer that really moved arms the mark (a scroll fires pointerover on what arrives under a pointer at rest) */
      const onMove = e => { if (e.clientX === px && e.clientY === py) return; px = e.clientX; py = e.clientY; if (!sheet.contains(e.target)) return; if (!armed) { armed = true; point(e); } };
      addEventListener('pointermove', onMove, { passive: true });
      sheet.addEventListener('pointerover', e => { if (armed) point(e); });
      sheet.addEventListener('focusin', e => { if (e.target.matches && e.target.matches(':focus-visible')) point(e); });
      sheet.addEventListener('pointerleave', () => { clearTimeout(markT); Card.mark(card, null); }); sheet.addEventListener('focusout', () => { clearTimeout(markT); Card.mark(card, null); });
      const targetOf = p => p && [...sheet.querySelectorAll(`[data-part="${p}"]`)].find(n => n.offsetParent !== null && !n.closest('[hidden]'));
      card.addEventListener('ipc:part', e => {
        const p = e.detail.part;
        sheet.querySelectorAll('.is-lit').forEach(n => n.classList.remove('is-lit'));
        if (p) sheet.querySelectorAll(`[data-part="${p}"]`).forEach(n => n.classList.add('is-lit'));
      });
      /* a click on a part of the card that marks something on the page leads there; a click on plain stock turns the card */
      card.addEventListener('click', e => {
        const pn = e.detail && e.target.closest && e.target.closest('[data-part]'), to = pn && card.contains(pn) ? targetOf(pn.dataset.part) : null;
        if (!to) { turn(); return; }
        const sec = to.closest('.prover-sec'); let took = 420;
        if (sec === to) goTo(sec.dataset.sec, true); else { letGo(); spyOff++; took = App.scrollTo(to, true, { block: 'center' }); setTimeout(() => { spyOff--; place(false); }, took + 40); }
        if (sec) sec.classList.add('is-in');
        clearTimeout(litT); litT = setTimeout(() => { to.classList.add('is-lit', 'is-shown'); litT = setTimeout(() => to.classList.remove('is-shown', 'is-lit'), 900); }, took);
      });
      /* left and right: the next prover on the same model. The same card takes the other record, and its numerals roll. */
      const step = d => { const list = s.rungRef.systems, n = list[(list.indexOf(s) + d + list.length) % list.length]; if (n !== s) App.go(App.prover(n.id, cur && cur !== 'criteria' ? cur : null), { replace: true }); };
      App.keys({ f: turn, ArrowRight: () => step(1), ArrowLeft: () => step(-1) });

      draw(); band();
      App.reveal(sheet.querySelector('.prover-head').children, { stagger: 40, y: 10 });
      /* an address with a section lands there, unless the frame brings the reader back to where they were (how.y). Either
         way the rail is placed before the first frame is painted: no strip that slides in, no line that travels, on arrival. */
      requestAnimationFrame(() => { if (gone) return; if (params.section && how.y == null && scrollY < 4) goTo(params.section, false, params.item); place(true); });
      return {
        update(p, route, how) {
          how = how || {};
          if (quiet) { params = p; return true; }
          const n = App.system(p.id); if (!n) return false;
          if (turning) { params = p; side(p.back); return true; }
          if (n !== s) {
            const was = cur; s = n; params = p; Card.mark(card, null); Card.update(card, s); card.dataset.key = App.key('card', s.id); side(p.back); draw(); band();
            App.reveal(sheet.querySelector('.prover-head').children, { stagger: 30, y: 8 });
            if (how.y == null) { if (p.section) goTo(p.section, false, p.item); else if (was) window.scrollTo(0, 0); }
            return true;
          }
          /* Back and Forward put the card back on the side it showed, and an address that asks for the back gets it. A link
             inside the page does not turn a card that lies on its back: the address takes the side the card shows (written
             once this update has returned). */
          if (how.pop || p.back) { if (isBack() !== !!p.back) side(p.back); }
          else if (isBack()) { p = Object.assign({}, p, { back: isBack() }); Promise.resolve().then(() => { if (!gone && params === p) write(p.section, p.item); }); }
          const moved = p.section !== params.section; params = p;
          if (p.section === 'criteria' && p.item !== 'scope') { const slug = p.item ? p.item.replace(/-(evidence|why)$/, '') : null; openCrit(slug, !!slug); }
          if (p.item) openFold(p.section, p.item);
          if (how.y == null && (moved || p.item || how.same)) goTo(p.section, !how.pop, p.item);
          return true;
        },
        unmount() { gone = true; removeEventListener('scroll', onScroll); removeEventListener('pointermove', onMove); if (io) io.disconnect(); clearTimeout(markT); clearTimeout(litT); },
      };
    },
  });
})();
