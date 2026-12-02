/* learn.js: the Learn hub, the steps of one request (in chapters, ending on the card) and the articles.
   Routes  #/learn[?prover=<id>][&side=back]                    the hub
           #/learn/<step>?prover=<id>[&open=rule][&side=back|front]   a step: one entry of the history each. side is in
                                                                the address when the card is not on the side the step prints
           #/learn/read/<article>[?from=<step>&prover=<id>]     an article
           An address the view reads another way is rewritten (canon): an unknown step or article is the hub, an
           unknown prover or key is dropped, a step named by an alias takes its own name.
   Layout  two forms, one test (ONE, the query of css/learn.css): two columns, or one column with a fixed foot.
           The drawing is laid out from the width of its own box (buildDraw), again on App.onLayout, still.
   Words   the glossary and the articles are read from VIEW.learn at run time; the Checks page's words are in
           LearnData (data/learn.js, written by the site build). Retired words change at display only (RETIRED below).
           A sentence that is neither is wrapped in own(), or listed at the foot of this file ("wording to check").
   Figures every one is read or computed from the board (App.board, from IP); units are the card's (Card.fmt): GPU time of a
           reply in GPU-s on both sides of a division, s for the time to check alone. No printed ratio is computed here.
           Two lines are a prover's page's own (PROVER_DATA, read when it is there): the two routes, how the sides were split.
*/
(function () {
  'use strict';
  const { esc, el } = App, IP = window.IP, Card = window.Card, V = window.VIEW || {};
  const D = window.LearnData || { passages: {}, checks: {}, undecided: { lead: '', causes: {} }, figures: {}, cost: {}, criteria: {} };
  const L = V.learn || { title: 'Learn', lead: '', tracks: [], glossary: { title: 'Glossary', text: '' } };
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const val = o => (o && typeof o === 'object' && 'v' in o) ? o.v : (o == null ? null : o);
  const has = o => val(o) != null;
  const F = Object.assign({ gpus: s => IP.sig(s) + ' GPU-s' }, Card.fmt), NP = IP.request.prompt_tokens, NR = IP.request.output_tokens;
  const PD = id => (window.PROVER_DATA && window.PROVER_DATA[id]) || null;      /* the words of a prover's page, as the site prints them */
  const shortModel = m => String(m).split(' ').slice(0, 3).join(' ');
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
  /* the one-column form (css/learn.css has the same query): the card under the reading column, Back and Next in a fixed foot */
  const ONE_Q = matchMedia('(max-width:1099px),(max-height:649px)'), ONE = () => ONE_Q.matches;
  const ARR = App.icon.arrow, ARL = App.icon.back;
  const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  /* the value of a cubic-bezier easing at a share of its time: where a thing in flight is, before it is drawn */
  const bez = (x1, y1, x2, y2) => x => { let lo = 0, hi = 1, t = x; for (let i = 0; i < 18; i++) { t = (lo + hi) / 2; if (3 * x1 * t * (1 - t) * (1 - t) + 3 * x2 * t * t * (1 - t) + t * t * t < x) lo = t; else hi = t; } return 3 * y1 * t * (1 - t) * (1 - t) + 3 * y2 * t * t * (1 - t) + t * t * t; };
  const FLY_X = [.3, .55, .25, 1], FLY_Y = [.55, 0, .35, 1], flyX = bez(...FLY_X), flyY = bez(...FLY_Y);

  /* ================= the site's words ================= */
  const PAGES = L.tracks.flatMap(t => t.pages.map(p => Object.assign({ track: t.name }, p)));
  const page = slug => PAGES.find(p => p.slug === slug) || null;
  const GLOSS = new Map(String((L.glossary && L.glossary.text) || '').split(/^### /m).slice(1).map(b => { const i = b.indexOf('\n'); return [b.slice(0, i).trim().toLowerCase(), { name: b.slice(0, i).trim(), text: b.slice(i).trim() }]; }));
  /* retired words, changed at display only: the stored text is untouched */
  const RETIRED = [
    [/\bThe petals are\b/g, 'The criteria are'], [/\bthe glyph never changes\b/g, 'they never change'], [/\bthe glyph grades\b/g, 'the criteria grade'], [/\bthe glyph records\b/g, 'the criteria record'],
    [/\bthe \[glyph petal\]\([^)]*\)/g, 'the criterion'], [/\bglyph petal\b/g, 'criterion'], [/\bthe glyph\b/g, 'the criteria'], [/\bThe glyph\b/g, 'The criteria'], [/\bglyph\b/g, 'criteria'],
    [/\bA petal grade\b/g, 'A grade'], [/\bpetals\b/g, 'criteria'], [/\bpetal\b/g, 'criterion'],
    [/\bAt Level 1, /g, 'On the ladder, '], [/\bLevel 1\b/g, 'the ladder'], [/\bmodel rung\b/g, 'model'], [/\bOn a system page, the proof file\b/g, 'The proof file'],
    [/\bwhich the row states\b/g, 'which the card states'],      /* the site's rows are cards here */
  ];
  const retire = t => App.words(RETIRED.reduce((a, [re, to]) => a.replace(re, to), String(t == null ? '' : t)));      /* the forms of the site's own markup first, then the frame's list */
  /* a link of the site's pages, as a route here */
  function route(href) {
    const m = /^\/([a-z0-9.-]*)(?:#(.+))?$/.exec(href); if (!m) return null; const pg = m[1], at = m[2];
    if (pg === '') return App.href('');
    if (pg === 'checks') {
      if (!at) return App.rule('checks');
      if (IP.check_names[at]) return App.rule('checks', at);
      if (IP.criteria_names[at]) return App.rule('criteria', at);
      if (/^(multiple|rate|cost|check-time|proof-size|fidelity-figure|kl)$/.test(at)) return App.rule('figures', at);
      if (/^(order|unranked)$/.test(at)) return App.rule('order');
      if (/^(glyph|reading)$/.test(at)) return App.rule('criteria');
      if (/^(not-run|nr-)/.test(at)) return App.notRun();
      return App.rule('checks');
    }
    if (pg === 'mandate') return App.href('about');
    if (pg === 'glossary') return App.term(at);
    if (pg === 'autoresearch') return App.href('autoresearch');
    if (page(pg)) return App.href(['learn', 'read', pg]);
    if (App.system(pg)) return App.prover(pg, at === 'glyph' ? 'criteria' : at);
    return null;
  }
  const termLink = (name, label) => `<a class="term" href="${esc(App.term(name))}">${label}</a>`;
  /* the site's inline marks: [[term]], [[term|label]], [label](link), **strong**, `code`, 2^-128 */
  function inline(t) {
    let h = esc(t);
    h = h.replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, (m, a, b) => termLink(a, b)).replace(/\[\[([^\]]+)\]\]/g, (m, a) => termLink(a, a));
    h = h.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, label, href) => {
      if (/^https?:/.test(href)) return `<a class="lnk" href="${href}" target="_blank" rel="noopener">${label}</a>`;
      const r = route(href.replace(/&amp;/g, '&')); return r ? `<a class="lnk" href="${esc(r)}">${label}</a>` : label;
    });
    h = h.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|[^*\w])\*([^*]+)\*(?=[^*\w]|$)/g, '$1<em>$2</em>').replace(/`([^`]+)`/g, '<code>$1</code>');
    return h.replace(/(\b2|\/2)\^(-?\d+)/g, (m, a, b) => `${a}<sup>${b.replace('-', '−')}</sup>`);
  }
  const sents = t => String(t == null ? '' : t).replace(/\s+/g, ' ').trim().split(/(?<=[.?!])\s+(?=[A-Z"“(\[])/);
  /* which sentences: a count from the start, or a list of indexes and of sentence openings */
  const pick = (t, which) => { const s = sents(t); return (which == null ? s : typeof which === 'number' ? s.slice(0, which) : which.map(i => typeof i === 'string' ? s.find(x => x.startsWith(i)) : s[i]).filter(Boolean)).join(' '); };
  const words = (t, which) => inline(retire(pick(t, which)));
  const clip = (t, at) => { const i = String(t).indexOf(at); return i < 0 ? String(t) : String(t).slice(0, i).replace(/[,;:]$/, '') + '.'; };
  /* a term of the glossary and its definition: the term opens its entry */
  function gdef(name, which) {
    const g = GLOSS.get(String(name).toLowerCase()); if (!g) return '';
    const link = t => `<a class="term learn-term" href="${esc(App.term(g.name))}">${t}</a>`, h = words(g.text, which == null ? 1 : which);
    const m = new RegExp('^((?:An?|The) )?(' + esc(retire(g.name)).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')(?![\\w-])', 'i').exec(h);
    return m ? (m[1] || '') + link(m[2]) + h.slice(m[0].length) : link(esc(g.name)) + ' ' + h;
  }
  /* a term alone: it opens its entry (a step prints its terms so; the hub keeps the sentence of Prover) */
  const term = name => { const g = GLOSS.get(String(name).toLowerCase()); return g ? `<a class="term" href="${esc(App.term(g.name))}">${esc(retire(g.name))}</a>` : ''; };
  const gtext = name => (GLOSS.get(String(name).toLowerCase()) || { text: '' }).text;
  const art = (slug, opening) => { const p = page(slug); return p ? words(p.text.replace(/^:::.*$/gm, ' '), [opening]) : ''; };
  const own = t => t;                                         /* marks a sentence written for Learn (plain text): see the foot of this file */
  const STATEMENT = (() => { const m = /\*([^*]+)\*/.exec(gtext('Statement')); return m ? cap(m[1].trim()) + '.' : ''; })();

  /* ================= figures and small pieces ================= */
  const figHTML = t => { t = String(t); const m = /^(.*?)(×| (?:ms|s|MB|GPU-h|GPU-s|%))$/.exec(t); return m ? `<span class="fig"><b>${esc(m[1])}</b><i${m[2] === '×' ? ' class="x"' : ''}>${esc(m[2].trim())}</i></span>` : `<span class="fig"><b>${esc(t)}</b></span>`; };
  const pre = t => t ? `<p class="learn-pre">${esc(t)}</p>` : '';
  const post = t => t ? `<p class="learn-pre is-post">${esc(t)}</p>` : '';
  const hero = (t, cls) => `<p class="learn-hero${cls ? ' ' + cls : ''}" data-fly>${figHTML(t)}</p>`;
  const nilHero = t => `<p class="learn-hero is-nil"><span class="fig"><b>${esc(t)}</b></span></p>`;
  const say = h => `<p class="learn-say">${h}</p>`, sub = h => h ? `<p class="learn-sub">${h}</p>` : '';
  const gradeInk = c => c.ink === 'green' ? 'is-green' : c.ink === 'amber' ? 'is-amber' + (c.step === 'amber_lower' ? ' is-lower' : '') : c.ink === 'red' ? 'is-red' : 'is-hollow';
  const checkInk = k => k.state === 'held' ? 'is-green' : k.state === 'failed' ? 'is-red' : 'is-hollow';
  const copyPct = (r, id) => { const k = (r.fidelity_copies || []).find(x => x.id === id); return k && k.percent != null ? k.percent : null; };
  const whyNot = (o, c) => (o && o.cause) || (!has(c.sv.gpu_s) && c.sv.cause) || '';
  const ctx = s => { const r = s.rungRef; return { s, r, sv: r.serving, name: s.name, model: shortModel(r.model) }; };

  /* ================= the walk: 25 steps in 6 chapters ================= */
  const CH = [['The request', 'Request'], ['The cost', 'Cost'], ['The proof', 'Proof'], ['Our six checks', 'Checks'], ['Trust in a proof', 'Trust'], ['The card', 'Card']];
  const ALLP = ['once', 'prompt', 'model', 'reply', 'proof', 'verifier'];
  const CK = Object.keys(IP.check_names), CR = Object.keys(IP.criteria_names);
  const CHECK_STEP = { run: 'run-check', model: 'model-check', prompt: 'prompt-check', reply: 'reply-check', no_weight_file: 'verify-check', fidelity: 'fidelity-check' };
  const CRIT_STEP = { unforgeable: 'integrity', weights_hidden: 'confidentiality', faithful_model: 'fidelity-criterion', machine_checked: 'formally-verified', no_trusted_party: 'trust-assumptions' };
  const REJ = { held: 'Rejected', failed: 'Accepted' };
  const CHECK_DRAW = {
    run: { lit: ['prompt', 'model', 'reply', 'proof', 'verifier'], at: ['prompt', 'verifier'], verdict: { held: 'Accepted' } },
    model: { lit: ['model', 'proof', 'verifier'], at: ['model', 'model'], alt: 'model', verdict: REJ },
    prompt: { lit: ['prompt', 'proof', 'verifier'], at: ['prompt', 'prompt'], alt: 'prompt', verdict: REJ },
    reply: { lit: ['reply', 'proof', 'verifier'], at: ['reply', 'reply'], alt: 'reply', verdict: REJ },
    no_weight_file: { lit: ['prompt', 'reply', 'proof', 'verifier'], at: ['verifier', 'verifier'], strike: true, verdict: { held: 'Verdict reached' } },
    fidelity: { lit: ['model', 'reply'], at: ['model', 'reply'], verdict: {} },
  };
  const CHECK_MEAN = {
    run: () => words(D.passages.binding, [0]),
    model: () => art('how-a-check-works', 'Because each tampered test'),
    prompt: () => art('proof-of-inference', 'Passing these checks'),
    reply: () => words(gtext('Passed (check)'), [1]),
    no_weight_file: () => art('how-a-check-works', 'The [[verifier]] receives only'),
    fidelity: () => '',
  };
  const CHECK_TERM = { fidelity: 'Matched leading tokens' };
  /* the sixth check is named apart from the criterion Fidelity, wherever its step is listed */
  const CHECK_TAB = k => k === 'fidelity' ? IP.check_names[k] + ' check' : IP.check_names[k];
  const CRIT_DRAW = {
    unforgeable: { lit: ['proof', 'verifier'], at: ['proof', 'proof'] }, weights_hidden: { lit: ['model', 'proof'], at: ['model', 'proof'] },
    faithful_model: { lit: ['model', 'reply'], at: ['model', 'reply'] }, machine_checked: { lit: ['proof', 'verifier'], at: ['verifier', 'verifier'] },
    no_trusted_party: { lit: ['once', 'verifier'], at: ['once', 'once'] },
  };
  const SCALE = ['Not met', 'Partly met', 'Mostly met', 'Met'];
  const stepHref = (id, q) => App.href(['learn', id], q);
  const deepProver = (c, section, label) => [`${c.name}: ${label}`, App.prover(c.s.id, section)];

  /* a check's state for this prover, with whose move it is when it is not decided */
  function stateLine(c, k) {
    const st = c.s.checks.find(x => x.id === k); if (!st) return '';
    let w;
    if (st.state === 'held') w = `Passed for ${c.name}`;
    else if (st.state === 'failed') w = `Failed for ${c.name}`;
    else if (st.cause === 'not run') w = `Not run yet for ${c.name}`;
    else { const cause = st.cause && D.undecided.causes[st.cause] ? D.undecided.causes[st.cause].replace(/\.$/, '').replace(/^./, x => x.toLowerCase()) : st.cause || ''; w = `Not decided for ${c.name}` + (cause ? ': ' + cause : ''); }
    return `<p class="learn-state" data-fly>${App.cell(checkInk(st))}<span>${esc(w)}</span></p>`;
  }
  /* a grade that rests on our reading of the publisher's words says so (VIEW rows[].glyph[].reading) */
  const viewRow = id => { for (const r of (V.rungs || [])) for (const x of (r.rows || [])) if (x.system === id) return x; return null; };
  const reading = (s, k) => typeof Card.reading === 'function' ? !!Card.reading(s, k) : !!(((viewRow(s.id) || {}).glyph || []).find(g => g.id === k) || {}).reading;
  const readingLink = () => `<a class="term learn-reading" href="${esc(App.rule('criteria', 'reading'))}">our reading</a>`;
  /* the five criteria in their own order, each with its cell and its grade, as the card prints them: nothing sorted, nothing counted */
  function scaleHTML(c) {
    return `<ol class="learn-five">${CR.map(id => c.s.criteria.find(x => x.id === id)).filter(Boolean).map(k => `<li><a data-step href="${esc(stepHref(CRIT_STEP[k.id], { prover: c.s.id }))}">${esc(k.name)}</a>${App.grade(k)}${reading(c.s, k.id) ? readingLink() : ''}</li>`).join('')}</ol>`;
  }
  function trackHTML(c, cr) {
    const at = SCALE.indexOf(cr.grade), mine = `<b class="learn-grade" data-fly><i class="learn-cell ${gradeInk(cr)}"></i>${esc(cr.grade)}</b>` + (reading(c.s, cr.id) ? readingLink() : '');
    return `<p class="learn-track">${at < 0 ? mine + '<i class="learn-gap"></i>' : ''}${SCALE.map((g, i) => at === i ? mine : `<span class="${i === 3 ? 'is-end' : ''}">${g}</span>`).join('<i class="learn-ln"></i>')}</p>`;
  }
  /* each side as a division: its proving time over its own serving time */
  function sidesHTML(c) {
    const sd = c.s.sides, mx = Math.max(val(sd.prompt.serving_gpu_s), val(sd.reply.serving_gpu_s));
    const one = id => { const o = sd[id]; return `<div class="learn-side-${id}"><p><em></em>${has(o.proving_gpu_s) ? figHTML(F.gpus(val(o.proving_gpu_s))) : '<b>not measured</b>'}<span>to prove</span></p><p><em>÷</em>${figHTML(F.gpus(val(o.serving_gpu_s)))}<span>to serve</span></p><i class="learn-len" style="--len:${(val(o.serving_gpu_s) / mx).toFixed(4)}"></i><p class="is-res"><em>=</em>${has(o.proving_x) ? figHTML(F.x(val(o.proving_x))) : '<b>not measured</b>'}</p></div>`; };
    return `<div class="learn-sides">${one('prompt')}${one('reply')}</div>`;
  }

  /* how the split was taken, in the site's line (a prover's page, Cost); built from the record in the same words when the page holds none */
  function sidesNote(c) {
    const pd = PD(c.s.id), sd = c.s.sides, pos = (sd && sd.positions) || {}, np = pos.prompt == null ? NP : pos.prompt, nr = pos.reply == null ? NR : pos.reply;
    const built = (sd.proving_core === 'adapter_phases' ? 'proving of each side as the adapter reports it, the rest apportioned by position' : 'proving apportioned by position') + `: ${np} prompt, ${nr} reply`;
    const t = String((pd && pd.cost && pd.cost.sides_note) || '').replace(/<[^>]+>/g, '').replace(/\{prompt_positions\}/g, np).replace(/\{reply_positions\}/g, nr);
    return cap(t && !/[{}]/.test(t) ? t : built);
  }
  /* the figures a step needs: by side, and of the whole */
  const bySide = c => { const sd = c.s.sides; return !!(sd && has(sd.prompt.proving_x) && has(sd.reply.proving_x) && has(sd.prompt.serving_gpu_s) && has(sd.reply.serving_gpu_s)); };
  const whole = c => has(c.s.total_x) && has(c.s.total_gpu_s) && has(c.sv.gpu_s);
  const perProof = n => n === 1 ? '1 reply' : `${n} replies`;
  /* why a board holds no figures by side, in the site's sentence (the Checks page, under Tokens per second), when it has one */
  function notBySide() {
    const sec = window.RULES && window.RULES.checks.sections.find(x => x.id === 'figures');
    const row = sec && sec.entries.flatMap(e => e.rows || []).find(r => /not timed separately/.test(r.h || ''));
    return row ? esc(retire(String(row.h).replace(/<[^>]+>/g, '').replace(/&#x27;/g, "'"))) : '';
  }

  const STEPS = [
    { id: 'request', ch: 0, title: 'One request', lit: ['prompt', 'model', 'reply'], brk: [['prompt', 'reply']], subs: true, play: 'both',
      body: c => ({ call: pre(own('Every prover receives the exact same request')) + hero(`${NP} + ${NR}`) + post(own('tokens: a prompt read, a reply written')),
        terms: ['Prover', 'Token'], deep: [['Rules: the six checks', App.rule('checks')]] }) },
    { id: 'serving', ch: 0, title: 'Serving', lit: ['prompt', 'model', 'reply'], brk: [['prompt', 'reply']], mark: 'model', nil: c => !has(c.sv.gpu_s),
      body: c => ({ call: has(c.sv.gpu_s) ? pre('Serving one reply takes') + hero(F.gpus(val(c.sv.gpu_s))) : pre('Serving one reply, in GPU time') + nilHero('not measured') + post(c.sv.cause),
        terms: ['Serving baseline'], mean: [own('Every multiple that follows is a cost divided by this time.')], deep: [[c.model, App.model(c.r.id)], ['Rules: Cost vs serving', App.rule('figures', 'multiple')]] }) },
    { id: 'statement', ch: 0, title: 'What a proof shows', lit: ['prompt', 'model', 'reply', 'proof', 'verifier'], brk: [['prompt', 'proof']], born: ['proof', 'verifier'],
      body: c => ({ call: pre(own('An accepted proof shows')) + say(esc(STATEMENT)),
        terms: ['Commitment'], mean: [words((page('proof-of-inference') || {}).summary, [1])], deep: [['Article: What a proof shows', App.href(['learn', 'read', 'proof-of-inference'], { from: 'statement', prover: c.s.id })], deepProver(c, 'statement', 'Statement')] }) },

    { id: 'proving', ch: 1, title: 'Proving one reply', part: 'proving', also: ['replies-per-proof'], side: 'front', lit: ['prompt', 'model', 'reply', 'proof'], brk: [['prompt', 'reply'], ['proof', 'proof']], nil: c => !has(c.s.proving_x),
      ptag: c => c.s.replies_per_proof ? perProof(c.s.replies_per_proof) : '',
      body: c => ({ places: [{ at: 'prompt', fig: has(c.sv.gpu_s) ? F.gpus(val(c.sv.gpu_s)) : 'not measured', lab: 'to serve it' },
          { at: 'proof', fig: has(c.s.proving_gpu_s) ? F.gpus(val(c.s.proving_gpu_s)) : 'not measured', lab: 'to prove it', lab2: !has(c.s.proving_gpu_s) || !c.s.replies_per_proof ? '' : own(c.s.replies_per_proof === 1 ? 'one proof' : `1/${c.s.replies_per_proof} of one proof`) }],
        call: has(c.s.proving_x) ? pre('Proving one reply costs') + hero(F.x(val(c.s.proving_x))) + post('serving it') : pre('Proving one reply, as a multiple of serving it') + nilHero('not measured') + post(whyNot(c.s.proving_x, c)),
        terms: ['Proving vs serving'], deep: [deepProver(c, 'cost', 'Cost'), ['Rules: Proving vs serving', App.rule('figures', 'proving')]] }) },
    { id: 'two-sides', ch: 1, title: 'Reading, writing', mark: 'proving', lit: ['prompt', 'reply'], brk: [['prompt', 'prompt'], ['reply', 'reply']], nil: c => !bySide(c),
      body: c => { const sd = c.s.sides, deep = [deepProver(c, 'cost', 'Cost')];
        if (!bySide(c)) return { call: pre(own('Proving each side, as a multiple of serving that side')) + nilHero('not measured') + post(sd && sd.cause), mean: [sd ? '' : notBySide()], deep };
        const hi = val(sd.prompt.proving_x) > val(sd.reply.proving_x) && val(sd.prompt.serving_gpu_s) < val(sd.reply.serving_gpu_s) && val(sd.prompt.proving_gpu_s) <= val(sd.reply.proving_gpu_s) * 1.02;
        return { call: say(esc(own(hi ? 'The prompt side’s multiple is higher because a prompt is cheaper to serve, not costlier to prove.' : 'Each side has its own multiple: its proving time divided by its own serving time.'))), sides: true,
          note: sidesNote(c), mean: [], deep }; } },
    { id: 'writing', ch: 1, title: 'Writing, then proving', part: 'total', side: 'back', lit: ['prompt', 'model', 'reply', 'proof'], brk: [['model', 'reply'], ['proof', 'proof']], play: 'write', nil: c => !whole(c),
      body: c => { const ok = whole(c);
        return { places: [{ at: 'model', fig: has(c.s.generation_gpu_s) ? F.gpus(val(c.s.generation_gpu_s)) : 'not measured', lab: 'for the prover to write it' }, { at: 'proof', fig: has(c.s.proving_gpu_s) ? F.gpus(val(c.s.proving_gpu_s)) : 'not measured', lab: 'to prove it' }],
          call: ok ? pre('Writing a reply this prover’s way, then proving it, costs') + hero(F.x(val(c.s.total_x))) + post('serving it') + `<p class="learn-sum">${figHTML(F.gpus(val(c.s.total_gpu_s)))}<span>${own('to write it and prove it')}</span><em>÷</em>${figHTML(F.gpus(val(c.sv.gpu_s)))}<span>to serve it</span></p>`
            : pre('Writing a reply this prover’s way, then proving it, as a multiple of serving it') + nilHero('not measured') + post(whyNot(c.s.total_x, c)),
          terms: ['Generation'], deep: [deepProver(c, 'cost', 'Cost'), ['Rules: Cost vs serving', App.rule('figures', 'multiple')]] }; } },
    { id: 'one-time-work', ch: 1, title: 'One-time work', part: 'one-time', side: 'back', lit: ['once', 'model'], brk: [['once', 'once']], born: ['once'], nil: c => !(c.s.once && has(c.s.once.gpu_s)),
      body: c => ({ call: c.s.once && has(c.s.once.gpu_s) ? pre(own('Before any reply, the prover spends')) + hero(F.gpuh(val(c.s.once.gpu_s))) + post(own('once, whatever the request')) : pre(own('GPU time spent once, before any reply')) + nilHero('not measured'),
        terms: ['One-time work'], deep: [deepProver(c, 'cost', 'Cost'), ['Rules: One-time work', App.rule('figures', 'one-time')]] }) },

    { id: 'proof-size', ch: 2, title: 'Proof size', part: 'proof-size', side: 'front', lit: ['proof'], brk: [['proof', 'proof']], nil: c => !has(c.s.proof_bytes),
      body: c => ({ call: has(c.s.proof_bytes) ? pre(own('The proof weighs')) + hero(F.mb(val(c.s.proof_bytes))) + post('per reply') : pre('Proof size per reply') + nilHero('not measured'),
        terms: ['Proof'], mean: [words(clip(D.figures['proof-size'], ' ('))], deep: [deepProver(c, 'cost', 'Cost'), ['Rules: Proof size per reply', App.rule('figures', 'proof-size')]] }) },
    { id: 'checking', ch: 2, title: 'Checking the proof', part: 'verify-time', side: 'front', lit: ['prompt', 'reply', 'proof', 'verifier'], brk: [['verifier', 'verifier']], scan: true, nil: c => !has(c.s.verify_s),
      body: c => ({ call: has(c.s.verify_s) ? pre(own('Checking the proof takes')) + hero(F.s(val(c.s.verify_s))) + post('per reply') : pre('Time to check the proof, per reply') + nilHero('not measured'),
        terms: ['Verifier'], mean: [art('how-a-check-works', 'The [[verifier]] receives only')], deep: [deepProver(c, 'cost', 'Cost'), ['Rules: Verify time per reply', App.rule('figures', 'check-time')]] }) },
    { id: 'fidelity', ch: 2, title: 'The proved copy', part: 'fidelity', side: 'front', lit: ['model', 'reply'], brk: [['model', 'reply']], fid: true, nil: c => !(c.s.fidelity && c.s.fidelity.percent != null),
      body: c => { const f = c.s.fidelity && c.s.fidelity.percent, deep = [deepProver(c, 'fidelity', 'Fidelity'), ['Rules: Fidelity figure', App.rule('figures', 'fidelity-figure')]];
        if (f == null) return { call: pre(own('Reply positions where the proved copy picks the original model’s token')) + nilHero('not measured'), terms: ['Quantization'], deep };
        const q8 = copyPct(c.r, 'q8_0'), q4 = copyPct(c.r, 'q4_k_m');
        return { call: pre(own('The proved copy picks the original model’s token at')) + hero(F.pct(f)) + post(own('of reply positions')) + (q8 != null && q4 != null ? `<p class="learn-pair"><span>${figHTML(F.pct(q8))}<i>8-bit copy</i></span><span>${figHTML(F.pct(q4))}<i>4-bit copy</i></span></p>` : ''),
          terms: ['Quantization'], note: own(`Drawing: ${NR - Math.round(NR * f / 100)} of ${NR} positions dimmed, not the real ones.`), deep }; } },

    ...CK.map(k => ({ id: CHECK_STEP[k], ch: 3, title: IP.check_names[k] + ' check', tab: CHECK_TAB(k), check: k, part: 'check:' + k, side: 'back', lit: CHECK_DRAW[k].lit, brk: [CHECK_DRAW[k].at], scan: k !== 'fidelity',
      body: c => { const st = c.s.checks.find(x => x.id === k), d = D.checks[k] || {};
        return { call: say(words(d.says)) + stateLine(c, k), terms: CHECK_TERM[k] ? [CHECK_TERM[k]] : [], mean: [CHECK_MEAN[k](), st && st.state !== 'held' && st.state !== 'failed' ? words(D.undecided.lead, [0]) : ''],
          rule: { label: 'The rule', html: `<dl class="learn-rule"><div><dt>Passes when</dt><dd>${words(d.passes)}</dd></div><div><dt>Fails when</dt><dd>${words(d.fails)}</dd></div></dl>` },
          deep: [deepProver(c, 'checks', 'Checks'), [`Rules: ${IP.check_names[k]} check`, App.rule('checks', k)]] }; } })),
    { id: 'standing', ch: 3, title: 'Passed, or not yet', part: 'standing', also: ['position'], side: 'front', lit: ALLP, brk: [], labels: false,
      body: c => ({ call: `<p class="learn-hero is-word" data-fly><span class="fig"><b>${esc(c.s.standing)}</b></span></p>` + post(cap(Card.standing(c.s).detail)),
        mean: [words(D.passages.passed, [2]), c.s.passed ? '' : words(D.undecided.lead, [0, 1])], deep: [deepProver(c, 'checks', 'Checks'), ['Rules: the six checks', App.rule('checks')]] }) },

    { id: 'criteria', ch: 4, title: 'Five criteria', lit: ALLP, brk: [], labels: false,
      body: c => ({ call: say(words(D.passages.not_tested, [0])) + sub(words(D.passages.not_tested, [1])) + scaleHTML(c),
        mean: [words(gtext('Glyph'), [2])], deep: [deepProver(c, 'criteria', 'Criteria'), ['Rules: Criteria and grades', App.rule('criteria')]] }) },
    ...CR.map(k => ({ id: CRIT_STEP[k], ch: 4, title: IP.criteria_names[k], crit: k, part: 'criterion:' + k, side: 'front', lit: CRIT_DRAW[k].lit, brk: [CRIT_DRAW[k].at],
      body: c => { const cr = c.s.criteria.find(x => x.id === k) || { grade: 'Not decided', ink: 'hollow' }, d = D.criteria[k] || { lead: '', grades: {} }, rule = d.grades[cr.grade];
        return { call: say(esc(cr.ask || IP.criteria_asks[k])) + trackHTML(c, cr), mean: [words(sents(d.lead).slice(1).join(' '))],
          rule: rule || cr.reason ? { label: `Why ${cr.grade}`, html: (rule ? `<p>${words(rule)}</p>` : '') + (cr.reason ? `<p><b>${esc(c.name)}</b> ${inline(cr.reason)}</p>` : '') } : null,
          deep: [deepProver(c, 'criteria', 'Criteria'), [`Rules: ${IP.criteria_names[k]}`, App.rule('criteria', k)]] }; } })),

    { id: 'models', ch: 5, title: 'One model at a time', mark: 'model', lit: ['model'], brk: [['model', 'model']], nil: c => !has(c.sv.gpu_s),
      body: c => { const others = App.board.rungs.filter(r => r.id !== c.r.id).map(r => `<span><b>${esc(shortModel(r.model))}</b>${has(r.serving.gpu_s) ? figHTML(F.gpus(val(r.serving.gpu_s))) : '<i>not measured</i>'}</span>`).join('');
        return { call: (has(c.sv.gpu_s) ? pre(own(`${c.name}’s multiples are all divided by`)) + hero(F.gpus(val(c.sv.gpu_s))) + post(own(`${c.model}’s serving time`)) : pre(own(`${c.name}’s multiples would be divided by the time to serve one reply on ${c.model}`)) + nilHero('not measured') + post(c.sv.cause)) + `<p class="learn-others">${others}</p>`,
          mean: [art('how-a-check-works', 'Systems on different models')], deep: [['Rules: Order of the cards', App.rule('order')], [c.model, App.model(c.r.id)]] }; } },
    { id: 'card', ch: 5, title: 'The card', final: true, lit: [], brk: [] },
  ];
  const SI = id => STEPS.findIndex(s => s.id === id), LAST = STEPS.length - 1;
  /* a step whose figure this prover does not have: it keeps its tab and its address, and Next and Previous pass over it */
  const isNil = (i, c) => !!(STEPS[i] && STEPS[i].nil && STEPS[i].nil(c));
  const stepFrom = (i, d, c) => { let n = i + d; while (n > 0 && n < LAST && isNil(n, c)) n += d; return n; };
  const chapterStart = (ch, c) => { const list = STEPS.map((s, k) => k).filter(k => STEPS[k].ch === ch), k = list.find(k => !isNil(k, c)); return k == null ? list[0] : k; };
  /* other places name a step by a section, a check, a criterion or a part of the card: all of these answer */
  const ALIAS = { proof: 'statement', once: 'one-time-work', 'one-time': 'one-time-work', total: 'writing', cost: 'proving', sides: 'two-sides', 'prompt-side': 'two-sides', 'reply-side': 'two-sides',
    size: 'proof-size', verify: 'checking', 'verify-time': 'checking', 'check-time': 'checking', checks: 'run-check', check: 'run-check', passed: 'standing', trust: 'criteria', glyph: 'criteria', model: 'models', position: 'models', sessions: 'proving',
    'fidelity-figure': 'fidelity', multiple: 'proving', 'replies-per-proof': 'proving', name: 'request', imprint: 'card', pin: 'card', order: 'models', 'the-card': 'card' };
  CK.forEach(k => { ALIAS[k] = ALIAS['check:' + k] = CHECK_STEP[k]; }); ALIAS.fidelity = 'fidelity';
  CR.forEach(k => { ALIAS[k] = ALIAS['criterion:' + k] = CRIT_STEP[k]; });
  const stepIndex = id => { id = String(id == null ? '' : id).toLowerCase(); if (/^\d+$/.test(id)) return Math.max(0, Math.min(LAST, +id - 1)); let i = SI(id); if (i < 0 && ALIAS[id]) i = SI(ALIAS[id]); return i; };
  /* the part of the card a step prints, and the step a part of the card leads to */
  const PART_STEP = p => p === 'criteria' ? 'criteria' : p === 'checks' ? 'run-check' : (STEPS.find(s => s.part === p || (s.also || []).includes(p)) || {}).id || (p === 'model' ? 'models' : p === 'name' ? 'request' : null);
  const BASE = ['name', 'model', 'imprint', 'pin'];
  const printedAt = i => { const out = new Set(BASE); STEPS.slice(0, i + 1).forEach(s => { if (s.part) out.add(s.part); (s.also || []).forEach(p => out.add(p)); }); return [...out]; };
  const sideAt = i => { for (let k = i; k >= 0; k--) if (STEPS[k].side) return STEPS[k].side; return 'front'; };

  /* ================= the drawing of one request ================= */
  function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  /* n token bars set as lines of text: the widths are arbitrary, the count is exact */
  function tokenLines(n, W, H, seed) {
    const rand = rng(seed), lens = [1, 2, 2, 2, 3, 3, 3, 4, 4, 5, 6, 7], toks = []; for (let i = 0; i < n; i++) toks.push(lens[Math.floor(rand() * lens.length)]);
    const minPitch = H >= 250 ? 8 : H >= 190 ? 6 : H >= 150 ? 5 : H >= 118 ? 4 : H >= 90 ? 3 : 2; let capU = 40, lay;
    for (; capU < 140; capU += 2) { let line = 0, cur = 0; lay = []; toks.forEach((len, i) => { if (cur + len > capU || (i > 0 && i % 97 === 0)) { line++; cur = 0; } lay.push({ u: cur, len, line }); cur += len + 1; }); lay.lines = line + 1; if ((line + 1) * minPitch <= H) break; }
    const unit = W / capU, pitch = Math.max(minPitch, Math.floor(H / lay.lines)), bh = pitch >= 8 ? 3 : pitch >= 5 ? 2 : 1;
    return { lines: lay.lines, rects: lay.map(t => ({ x: Math.round(t.u * unit), w: Math.max(1, Math.round(t.len * unit)), y: t.line * pitch, h: bh, line: t.line })) };
  }
  /* Every part has two states and no other: lit (ink, white dashes, its label in white) and unlit (a 1 px outline in the rule
     colour, its label in the muted colour). No ink is ever drawn at partial opacity. The proof is a block of the model's ink,
     the verifier is the lockup's own mark between brackets. */
  const TSPATH = 'M0 0h3.4v20H0zM7 6.4h6v7.2H7zM15 6.4h6v7.2h-6zM23 6.4h6v7.2h-6z';
  function buildDraw(host, o) {
    const { W, bh, c } = o, small = W < 420, LG = 6, MIN = 84;
    /* the labels are measured first: every choice below is made from their widths and the width of the drawing's own box */
    const probe = el('<div class="learn-lab" style="visibility:hidden;left:0;top:0"></div>'); host.replaceChildren(probe);
    const wd = (t, tag) => { probe.innerHTML = `<${tag} style="display:inline-block;margin:0">${esc(t)}</${tag}>`; return Math.ceil(probe.firstChild.getBoundingClientRect().width); };
    const LW = { once: Math.max(wd('One-time', 'span'), wd('work', 'span')), prompt: wd('Prompt', 'span'), model: wd('Model', 'span'), reply: wd('Reply', 'span'), proof: wd('Proof', 'span'), verifier: wd('Verifier', 'span'), sub: Math.max(wd(NP + ' tokens', 'small'), wd(NR + ' tokens', 'small')) };
    const sg = Math.max(5, Math.round(W * .02)), once = Math.round((small ? .078 : .095) * W); let pf = Math.round((small ? .117 : .08) * W), vf = Math.round((small ? .162 : .08) * W);
    let xs, ws, rows = 1;
    /* 1. room for all: three equal blocks and five equal gaps, as far apart as the labels under them ask */
    const gmin = Math.max(sg, LW.once + LG - once, LW.verifier + LG + LW.proof - vf - pf), blk = Math.floor(Math.min(.19 * W, (W - once - pf - vf - 5 * gmin) / 3));
    if (!small && blk >= MIN) { const gap = (W - once - 3 * blk - pf - vf) / 5; xs = { prompt: once + gap, model: once + blk + 2 * gap, reply: once + 2 * blk + 3 * gap, proof: once + 3 * blk + 4 * gap }; ws = { prompt: blk, model: blk, reply: blk }; }
    else {
      /* 2. the model keeps 84 px and the two texts give up width; 3. where their labels would then meet, every other
         label stands a line lower (prompt, reply, verifier above; one-time work, model, proof below) */
      const lay = two => { const x0 = two ? once + sg : Math.max(once + sg, LW.once + LG), xp = two ? W - vf - sg - pf : Math.min(W - vf - sg - pf, W - LW.verifier - LG - LW.proof); return { x0, xp, p: (xp - x0 - MIN - 3 * sg) / 2 }; };
      let g = lay(false);
      if (g.p + sg < Math.max(LW.prompt, LW.reply) + LG || g.p < 40) { g = lay(true); rows = 2;
        /* on two lines the model's label stands beside the first tile's, 12 px clear of it: on the narrowest drawing the
           proof and the verifier give the two texts the width that asks */
        const d = Math.min(8, Math.ceil(LW.once + 12 - sg - g.x0 - g.p)); if (d > 0) { pf -= d; vf -= d; g = lay(true); } }
      xs = { prompt: g.x0, model: g.x0 + g.p + sg, reply: g.x0 + g.p + MIN + 2 * sg, proof: g.xp }; ws = { prompt: g.p, model: MIN, reply: g.p };
    }
    const it = {}, tok = {};
    const put = (id, x, w, hh) => { w = Math.max(1, Math.round(w)); hh = Math.round(Math.min(bh, hh)); it[id] = { x: Math.round(x), w, h: hh, y: Math.round((bh - hh) / 2) }; };
    put('once', 0, once, once); put('prompt', xs.prompt, ws.prompt, bh); put('model', xs.model, ws.model, bh); put('reply', xs.reply, ws.reply, bh);
    put('proof', xs.proof, pf, pf * 1.25); put('verifier', W - vf, vf, vf);
    const mid = Math.round(bh / 2) + .5, uid = 'lh' + Math.random().toString(36).slice(2, 7);
    /* fidelity: the reply positions where the proved copy picks another token (an even spread: the record keeps the share) */
    const f = s_fid(c.s), miss = new Set();
    if (f != null) { const m = NR - Math.round(NR * f / 100); for (let i = 0; i < NR; i++) if (Math.floor((i + 1) * m / NR) > Math.floor(i * m / NR)) miss.add(i); }
    const lead = c.s.fidelity && c.s.fidelity.matched_leading_tokens != null ? Math.round(c.s.fidelity.matched_leading_tokens) : 0;
    const bars = (id, seed, missSet) => { const g = it[id], t = tokenLines(id === 'prompt' ? NP : NR, g.w, g.h, seed), byLine = {};
      tok[id] = t.rects.map(q => ({ x: g.x + q.x, y: g.y + q.y, w: q.w, h: q.h }));
      t.rects.forEach((q, i) => { (byLine[q.line] = byLine[q.line] || []).push(`<rect x="${g.x + q.x}" y="${g.y + q.y}" width="${q.w}" height="${q.h}"${missSet ? ` class="${missSet.has(i) ? 'is-miss' : ''}${i < lead ? ' is-lead' : ''}"` : ''}/>`); });
      return Object.keys(byLine).map(k => `<g class="learn-tl" style="--d:${(k / t.lines).toFixed(3)}">${byLine[k].join('')}</g>`).join(''); };
    /* unlit text: an outlined sheet with five 1 px lines */
    const sheet = (g, seed) => { const rand = rng(seed), pad = Math.max(5, Math.round(g.w * .09)); let d = '';
      for (let i = 0; i < 5; i++) { const y = g.y + Math.round(g.h * (i + 1) / 6) + .5; d += `M${g.x + pad} ${y}H${g.x + pad + Math.round((g.w - 2 * pad) * (i === 4 ? .46 : .7 + rand() * .3))}`; }
      return `<rect class="learn-ol" x="${g.x + .5}" y="${g.y + .5}" width="${g.w - 1}" height="${g.h - 1}"/><path class="learn-ol" d="${d}"/>`; };
    const tick = (g, d = 5, l = small ? 5 : 9, cls = 'learn-tw') => { const a = g.x - d, b = g.y - d, e = g.x + g.w + d, h = g.y + g.h + d; return `<path class="${cls}" d="M${a} ${b + l}V${b}H${a + l}M${e - l} ${b}H${e}V${b + l}M${e} ${h - l}V${h}H${e - l}M${a + l} ${h}H${a}V${h - l}"/>`; };
    /* an arrow fills the room between two parts, whatever that room is */
    const arrow = (a, b) => { const room = it[b].x - it[a].x - it[a].w, m = room < 22 ? 2 : 8, x0 = it[a].x + it[a].w + m, x1 = it[b].x - m, ah = room < 22 ? 2 : 5; return `<path class="learn-ar" data-a="${a}" data-b="${b}" d="M${x0} ${mid}H${x1}M${x1 - ah} ${mid - ah}L${x1} ${mid}L${x1 - ah} ${mid + ah}"/>`; };
    const O = it.once, M = it.model, PF = it.proof, VF = it.verifier, vt = small ? 3 : 5;
    /* the proof: the model's ink, a few black dashes (far fewer than the reply's) */
    const pd = Math.max(4, Math.round(PF.w * .16)), prand = rng(41); let pdash = '';
    for (let i = 0; i < 4; i++) { const y = PF.y + PF.h - pd - 2 - i * (small ? 5 : 7); pdash += `<rect x="${PF.x + pd}" y="${y}" width="${Math.round((PF.w - 2 * pd) * (i === 0 ? .5 : .62 + prand() * .38))}" height="2"/>`; }
    /* the verifier: the bar and three squares of the lockup, between brackets */
    const vin = { x: VF.x + vt, y: VF.y + vt, w: VF.w - 2 * vt, h: VF.h - 2 * vt }, ms = +(vin.w * .8 / 30).toFixed(3), mx = +(vin.x + (vin.w - 30 * ms) / 2).toFixed(1), my = +(vin.y + (vin.h - 20 * ms) / 2).toFixed(1);
    const vmark = cls => `<g transform="translate(${mx} ${my}) scale(${ms})" shape-rendering="geometricPrecision"><path class="${cls}" d="${TSPATH}"/>${cls === 'learn-vm' ? [7, 15, 23].map((sx, n) => `<rect class="learn-vs" style="--n:${n}" x="${sx}" y="6.4" width="6" height="7.2"/>`).join('') : ''}</g>`;
    let html = `<svg width="${W}" height="${bh}" viewBox="0 0 ${W} ${bh}" shape-rendering="crispEdges" aria-hidden="true">
      <defs><pattern id="${uid}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="1" height="6" fill="#fff"/></pattern></defs>
      <g class="learn-it" data-it="once"><g class="learn-on"><rect x="${O.x + .5}" y="${O.y + .5}" width="${O.w - 1}" height="${O.h - 1}" fill="url(#${uid})" stroke="#fff" stroke-dasharray="4 4"/></g><g class="learn-off"><rect class="learn-ol" x="${O.x + .5}" y="${O.y + .5}" width="${O.w - 1}" height="${O.h - 1}" stroke-dasharray="4 4"/></g></g>
      <g class="learn-it" data-it="prompt"><g class="learn-on" fill="#fff">${bars('prompt', 11)}</g><g class="learn-off">${sheet(it.prompt, 3)}</g></g>${arrow('prompt', 'model')}
      <g class="learn-it" data-it="model"><g class="learn-on"><rect class="learn-mbox" x="${M.x}" y="${M.y}" width="${M.w}" height="${M.h}"/>${tick(M)}</g><g class="learn-off"><rect class="learn-ol" x="${M.x + .5}" y="${M.y + .5}" width="${M.w - 1}" height="${M.h - 1}"/></g></g>${arrow('model', 'reply')}
      <g class="learn-it" data-it="reply"><g class="learn-on" fill="#fff">${bars('reply', 29, miss)}</g><g class="learn-off">${sheet(it.reply, 8)}</g></g>${arrow('reply', 'proof')}
      <g class="learn-it" data-it="proof"><g class="learn-on"><rect class="learn-mbox" x="${PF.x}" y="${PF.y}" width="${PF.w}" height="${PF.h}"/><g fill="#0a0b0f">${pdash}</g></g><g class="learn-off"><rect class="learn-ol" x="${PF.x + .5}" y="${PF.y + .5}" width="${PF.w - 1}" height="${PF.h - 1}"/></g></g>${arrow('proof', 'verifier')}
      <g class="learn-it" data-it="verifier"><g class="learn-on">${tick(vin, vt)}${vmark('learn-vm')}</g><g class="learn-off">${tick(vin, vt, small ? 5 : 9, 'learn-ol')}${vmark('learn-ol')}</g></g>
    </svg>`;
    html += `<div class="learn-mname${M.w < 110 ? ' is-tight' : ''}" data-it="model" style="left:${M.x}px;top:${M.y}px;width:${M.w}px;height:${M.h}px"><b>${esc(c.model)}</b></div>`;
    const top = bh + (small ? 10 : 16), low = rows === 2 ? { once: 1, model: 1, proof: 1 } : {};
    const lab = (id, t, subt, al) => { const g = it[id], pos = al === 'r' ? `right:${W - g.x - g.w}px;text-align:right` : `left:${g.x}px`; return `<div class="learn-lab${low[id] ? ' is-low' : ''}" data-it="${id}" style="${pos};top:${top}px"><span>${t}</span>${subt ? `<small>${subt}</small>` : ''}</div>`; };
    /* the first tile's label is on two lines at every width */
    html += lab('once', 'One-time<br>work') + lab('prompt', 'Prompt', NP + ' tokens') + lab('model', 'Model') + lab('reply', 'Reply', NR + ' tokens') + lab('proof', 'Proof') + lab('verifier', 'Verifier', '', 'r');
    html += [0, 1].map(() => '<div class="learn-brk is-off"><i class="l"></i><i class="a"></i><i class="b"></i></div>').join('') + '<div class="learn-fx"></div>';
    host.innerHTML = html;
    /* a count stands beside its label where the next label leaves it room, else under it */
    host.classList.toggle('is-under', rows === 2 || it.prompt.x + LW.prompt + 8 + LW.sub + LG > it.model.x || it.reply.x + LW.reply + 8 + LW.sub + LG > it.proof.x);
    /* the model's name is set to its box: on two lines at most and never broken inside a word, or it is not printed
       (the label Model stands under the box) */
    const mn = host.querySelector('.learn-mname'), mb = mn.firstChild, mcs = getComputedStyle(mn), iw = M.w - parseFloat(mcs.paddingLeft) - parseFloat(mcs.paddingRight), ih = M.h - parseFloat(mcs.paddingTop) - parseFloat(mcs.paddingBottom);
    let fs = Math.max(15, Math.min(30, Math.round(M.w / 6.6))), fits = false;
    for (; fs >= 13 && !fits; fs--) { mb.style.fontSize = fs + 'px'; fits = mb.scrollWidth <= Math.ceil(iw) && mb.offsetHeight <= Math.min(ih, fs * 2) + 1; }
    mn.classList.toggle('is-none', !fits);
    /* the unlit model is named under its outline, where there is room for the name */
    const ml = host.querySelector('.learn-lab[data-it=model] span'); ml.textContent = c.model; const named = ml.offsetWidth <= (rows === 2 ? it.proof.x : it.reply.x) - M.x - LG; ml.textContent = 'Model';
    return { it, tok, W, bh, small, named, rows };
  }
  function s_fid(s) { return s.fidelity && s.fidelity.percent != null ? s.fidelity.percent : null; }

  /* ================= the view ================= */
  let chosen = null;                                          /* the prover the reader last walked with */
  const firstProver = () => App.board.systems[0];
  const proverOf = q => App.system(q.prover) || App.system(chosen) || firstProver();

  function mountWalk(stage, p, from, how) {
    const root = el(`<div class="page learn" data-mode="">
      <div class="learn-main"><div class="learn-top"></div><div class="learn-head"></div><div class="learn-draw" hidden></div><div class="learn-below"></div></div>
      <aside class="learn-side" aria-label="The card"><div class="learn-pick"></div><div class="learn-cardbox"></div><div class="learn-under"></div><nav class="learn-nav" aria-label="Back and next"></nav></aside>
      <div class="learn-strip" hidden><span class="learn-stripc"></span><span class="learn-slot" aria-hidden="true"></span><svg class="learn-down" viewBox="0 0 10 18" aria-hidden="true"><path d="M5 0V16.5M1 12.5l4 4 4-4"/></svg></div></div>`);
    stage.append(root);
    const top = $('.learn-top', root), head = $('.learn-head', root), draw = $('.learn-draw', root), below = $('.learn-below', root);
    const main = $('.learn-main', root), side = $('.learn-side', root);
    const pickBox = $('.learn-pick', root), cardBox = $('.learn-cardbox', root), under = $('.learn-under', root), nav = $('.learn-nav', root), strip = $('.learn-strip', root);
    let S = { mode: null, i: -1, id: null, side: 'front', open: false }, card = null, mini = null, geo = null, geoKey = '', pending = [], ghosts = [], printed = null, obs = null, arrived = 0;
    const c0 = () => ctx(App.system(S.id));
    const q = extra => Object.assign({ prover: S.id }, extra || {});
    const href = (i, extra) => stepHref(STEPS[i].id, q(extra));
    const hubHref = () => App.href('learn', S.id === firstProver().id ? null : { prover: S.id });
    /* this very screen for a prover, a side of the card and the rule open or closed: the side is in the address only
       when it is not the one the step prints (Back and a reload put the card back as it was) */
    const natural = () => S.mode === 'step' ? sideAt(S.i) : 'front';
    const sameHref = (id, sd, open) => { const o = { prover: id, side: sd !== natural() ? sd : null, open: open ? 'rule' : null };
      if (S.mode !== 'hub') return stepHref(STEPS[S.i].id, o);
      if (id === firstProver().id) o.prover = null; return App.href('learn', o); };
    /* the prover field stands where the card it changes is: over the card's column and first for the keys in two
       columns, directly above the card in one */
    function placePick() {
      const one = ONE(); if ((one ? side : root) === pickBox.parentNode) return;
      const at = pickBox.contains(document.activeElement) ? document.activeElement : null;
      if (one) side.insertBefore(pickBox, cardBox); else root.insertBefore(pickBox, main);
      if (at) at.focus({ preventScroll: true });
    }
    placePick();

    /* ---------- the card: one element from the hub to the last step ---------- */
    function ensureCard(c) {
      if (!card) {
        card = App.card(c.s, { size: 'hand', open: false }); cardBox.append(card);
        card.addEventListener('click', e => {
          const part = e.target.closest && e.target.closest('[data-part]'), to = part && !part.classList.contains('is-unprinted') ? PART_STEP(part.dataset.part) : null;
          if (to && S.mode !== 'final' && !(S.mode === 'step' && STEPS[S.i].id === to)) return App.go(stepHref(to, q()));
          turn();
        });
        card.addEventListener('ipc:part', e => { if (S.mode === 'final') point(e.detail.part, true); });
        /* card.js sets a card again once its faces have loaded: what is printed is laid again */
        obs = new MutationObserver(() => { if (printed) Card.show(card, printed); }); obs.observe(card, { childList: true });
      } else if (card._ipc.data !== c.s) { Card.mark(card, null); Card.update(card, c.s); card.dataset.key = App.key('card', c.s.id); if (printed) Card.show(card, printed); }
      if (!mini || mini._ipc.data !== c.s) { mini = Card.create('prover', c.s, { size: 'mini' }); mini.tabIndex = -1; $('.learn-stripc', strip).replaceChildren(mini); }
    }
    /* the part a step prints is pointed at on the card (card.js lays its marks around it); only on the side that is up */
    const pointAt = name => name && Card.sideOf(card, name) === card.dataset.side ? Card.mark(card, name) : Card.mark(card, null);
    function settle() {
      pending.forEach(clearTimeout); pending = []; ghosts.forEach(g => g.remove()); ghosts = [];
      $$('.learn-head-pass', card || root).forEach(n => n.remove()); $$('.learn-await', root).forEach(n => n.classList.remove('learn-await'));
    }
    const later = (fn, ms) => { const t = setTimeout(() => { pending = pending.filter(x => x !== t); fn(); }, ms); pending.push(t); };
    function showSide(side, quick) {
      if (card.dataset.side === side) return false;
      if (quick || App.reduced) { const tr = $('.ipc-turn', card); tr.style.transition = 'none'; Card.flip(card, side); (card._turn || []).forEach(a => a.cancel()); void tr.offsetWidth; tr.style.transition = ''; }
      else Card.flip(card, side);
      return true;
    }
    /* a turn changes this screen, not the place: the address is replaced, with the side that is up */
    function turn() { settle(); const sd = card.dataset.side === 'back' ? 'front' : 'back'; Card.mark(card, null); Card.flip(card, sd); labelTurn();
      App.go(sameHref(S.id, sd, S.open), { replace: true });
      const st = S.mode === 'step' ? STEPS[S.i] : null, part = st && (st.part || st.mark); if (part) later(() => pointAt(part), 380); }
    function labelTurn() { const b = $('.learn-turn', under); if (b) b.setAttribute('aria-pressed', card.dataset.side === 'back' ? 'true' : 'false'); }
    /* where a node of the card stands once the card is at rest, whatever the turn is doing: from the layout, not from the transform */
    function restRect(n) {
      const r = card.getBoundingClientRect(); let x = 0, y = 0;
      for (let e = n; e && e !== card && card.contains(e); e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; }
      return { left: r.left + x, top: r.top + y, width: n.offsetWidth, height: n.offsetHeight };
    }
    /* a part is laid: a wipe of 200 ms with the press's head on its edge */
    function wipe(node, ms) {
      if (!node) return;
      node.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: ms, easing: 'cubic-bezier(.3,.6,.3,1)' });
      const face = node.closest('.ipc-face'), w = node.offsetWidth; if (!face || !w) return;
      const a = restRect(face), b = restRect(node), h = el('<span class="learn-head-pass" aria-hidden="true"></span>'); h.style.cssText = `left:${b.left - a.left}px;top:${b.top - a.top}px;height:${b.height}px`; face.append(h);
      const an = h.animate([{ transform: 'translateX(0)', opacity: 1 }, { transform: `translateX(${w * .96}px)`, opacity: 1, offset: .9 }, { transform: `translateX(${w}px)`, opacity: 0 }], { duration: ms, easing: 'cubic-bezier(.3,.6,.3,1)' });
      an.onfinish = an.oncancel = () => h.remove();
    }
    /* the thing of this step leaves its sentence at the key press and lands on its place on the card, at that place's size:
       it runs along its own baseline first, then rises, so it passes under the figures of the drawing. `dst` is a rect. */
    function fly(src, dst, ms, opts) {
      if (App.reduced || App.still || !src || !dst || !src.isConnected) return 0;
      const box = opts.box || src, a = box.getBoundingClientRect(), A = src.getBoundingClientRect(); if (!A.width || !dst.width) return 0;
      /* both ends are in sight, under the bar: else there is no flight and the part is printed in place */
      const bar = document.getElementById('bar'), lo = bar ? Math.max(0, bar.getBoundingClientRect().bottom) : 0, foot = nav.getBoundingClientRect(), hi = ONE() && foot.height ? Math.min(foot.top, strip.hidden ? foot.top : strip.getBoundingClientRect().top) : innerHeight;
      const seen = (r, floor) => r.top >= lo - 1 && r.top + r.height <= floor + 1 && r.left >= -1 && r.left + r.width <= innerWidth + 1;
      if (!seen(A, hi) || !seen(dst, innerHeight)) return 0;
      const g = el('<span class="learn-ghost" aria-hidden="true"><span class="learn-gin"></span></span>'), inn = g.firstChild, cs = getComputedStyle(box);
      const lay = cls => { const k = box.cloneNode(true); k.removeAttribute('data-fly'); k.classList.add(cls); inn.append(k); return k; };
      const g1 = lay('learn-g1'), g2 = opts.rect ? null : lay('learn-g2');
      g.style.cssText = `left:${a.left}px;top:${a.top}px;width:${a.width}px;height:${a.height}px;font:${cs.font};font-stretch:${cs.fontStretch};letter-spacing:${cs.letterSpacing}`; root.append(g); ghosts.push(g);
      const kx = dst.width / A.width, ky = dst.height / A.height, k = opts.rect ? null : Math.min(kx, ky), sx = k == null ? kx : k, sy = k == null ? ky : k;
      const ox = A.left - a.left, oy = A.top - a.top;
      const dx = dst.left + (dst.width - sx * A.width) / 2 - a.left - sx * ox, dy = dst.top + (dst.height - sy * A.height) / 2 - a.top - sy * oy;
      g.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${dx}px)` }], { duration: ms, easing: `cubic-bezier(${FLY_X})`, fill: 'forwards' });
      inn.animate([{ transform: 'translateY(0) scale(1)' }, { transform: `translateY(${dy}px) scale(${sx},${sy})` }], { duration: ms, easing: `cubic-bezier(${FLY_Y})`, fill: 'forwards' });
      /* the copy is not seen while it lies on the figure it copies: it shows once its path has taken it clear of it */
      const own = (src.closest('.fig') || src).getBoundingClientRect(); let clear = .5;
      for (let f = .04; f < .5; f += .02) if (Math.abs(flyX(f) * dx) > own.width || Math.abs(flyY(f) * dy) > own.height) { clear = f; break; }
      g.animate([{ opacity: 0 }, { opacity: 0, offset: clear }, { opacity: 1, offset: clear + .1 }, { opacity: 1 }], { duration: ms });
      if (g2) { g1.animate([{ opacity: 1 }, { opacity: 1, offset: .35 }, { opacity: 0, offset: .85 }, { opacity: 0 }], { duration: ms, fill: 'forwards' }); g2.animate([{ opacity: 0 }, { opacity: 0, offset: .35 }, { opacity: 1, offset: .85 }, { opacity: 1 }], { duration: ms, fill: 'forwards' }); }
      later(() => { const an = g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 80, fill: 'forwards' }); an.onfinish = an.oncancel = () => { g.remove(); ghosts = ghosts.filter(x => x !== g); }; }, ms);
      return ms;
    }
    /* what leaves the sentence, and where it lands on the card: a numeral on its numeral, a state's cell on the row's cell */
    function flight(node) {
      const f = $('[data-fly]', below); if (!f || !node) return null;
      const cell = $('.cell,.learn-cell', f);
      if (cell && node.classList.contains('ipc-cr')) { const d = $('.ipc-cell', node); return d ? { src: cell, box: cell, dst: d, wait: d, rect: true } : null; }
      const num = $('.fig b', f); if (!num) return null;
      const d = $('.ipc-lead:not(.is-nil) .ipc-roll', node) || $('.ipc-v .ipc-roll', node) || $('.ipc-chip', node); if (!d) return null;
      return { src: num, box: f, dst: d, wait: d.closest('.ipc-lead,.ipc-v') || d };
    }
    function layPrint(i, animate, wasI) {
      const st = STEPS[i], want = S.side, now = printedAt(i), fresh = animate && wasI >= 0 && wasI < i && stepFrom(wasI, 1, c0()) === i && st.part && want === sideAt(i) && !App.reduced && !App.still;
      if (!fresh) { printed = now; Card.show(card, printed); showSide(want, !animate); pointAt(st.part || st.mark); labelTurn(); drawStrip(st, false); return; }
      /* one step forward, all of it from the key press: the card turns if the print is on its other side, the part is laid in
         200 ms, the figure flies and lands on its own place at its own size, then the two change over in 80 ms */
      Card.mark(card, null);
      const turned = showSide(want, false); labelTurn();
      const node = card.querySelector(`.ipc-${want} [data-part="${st.part}"]`), phone = ONE();
      printed = now; Card.show(card, printed);
      $$('[data-part]', card).forEach(n => n.getAnimations().forEach(a => { try { if (a.effect && a.effect.getKeyframes().some(k => k.clipPath)) a.cancel(); } catch (e) { /* not a keyframe effect */ } }));      /* card.js wipes what arrives in 300 ms: the walk lays its own */
      const fl = flight(node), ms = turned ? 420 : fl && fl.rect ? 220 : 320;
      wipe(node, 200); (st.also || []).forEach(p => { const n = card.querySelector(`.ipc-${want} [data-part="${p}"]`); if (n && !node.contains(n)) wipe(n, 200); });
      const slot = drawStrip(st, true);
      /* one thing travels: its place waits for it, hidden, and the two change over where it lands */
      const land = (wait, to, t) => { const d = fly(fl.src, to, t, fl); if (!d) return; wait.classList.add('learn-await'); later(() => { wait.classList.remove('learn-await'); wait.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 80 }); }, d); };
      if (phone) { const to = slot && fl && fl.rect ? $('.cell', slot.parentNode) || slot : slot, r = to && to.getBoundingClientRect(); if (fl && r && r.width) land(slot, r, 320); }
      else if (fl) land(fl.wait, restRect(fl.dst), ms);
      later(() => pointAt(st.part), ms);
    }
    /* the card arrives complete (from the hub, from a prover's page): the walk takes back what it has not printed yet, from the
       foot of the sheet up, 200 ms in all; what is left is the form the walk fills */
    function unprint(i, delay) {
      const st = STEPS[i], keep = new Set(printedAt(i)), side = card.dataset.side;
      const extra = [...new Set($$('[data-part]', card).map(n => n.dataset.part))].filter(p => !keep.has(p) && !/^(criteria|checks)$/.test(p));
      const y = p => { const n = card.querySelector(`.ipc-${side} [data-part="${p}"]`); return n ? restRect(n).top : -1; };
      const up = extra.filter(p => y(p) >= 0).sort((a, b) => y(b) - y(a)), n = Math.min(4, up.length);
      printed = null; Card.show(card, null); Card.mark(card, null);
      for (let k = 1; k <= n; k++) later(() => { printed = [...keep, ...up.slice(Math.ceil(up.length * k / n))]; Card.show(card, printed); }, delay + (k - 1) * 40);
      later(() => { printed = [...keep]; Card.show(card, printed); pointAt(st.part || st.mark); }, delay + n * 40);
    }

    /* ---------- a phone: the card's small form stays above Back and Next, and takes each print ---------- */
    function slotOf(part) {
      const n = part && card.querySelector(`[data-part="${part}"]`); if (!n) return '';
      const t = x => x ? x.textContent.replace(/\s+/g, ' ').trim() : '';
      if (n.classList.contains('ipc-field') || part === 'standing') return '';      /* the small card prints these two itself */
      if (n.classList.contains('ipc-cr')) { const ink = $('.ipc-cell', n); return `<small>${esc(t($('.ipc-cn', n)))}</small><b>${ink ? `<i class="cell ${esc(ink.className.replace('ipc-cell', '').trim())}"></i>` : ''}${esc(t($('.ipc-det.is-short', n) || $('.ipc-d:not(.ipc-cn)', n)))}</b>`; }
      const v = $('.ipc-v', n), r = v && $('.ipc-roll', v), u = v && $('small', v);
      return v ? `<small>${esc(t($('.ipc-fl', n)))}</small><b>${esc(r ? r.dataset.t || t(r) : t(v))}${u ? `<i>${esc(t(u))}</i>` : ''}</b>` : '';
    }
    function drawStrip(st, fresh) {
      strip.hidden = S.mode === 'hub'; if (strip.hidden || !mini) return null;
      const has = new Set(S.mode === 'final' ? [...BASE, 'proving', 'standing'] : printedAt(S.i)), slot = $('.learn-slot', strip);
      strip.classList.toggle('is-noband', !has.has('proving')); strip.classList.toggle('is-nochip', !has.has('standing'));
      slot.innerHTML = st && st.part ? slotOf(st.part) : '';
      if (!fresh || !ONE()) return null;
      const self = st.part === 'proving' ? $('.ipc-mn', mini) : st.part === 'standing' ? $('.ipc-chip', mini) : null;
      if (st.part === 'proving') { const band = $('.ipc-mf', mini); if (band) band.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 200, easing: 'cubic-bezier(.3,.6,.3,1)' }); }
      else if (!self && slot.firstChild) slot.animate([{ backgroundColor: getComputedStyle(root).getPropertyValue('--m') || '#fff' }, { backgroundColor: 'transparent' }], { duration: 300, easing: 'ease-out' });
      return self || $('b', slot);
    }
    strip.addEventListener('click', () => App.scrollTo(cardBox, true));

    /* ---------- the prover field ---------- */
    function drawPick(c) {
      const groups = App.board.rungs.filter(r => r.systems.length);
      pickBox.innerHTML = `<button class="learn-pickb" type="button" aria-haspopup="listbox" aria-expanded="false" aria-label="Prover: ${esc(c.name)}, on ${esc(c.model)}"><span class="label">Prover</span><b>${esc(c.name)}</b><span class="learn-pickm"></span><i class="learn-chev" aria-hidden="true"></i></button>
        <div class="learn-list scroll" role="listbox" aria-label="Prover" hidden>${groups.map(r => `<div class="learn-lg" style="--m:${App.ink(r)}"><p class="learn-lh"><i></i>${esc(shortModel(r.model))}</p>${r.systems.map(s => `<a role="option" data-prover="${esc(s.id)}" aria-selected="${s.id === c.s.id}" href="${esc(sameHref(s.id, S.side, S.open))}"><b>${esc(s.name)}</b>${App.standing(s)}</a>`).join('')}</div>`).join('')}</div>`;
    }
    function openPick(on, focus) {
      const b = $('.learn-pickb', pickBox), list = $('.learn-list', pickBox); if (!b || list.hidden === !on) return;
      list.hidden = !on; b.setAttribute('aria-expanded', on ? 'true' : 'false'); pickBox.classList.toggle('is-open', on);
      if (on) { const cur = $('[aria-selected="true"]', list); if (cur) { list.scrollTop = Math.max(0, cur.offsetTop - list.clientHeight / 2); if (focus !== false) cur.focus({ preventScroll: true }); }
        /* in one column the field stands low on the page: it is brought up when its list would pass under the foot */
        const foot = nav.getBoundingClientRect(), floor = ONE() && foot.height ? Math.min(foot.top, strip.hidden ? foot.top : strip.getBoundingClientRect().top) : innerHeight; if (list.getBoundingClientRect().bottom > floor - 8) App.scrollTo(pickBox, true);
        if (!App.reduced) list.animate([{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], { duration: 140, easing: 'cubic-bezier(.22,.82,.24,1)' }); }
      else if (focus !== false) b.focus({ preventScroll: true });
    }
    /* a prover chosen: the field is drawn again, and the focus goes back to it */
    pickBox.addEventListener('click', e => { if (e.target.closest('.learn-pickb')) return openPick($('.learn-list', pickBox).hidden); const a = e.target.closest('[data-prover]'); if (a) { e.preventDefault(); openPick(false); App.go(a.getAttribute('href'), { replace: true }); const b = $('.learn-pickb', pickBox); if (b) b.focus({ preventScroll: true }); } });
    pickBox.addEventListener('keydown', e => {
      const list = $('.learn-list', pickBox), opts = $$('[role=option]', list), at = opts.indexOf(document.activeElement);
      if (list.hidden) { if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && e.target.closest('.learn-pickb')) { e.preventDefault(); e.stopPropagation(); openPick(true); } return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); const n = opts[(at + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length]; if (n) n.focus(); }
      else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); e.stopPropagation(); (e.key === 'Home' ? opts[0] : opts[opts.length - 1]).focus(); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); openPick(false); }
      else if (e.key === 'Tab') openPick(false, false);
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'f' || e.key === 'F') e.stopPropagation();
    });
    const outside = e => { if (!pickBox.contains(e.target)) openPick(false, false); };
    document.addEventListener('pointerdown', outside);

    /* ---------- the rail, the steps of the chapter, back and next ---------- */
    function tabMark(s, c) {
      if (s.check) { const k = c.s.checks.find(x => x.id === s.check); return k ? `<i class="learn-sq ${checkInk(k)}"></i>` : ''; }
      if (s.crit) { const k = c.s.criteria.find(x => x.id === s.crit); return k ? `<i class="learn-cell ${gradeInk(k)}"></i>` : ''; }
      return '';
    }
    function drawTop(c) {
      const i = S.i, cur = STEPS[i].ch, nil = k => isNil(k, c) ? ' <small>not measured</small>' : '';
      top.innerHTML = `<nav class="learn-rail" aria-label="The chapters"><a class="crumb" href="${esc(hubHref())}">${esc(L.title)}</a><ol class="learn-chs">${CH.map(([long, short], ch) => `<li class="${ch === cur ? 'is-on' : ch < cur ? 'is-done' : ''}"><a data-step href="${esc(href(chapterStart(ch, c)))}" aria-label="${esc(long)}"${ch === cur ? ' aria-current="true"' : ''}><span class="learn-chn">${esc(short)}</span><span class="learn-tk" aria-hidden="true">${STEPS.map((s, k) => s.ch !== ch ? '' : `<i class="${k === i ? 'is-on' : k < i ? 'is-done' : ''}"></i>`).join('')}</span></a></li>`).join('')}</ol></nav>
        <nav class="learn-tabs" data-scroll aria-label="${esc(CH[cur][0])}">${STEPS.map((s, k) => s.ch !== cur ? '' : `<a class="learn-tab" data-step href="${esc(href(k))}"${k === i ? ' aria-current="step" data-autofocus' : ''}>${tabMark(s, c)}<span>${esc(s.tab || s.title)}</span>${nil(k)}</a>`).join('')}</nav>`;
    }
    /* Previous and Next pass over a step this prover has no figure for; its tab still opens it */
    const prevOf = c => S.i > 0 ? stepFrom(S.i, -1, c) : -1, nextOf = c => S.i < LAST ? stepFrom(S.i, 1, c) : -1;
    function drawNav(c) {
      const i = S.i;
      if (S.mode === 'hub') { nav.innerHTML = ''; return; }
      const pv = prevOf(c), n = nextOf(c), nx = n < 0 ? null : STEPS[n], newCh = nx && nx.ch !== STEPS[i].ch;
      /* after the last step the control in Next's place leaves Learn, for the prover's page */
      nav.innerHTML = `<a class="learn-prev" data-step href="${esc(pv < 0 ? hubHref() : href(pv))}" aria-label="Previous: ${esc(pv < 0 ? L.title : STEPS[pv].title)}">${ARL}</a>`
        + (nx ? `<a class="learn-next" data-step href="${esc(href(n))}" aria-label="Next: ${esc(nx.title)}"><span><small>Next${newCh ? `<span class="learn-nch">: ${esc(CH[nx.ch][0])}</span>` : ''}</small><b>${esc(nx.title)}</b></span>${ARR}</a>`
          : `<a class="learn-next is-end" href="${esc(App.prover(c.s.id))}" aria-label="Last step. ${esc(c.name)}’s page"><span><small>Last step</small><b>${esc(c.name)}’s page</b></span>${ARR}</a>`);
    }
    /* a run of quick clicks on Next ends on the last step: the control that then stands in Next's place does not answer at once */
    nav.addEventListener('click', e => { if (e.target.closest('.learn-next.is-end') && performance.now() - arrived < 600) { e.preventDefault(); e.stopPropagation(); } }, true);
    function drawUnder(c) {
      under.innerHTML = `<button class="btn learn-turn" type="button" aria-pressed="false">${App.icon.turn}<span>Turn over</span></button><a class="lnk" href="${esc(App.prover(c.s.id))}">${esc(c.name)}’s page</a>`;
      labelTurn();
    }
    under.addEventListener('click', e => { if (e.target.closest('.learn-turn')) turn(); });

    /* ---------- the drawing ---------- */
    /* the drawing is laid out from the width of its own box. Its height leaves room, on the first screen, for the
       figure and its sentence: under the bar, and over the fixed foot in the one-column form. True when it was built again. */
    function layoutDraw(c, hub) {
      const W = Math.max(200, Math.min(1240, Math.floor(main.clientWidth))), cs = getComputedStyle(root), R = rem(), one = ONE();
      const len = name => { const v = cs.getPropertyValue(name).trim(); return (parseFloat(v) || 0) * (/rem$/.test(v) ? R : 1); };
      const figs = len('--learn-fig') || 112, avail = innerHeight - (len('--bar-h') || 56) - len('--learn-foot');
      const bh = one ? Math.max(64, Math.round(Math.min(W * .26, hub ? 200 : avail - (figs * 1.1 + 300)))) : hub ? Math.max(96, Math.round(Math.min(W * .2, avail - 640))) : Math.max(104, Math.round(Math.min(W * .27, avail - 120 - (figs * 1.1 + 412))));
      const key = [W, bh, c.s.id, R].join('/'); if (key === geoKey && draw.firstChild) return false;
      geoKey = key; geo = buildDraw(draw, { W, bh, c }); return true;
    }
    function light(st, hub) {
      const lit = hub ? ALLP : st.lit;
      /* the counts under Prompt and Reply: on the hub, and on the step that names them where its labels stand on one line (its own figure says them too) */
      draw.classList.toggle('has-subs', !!(hub || (st && st.subs && geo.rows === 1)));
      draw.classList.toggle('is-fid', !!(st && st.fid));
      const cc = c0();
      draw.classList.toggle('is-leading', !!(st && st.check === 'fidelity' && cc.s.fidelity && cc.s.fidelity.matched_leading_tokens != null));
      ALLP.forEach(id => { const on = lit.includes(id);
        $$(`[data-it=${id}]`, draw).forEach(e => e.classList.toggle('is-dim', !on));
        const lab = $(`.learn-lab[data-it=${id}]`, draw); lab.classList.toggle('is-off', !!(st && st.labels === false));
        if (id === 'model') lab.firstChild.textContent = on || !geo.named ? 'Model' : cc.model; });
      $$('.learn-ar', draw).forEach(a => a.classList.toggle('is-dim', !(lit.includes(a.dataset.a) && lit.includes(a.dataset.b))));
    }
    /* the foot of the labels, measured: what stands under the drawing starts below their last line, at any width */
    const labFoot = () => Math.max(geo.bh, ...$$('.learn-lab:not(.is-off)', draw).map(l => l.offsetTop + l.offsetHeight));
    function applyDraw(st, c, body, animate, dir) {
      const g = geo, fx = $('.learn-fx', draw);
      /* a drawing put back as it was (Back, a reload, the window resized, the faces landed) is at rest from its first
         frame: nothing plays and nothing fades */
      const quiet = !animate || App.reduced || App.still;
      draw.classList.toggle('is-still', quiet); light(st, false);
      $$('.learn-it,.learn-mname', draw).forEach(e => e.classList.remove('is-play', 'is-born', 'is-scan'));
      if (!quiet) { void draw.offsetWidth;
        /* the lines of a text arrive in reading order: each 180 ms, the last one starting within 280 ms of the first */
        const play = (id, pb, pd) => { const e = $(`g.learn-it[data-it=${id}]`, draw); e.style.setProperty('--pb', pb); e.style.setProperty('--pd', pd); e.classList.add('is-play'); };
        if (st.play === 'both') { play('prompt', '0s', '.13s'); play('reply', '.13s', '.14s'); }
        if (st.play === 'write') play('reply', '0s', '.27s');
        if (dir > 0) (st.born || []).forEach(id => $$(`[data-it=${id}]:not(.learn-lab)`, draw).forEach(e => e.classList.add('is-born')));
        if (st.scan) $('g.learn-it[data-it=verifier]', draw).classList.add('is-scan'); }
      /* brackets under the parts a figure measures */
      const foot = labFoot(), topY = foot + (g.small ? 9 : 12);
      $$('.learn-brk', draw).forEach((b, n) => { const sp = st.brk[n]; if (!sp) return b.classList.add('is-off');
        const x0 = g.it[sp[0]].x, x1 = g.it[sp[1]].x + g.it[sp[1]].w; b.classList.remove('is-off'); b.style.top = topY + 'px';
        $('.l', b).style.transform = `translateX(${x0}px) scaleX(${(x1 - x0) / 100})`; $('.a', b).style.transform = `translateX(${x0}px)`; $('.b', b).style.transform = `translateX(${x1 - 2}px)`; });
      let y = st.brk.length ? topY + (g.small ? 14 : 20) : st.labels === false ? g.bh + (g.small ? 10 : 22) : foot + 4, h = '';
      /* times under their parts. Where two of them would stand closer than 12 px, or one would pass the drawing's edge
         (measured), they are set as a list under the drawing */
      const two = l => esc(l.lab) + (l.lab2 ? `<small>${esc(l.lab2)}</small>` : '');
      const asList = () => `<div class="learn-pfl" style="top:${y}px">${body.places.map(pl => `<p>${figHTML(pl.fig)}<span>${two(pl)}</span></p>`).join('')}</div>`;
      const asCols = () => body.places.map(pl => { const qd = g.it[pl.at], r = pl.at === 'proof' && qd.x + 170 > g.W; return `<div class="learn-pf${r ? ' is-r' : ''}" style="top:${y}px;${r ? `right:${g.W - qd.x - qd.w}px` : `left:${qd.x}px`}">${figHTML(pl.fig)}<span>${two(pl)}</span></div>`; }).join('');
      fx.innerHTML = '';
      if (body.places) {
        fx.innerHTML = g.small ? asList() : asCols();
        if (!g.small) { const x0 = draw.getBoundingClientRect().left, rs = $$('.learn-pf', fx).map(n => n.getBoundingClientRect());
          if (rs.some((a, i) => a.left < x0 - 1 || a.right > x0 + g.W + 1 || rs.some((b, j) => j > i && a.right + 12 > b.left && b.right + 12 > a.left))) fx.innerHTML = asList(); }
        y = Math.max(...[...fx.children].map(n => n.offsetTop + n.offsetHeight)) + 12;
      }
      const ch = 8.6 * rem() / 16;                               /* the width of a letter of these captions */
      const PF = g.it.proof, RP = g.it.reply, over = g.small ? -20 : -28, line = 16 * rem() / 16;
      /* the replies one proof covers, on the proof: over its left edge; where that would pass the drawing's edge it is
         set against the edge, and over the whole drawing if it would then cross the reply */
      const pt = st.ptag && st.ptag(c);
      if (pt) { const tw = pt.length * ch, x = PF.x + tw > g.W ? Math.max(0, g.W - tw) : PF.x; h += `<div class="learn-altlab" style="left:${Math.round(x)}px;top:${x < RP.x + RP.w + 4 ? over : PF.y - (g.small ? 22 : 26)}px">${esc(pt)}</div>`; }
      /* what a check alters, and the verifier's answer */
      if (st.check) { const d0 = CHECK_DRAW[st.check], ck = c.s.checks.find(k => k.id === st.check), M = g.it.model, VF = g.it.verifier, pad = g.small ? 3 : 5, up = g.small ? -20 : -28;
        const word = ck && d0.verdict[ck.state], vw = word ? word.length * ch + 30 : 0;      /* the verifier's answer keeps its corner: a caption stops before it */
        const mk = (qd, cyc, n) => `<i class="learn-alt${cyc ? ' is-cyc' : ''}" style="left:${qd.x - pad}px;top:${qd.y - pad}px;width:${qd.w + 2 * pad}px;height:${Math.max(2, qd.h) + 2 * pad}px;--n:${n || 0}"><u style="width:${qd.w}px;height:${Math.max(2, qd.h)}px"></u></i>`;
        /* a caption too wide to stand beside the verifier's answer stands one line over it */
        const lb = (xx, t, qd) => { const tw = t.length * ch, hi = tw > g.W - vw, ty = hi ? up - line - 6 : up; return `<div class="learn-altlab" style="left:${Math.max(0, Math.min(xx, g.W - (hi ? 0 : vw) - tw))}px;top:${ty}px">${t}</div>` + (qd ? `<i class="learn-altln" style="left:${Math.round(qd.x + qd.w / 2)}px;top:${ty + line}px;height:${qd.y - pad - ty - line}px"></i>` : ''); };
        if (d0.alt === 'prompt') { const T = g.tok.prompt, qd = T[Math.floor(NP * (.3 + rng(7)() * .3))]; h += mk(qd) + lb(Math.round(qd.x + qd.w / 2) + 8, '1 token altered', qd); }
        /* three tokens of the reply, altered in turn: the three marks appear one after the other, once, and stay */
        if (d0.alt === 'reply') { const T = g.tok.reply; [0, Math.floor(NR * (.35 + rng(5)() * .3)), NR - 1].forEach((n, m) => { h += mk(T[n], true, m); }); h += lb(g.it.reply.x, '1 token altered, in turn'); }
        if (d0.alt === 'model') { const qd = { x: M.x + Math.round(M.w * .6), y: M.y + Math.round(M.h * .3), w: 6, h: 6 }; h += mk(qd) + lb(Math.round(qd.x + qd.w / 2) + 8, '1 weight altered', qd); }
        if (d0.strike) h += `<svg class="learn-strike" style="left:${M.x}px;top:${M.y}px" width="${M.w}" height="${M.h}"><path d="M0 0L${M.w} ${M.h}M${M.w} 0L0 ${M.h}" stroke="#fff" stroke-width="2"/></svg>` + lb(M.x, 'Taken away');
        const mlt = c.s.fidelity && c.s.fidelity.matched_leading_tokens; if (st.check === 'fidelity' && mlt != null) { const t = `${IP.sig(mlt)} leading tokens match, on average`, wide = t.length * ch > g.W;      /* wider than the drawing: on two lines, over it */
          h += `<div class="learn-altlab${wide ? ' is-wrap' : ''}" style="${wide ? `left:0;width:${g.W}px;top:${up - line}px` : (g.it.reply.x + t.length * ch > g.W ? 'right:0' : `left:${g.it.reply.x}px`) + `;top:${up}px`}">${esc(t)}</div>`; }
        /* the verifier's answer, on the verifier, there from the first frame */
        if (word) h += `<div class="learn-verdict" style="top:${Math.max(up - 4, VF.y - (g.small ? 30 : 38))}px">${word}</div>`; }
      fx.insertAdjacentHTML('beforeend', h);
      draw.style.height = Math.ceil(y + 4) + 'px';
      /* what stands over the drawing keeps clear of the tabs: the drawing starts lower when a caption asks for it */
      draw.style.marginTop = ''; const room = parseFloat(getComputedStyle(draw).marginTop) || 0, need = 6 - Math.min(0, ...[...fx.children].map(n => n.offsetTop));
      if (need > room) draw.style.marginTop = Math.ceil(need) + 'px';
    }
    /* the two sides stand under the parts of the drawing they measure */
    function alignSides() {
      const sides = $('.learn-sides', below); if (!sides) return; const a = $('.learn-side-prompt', sides);
      if (geo.small) { a.style.marginLeft = a.style.width = ''; sides.style.removeProperty('--bar'); return; }
      a.style.marginLeft = geo.it.prompt.x + 'px'; a.style.width = (geo.it.reply.x - geo.it.prompt.x) + 'px'; sides.style.setProperty('--bar', (geo.it.prompt.w - 24) + 'px');
    }

    /* ---------- the hub ---------- */
    function drawHub(c) {
      top.innerHTML = '';
      head.innerHTML = `<p class="label learn-kick">${esc(L.title)}</p><p class="learn-lead">${words(L.lead)}</p><p class="learn-mean">${gdef('Prover')}</p>
        <div class="learn-walkhead"><h1 class="h1" data-autofocus tabindex="-1"><a href="${esc(href(0))}">${esc(own('One request, start to end'))}</a></h1><a class="learn-start" data-step href="${esc(href(0))}"><b>Start</b><span>${STEPS.length} steps</span>${ARR}</a></div>`;
      draw.hidden = false; draw.classList.add('is-still'); layHub(c);
      const refs = [[L.glossary.title, `${GLOSS.size} terms`, App.term()], ['Rules', 'Checks, figures, order, criteria and grades', App.rule()], ['Who runs it', '', App.href('about')]];
      below.innerHTML = `<ol class="learn-chapters">${CH.map(([long], ch) => { const list = STEPS.map((s, k) => [s, k]).filter(([s]) => s.ch === ch); return `<li><a class="learn-chap" data-step href="${esc(href(chapterStart(ch, c)))}"><span class="label">${ch + 1}</span><b>${esc(long)}</b></a><ul>${list.map(([s, k]) => `<li><a data-step href="${esc(href(k))}">${esc(s.tab || s.title)}${isNil(k, c) ? ' <small>not measured</small>' : ''}</a></li>`).join('')}</ul></li>`; }).join('')}</ol>
        <section class="learn-index" aria-label="Articles">${L.tracks.map(t => `<div><h2 class="label">${esc(t.name)}</h2>${t.pages.map(pg => `<a class="learn-entry" href="${esc(App.href(['learn', 'read', pg.slug]))}"><b>${esc(pg.title)}</b><span>${words(pg.summary, 1).replace(/<\/?a[^>]*>/g, '')}</span></a>`).join('')}</div>`).join('')}
          <div><h2 class="label">Reference</h2>${refs.map(([t, s, h]) => `<a class="learn-entry" href="${esc(h)}"><b>${esc(t)}</b>${s ? `<span>${esc(s)}</span>` : ''}</a>`).join('')}</div></section>`;
    }
    /* the hub's drawing: every part lit, no figure under it */
    function layHub(c) { draw.style.marginTop = ''; layoutDraw(c, true); light(null, true); $('.learn-fx', draw).innerHTML = ''; $$('.learn-brk', draw).forEach(b => b.classList.add('is-off')); draw.style.height = (labFoot() + 8) + 'px'; }

    /* ---------- a step ---------- */
    function drawStep(c, animate, dir, was) {
      const st = STEPS[S.i], body = st.body(c);
      /* the title keeps its node from step to step, for the outline; the keys start from the step's tab, which is seen */
      let h1 = $('h1.sr', head); if (!h1) { head.innerHTML = '<h1 class="sr"></h1>'; h1 = head.firstChild; } h1.textContent = st.title;
      /* another prover on the same step: the step's figure rolls to its new value as the card's does */
      const HERO = '.learn-hero:not(.is-nil):not(.is-word) .fig b';
      const rolls = animate && !App.still && !App.reduced && was.mode === 'step' && was.i === S.i && was.id !== S.id, old = rolls && $(HERO, below), from = old ? old.dataset.t || old.textContent : null;
      draw.hidden = false; layoutDraw(c, false); applyDraw(st, c, body, animate, dir);
      const terms = (body.terms || []).map(term).filter(Boolean), mean = (body.mean || []).filter(Boolean);
      below.innerHTML = `<div class="learn-call" aria-live="polite">${body.call || ''}${body.sides ? sidesHTML(c) : ''}</div>
        ${terms.length ? `<p class="learn-terms">${terms.join('')}</p>` : ''}
        ${mean.length ? `<div class="learn-means">${mean.map(m => `<p class="learn-mean">${m}</p>`).join('')}</div>` : ''}
        ${body.note ? `<p class="learn-note label">${esc(body.note)}</p>` : ''}
        ${body.rule ? `<details class="disclosure learn-why"${S.open ? ' open' : ''}><summary><span>${esc(body.rule.label)}</span></summary><div class="learn-whyb">${S.open ? body.rule.html : ''}</div></details>` : ''}
        <p class="learn-deep">${(body.deep || []).map(([t, h]) => `<a class="lnk" href="${esc(h)}">${esc(t)}</a>`).join('')}</p>`;
      alignSides();
      const now = from != null && $(HERO, below); if (now && now.textContent !== from) { const to = now.textContent; now.textContent = from; App.roll(now, to); }
      /* the rule opens and closes on this screen: the address is replaced */
      const why = $('.learn-why', below); if (why) { why._html = body.rule.html; why.addEventListener('toggle', () => { $('.learn-whyb', why).innerHTML = why.open ? why._html : ''; if (why.open !== S.open) App.go(sameHref(S.id, S.side, why.open), { replace: true }); }); }
      tabInSight();
      /* the sentence and its figure are there at once (the figure leaves for the card at the key press); what explains them follows */
      if (animate && !(was.mode === 'step' && was.i === S.i)) App.reveal($$('.learn-terms, .learn-means, .learn-note, .learn-why, .learn-deep', below), { stagger: 26, y: 8 });
    }
    /* the row of tabs scrolls by itself where it is one line: the current one is brought in sight */
    function tabInSight() { const tabs = $('.learn-tabs', top), cur = tabs && $('[aria-current]', tabs); if (cur && tabs.scrollWidth > tabs.clientWidth) tabs.scrollLeft = cur.offsetLeft - (tabs.clientWidth - cur.offsetWidth) / 2; }

    /* ---------- the last step: the finished card at full ink, and one row a thing printed on it, each with where it comes from ---------- */
    function sources(c, side) {
      const s = c.s, st = Card.standing(s), rows = [];
      /* a row is named as the card names that thing: the label is read from the card */
      const named = (part, sel, alt) => { const n = card.querySelector(`.ipc-${side} [data-part="${part}"]`), l = n && n.querySelector(sel), t = l ? String(l.innerText || '').replace(/\s+/g, ' ').trim() : ''; return t && t.length <= 24 ? t : alt; };
      const add = (part, label, h, step) => rows.push({ part, label, h, step });
      if (side === 'back') {
        add('total', 'Writing, then proving', has(s.generation_gpu_s) && has(s.proving_gpu_s) && has(c.sv.gpu_s) ? `${F.gpus(val(s.generation_gpu_s))} to write, then ${F.gpus(val(s.proving_gpu_s))} to prove ÷ ${F.gpus(val(c.sv.gpu_s))} to serve` : own('Writing time and proving time ÷ serving time'), 'writing');
        add('replies-per-proof', named('replies-per-proof', '.ipc-fl', s.replies_per_proof === 1 ? 'Reply per proof' : 'Replies per proof'), own('The replies one proof covers'), 'proving');
        add('one-time', named('one-time', '.ipc-fl', 'One-time work'), words(gtext('One-time work'), 1), 'one-time-work');
        add('checks', `Our ${s.checks.length} checks`, words(D.passages.binding, [0]), 'run-check');
        add('standing', s.standing, words(D.passages.passed, [2]), 'standing');
      } else {
        add('standing', s.standing, esc(cap(st.detail)), 'standing');
        add('proving', 'Proving one reply costs', has(s.proving_gpu_s) && has(c.sv.gpu_s) ? `${F.gpus(val(s.proving_gpu_s))} to prove ÷ ${F.gpus(val(c.sv.gpu_s))} to serve` : own('Proving time ÷ serving time'), 'proving');
        add('proof-size', named('proof-size', '.ipc-fl', 'Proof size'), words(clip(D.figures['proof-size'], ' (')), 'proof-size');
        add('verify-time', named('verify-time', '.ipc-fl', 'To check it'), words(clip(D.figures['check-time'], ', averaged')), 'checking');
        add('fidelity', named('fidelity', '.ipc-fl', 'Fidelity'), words(clip(D.figures['fidelity-figure'], ' when fed')), 'fidelity');
        add('criteria', `${s.criteria.length} criteria`, esc(cap(retire((sents(D.passages.not_tested)[1] || '').replace(/^.*instead, /, '')))), 'criteria');
        add('model', `On ${c.model}`, has(c.sv.gpu_s) ? `Serving one reply takes ${F.gpus(val(c.sv.gpu_s))}` : `Serving one reply: not measured${c.sv.cause ? ', ' + esc(c.sv.cause) : ''}`, 'models');
      }
      return rows.filter(r => Card.part(card, r.part) || card.querySelector(`.ipc-${side} [data-part="${r.part}"]`));
    }
    function drawFinal(c, animate) {
      let h1 = $('h1.sr', head); if (!h1) { head.innerHTML = '<h1 class="sr"></h1>'; h1 = head.firstChild; } h1.textContent = STEPS[LAST].title;
      draw.hidden = true;
      const side = S.side, rows = sources(c, side);
      below.innerHTML = `<p class="learn-pre learn-finalp">${esc(own(side === 'back' ? 'The other side of this card: where each line on it comes from' : 'Where each line of this card comes from'))}</p>
        <ol class="learn-srcs">${rows.map(r => `<li><a class="learn-src" data-part="${esc(r.part)}" data-step href="${esc(stepHref(r.step, q()))}"><b>${esc(r.label)}</b><span>${r.h}</span>${ARR}</a></li>`).join('')}</ol>`;
      const list = $('.learn-srcs', below);
      $$('.learn-src', below).forEach(a => { const p = a.dataset.part; a.addEventListener('pointerenter', () => point(p)); a.addEventListener('focus', () => point(p)); });
      list.addEventListener('pointerleave', () => { if (!list.contains(document.activeElement)) point(null); });
      list.addEventListener('focusout', e => { if (!list.contains(e.relatedTarget)) point(null); });
      if (animate) App.reveal([$('.learn-finalp', below), ...$$('.learn-srcs li', below)], { stagger: 22, y: 6 });
    }
    /* a row is pointed at (or its part, on the card): the card marks that part, the row's rule thickens in the model's ink.
       Nothing else changes; at rest nothing is pointed at. */
    function point(part, fromCard) {
      if (S.mode !== 'final') return;
      const rows = $$('.learn-src', below); let row = part ? rows.find(a => a.dataset.part === part) : null;
      if (!row && part) { const n = card.querySelector(`[data-part="${part}"]`), up = n && n.parentElement && n.parentElement.closest('[data-part]'); if (up) row = rows.find(a => a.dataset.part === up.dataset.part); }
      rows.forEach(a => a.classList.toggle('is-on', a === row));
      if (!fromCard) pointAt(row ? row.dataset.part : null);
    }

    /* ---------- one state ---------- */
    /* what holds the focus is often drawn again: the focus goes to what stands in its place, else to the tab of the
       step (the title of a step is there for the outline: it is not seen) */
    function focusKey() {
      const a = document.activeElement; if (!a || a === document.body) return 'body'; if (!root.contains(a)) return null;
      for (const k of ['.learn-pickb', '.learn-turn', '.learn-next', '.learn-prev']) if (a.closest(k)) return k;
      if (a.closest('.learn-chs')) return '.learn-chs [aria-current]';
      if (a.closest('.learn-src')) return `.learn-src[data-part="${a.closest('.learn-src').dataset.part}"]`; if (a.closest('.learn-why')) return '.learn-why summary';
      return 'tab';
    }
    function refocus(key, acted) {
      const a = document.activeElement; if (key == null || (a && a !== document.body && a.isConnected)) return;
      if (key === 'body' && !acted) return;
      const n = (key !== 'body' && key !== 'tab' && $(key, root)) || $('.learn-tab[aria-current]', top) || $('h1', head); if (n) try { n.focus({ preventScroll: true }); } catch (e) { /* not focusable */ }
    }
    /* card.js wipes in a part that arrives; a screen put back as it was shows it at once */
    const noWipe = () => $$('[data-part]', card).forEach(n => n.getAnimations().forEach(a => { try { if (a.effect && a.effect.getKeyframes().some(k => k.clipPath)) a.cancel(); } catch (e) { /* not a keyframe effect */ } }));
    function render(pq, animate, how) {
      how = how || {};
      const fk = focusKey();
      const sys = proverOf(pq), c = ctx(sys), was = S; chosen = sys.id;
      let i = pq.at === 'hub' ? -1 : stepIndex(pq.step); if (pq.at !== 'hub' && i < 0) i = 0;
      const mode = pq.at === 'hub' ? 'hub' : STEPS[i].final ? 'final' : 'step';
      /* the side of the card: the one the address names, else the one this step prints on */
      const sd = pq.side === 'back' || pq.side === 'front' ? pq.side : mode === 'step' ? sideAt(i) : 'front', open = mode === 'step' && pq.open === 'rule';
      /* this very screen asked again (a turn, the rule opened or closed, its own link): only what changed is touched */
      if (was.mode === mode && was.i === i && was.id === sys.id) {
        if (S.side !== sd) { S.side = sd; if (showSide(sd, !animate)) Card.mark(card, null); labelTurn(); if (mode === 'final') drawFinal(c, false); else if (mode === 'step' && !animate) pointAt(STEPS[i].part || STEPS[i].mark); }
        if (S.open !== open) { S.open = open; const why = $('.learn-why', below); if (why && why.open !== open) why.open = open; }
        return;
      }
      settle(); openPick(false, false);
      S = { mode, i, id: sys.id, side: sd, open };
      const moved = was.mode !== mode || was.i !== i, swapped = was.id !== sys.id, dir = was.mode === 'step' && mode === 'step' ? i - was.i : 1;
      root.dataset.mode = mode; root.dataset.step = mode === 'hub' ? '' : STEPS[i].id; App.inked(root, c.r);
      if (mode === 'final' && was.mode !== 'final') arrived = performance.now();
      /* a step starts at its top; a screen put back (Back, Forward, a reload) is left to the frame. The page moves
         first: what flies to the card is then measured where it will be seen */
      if (moved && was.mode !== null && !(how.pop && how.y != null) && scrollY > 0) window.scrollTo(0, 0);
      placePick(); ensureCard(c);
      drawPick(c); drawUnder(c); drawNav(c);
      if (mode === 'hub') { drawHub(c); printed = null; Card.show(card, null); Card.mark(card, null); showSide(sd, !animate); labelTurn(); drawStrip(null, false); if (animate && was.mode !== 'hub') App.reveal([...head.children, ...$$('.learn-chapters > li', below)], { stagger: 24, y: 8 }); }
      else if (mode === 'final') { drawTop(c); printed = null; Card.show(card, null); Card.mark(card, null); showSide(sd, !animate || was.mode !== 'final'); labelTurn(); drawFinal(c, animate && (moved || swapped)); drawStrip(null, false); }
      else {
        drawTop(c); drawStep(c, animate && (moved || swapped), dir, was);
        /* from the hub, or from another place: the card is complete when it lands, then the steps take back what they have not printed */
        const lands = !App.reduced && !App.still && ((animate && was.mode === 'hub' && !swapped) || (was.mode === null && from && !ONE()));
        if (lands) { showSide(sd, true); labelTurn(); drawStrip(STEPS[i], false); unprint(i, was.mode === null ? 420 : 60); }
        else layPrint(i, animate && moved && !swapped && was.mode === 'step', was.i);
      }
      if (!animate) noWipe();
      refocus(fk, animate && (moved || swapped));
    }
    render(p, false, how);

    /* a step is one entry of the history: a link to a step is a move, and Back shows the step before. Previous is the
       way back: one step back in the history when that is where the reader came from, else a move */
    root.addEventListener('click', e => {
      const a = e.target.closest && e.target.closest('a[data-step]'); if (!a || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      if (a.classList.contains('learn-prev')) App.up(a.getAttribute('href')); else App.go(a.getAttribute('href'), { from: a });
    });
    const step = d => { const c = c0(); if (S.mode === 'hub') { if (d > 0) App.go(href(0)); return; }
      if (d > 0) { const n = nextOf(c); if (n >= 0) App.go(href(n)); return; }
      const pv = prevOf(c); App.up(pv < 0 ? hubHref() : href(pv)); };
    const chapter = d => { if (S.mode === 'hub') return step(d); const ch = STEPS[S.i].ch + d; if (ch < 0 || ch >= CH.length) return; App.go(href(chapterStart(ch, c0()))); };
    const rows = d => { const list = $$('.learn-src', below), at = list.findIndex(a => a.classList.contains('is-on')), n = list[Math.max(0, Math.min(list.length - 1, at + d))]; if (n) { n.focus({ preventScroll: true }); point(n.dataset.part); } };
    App.keys({
      ArrowRight: e => { if (e.shiftKey) chapter(1); else step(1); }, ArrowLeft: e => { if (e.shiftKey) chapter(-1); else step(-1); },
      ArrowDown: () => { if (S.mode !== 'final') return false; rows(1); }, ArrowUp: () => { if (S.mode !== 'final') return false; rows(-1); },
      Home: () => { if (S.mode === 'hub') return false; App.go(href(0)); }, End: () => { if (S.mode === 'hub') return false; App.go(href(LAST)); },
      f: () => { turn(); },
    });
    /* the window changed size, or the faces landed: the same screen is laid out again in that frame, still. Nothing
       plays, nothing flies; the card keeps its side and what is printed on it (its size is the style sheet's) */
    App.onLayout(why => {
      if (!root.isConnected || S.mode === null) return;
      if (why === 'fonts') geoKey = '';
      placePick(); const c = c0();
      if (S.mode === 'hub') { draw.classList.add('is-still'); layHub(c); }
      else if (S.mode === 'step') { const st = STEPS[S.i]; if (layoutDraw(c, false)) applyDraw(st, c, st.body(c), false, 0); alignSides(); tabInSight(); }
    });
    return {
      update(pq, route, hw) { if (pq.at === 'read') return false; render(pq, !(hw && hw.pop) && !App.still, hw); },
      unmount() { settle(); document.removeEventListener('pointerdown', outside); if (obs) obs.disconnect(); if (card) { Card.mark(card, null); printed = null; Card.show(card, null); } },
    };
  }

  /* ================= an article: its real title, summary and section headings, the body under them ================= */
  /* a section of an article and the step, or the run of steps, that shows the same thing */
  const HEAD_STEP = { 'how-a-check-works': { 'The request': 'request', 'Commit, prove, verify': 'statement', 'Six checks': ['run-check', 'standing'], 'The figure': 'proving' }, 'proof-of-inference': { Passed: 'standing' }, method: { 'The checks': ['run-check', 'standing'], 'The figure': 'proving' } };
  const stepsOf = v => { const [a, b] = [].concat(v).map(SI); return { first: STEPS[a].id, label: b == null || b === a ? `Step ${a + 1}` : `Steps ${a + 1} to ${b + 1}` }; };
  const BLOCK = { figure: '', measured: 'Measured', note: 'Note', reading: 'Reading', explore: '', stage: '', quote: '' };
  function articleBody(pg) {
    const out = [[]], heads = []; let para = [], list = null, table = null, block = null;
    const tgt = () => block ? block.items : out[out.length - 1];
    const flush = () => {
      if (para.length) { tgt().push(`<p>${inline(retire(para.join(' ')))}</p>`); para = []; }
      if (list) { tgt().push(`<ul>${list.map(x => `<li>${inline(retire(x))}</li>`).join('')}</ul>`); list = null; }
      if (table) { const rows = table.filter(r => !/^\|[\s:|-]+\|$/.test(r)).map(r => r.replace(/\[\[([^\]|]+)\|/g, '[[$1\u0001').replace(/^\||\|$/g, '').split('|').map(x => x.replace(/\u0001/g, '|').trim())); tgt().push(`<div class="scroll"><table class="ledger"><thead><tr>${rows[0].map(x => `<th>${inline(retire(x))}</th>`).join('')}</tr></thead><tbody>${rows.slice(1).map(r => `<tr>${r.map(x => `<td>${inline(retire(x))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`); table = null; }
    };
    for (const raw of String(pg.text).split('\n')) {
      const ln = raw.trim();
      if (/^## /.test(ln)) { flush(); heads.push(ln.slice(3).trim()); out.push([]); }
      else if (/^:::\w/.test(ln)) { flush(); const m = /^:::(\w+)\s*(\S*)\s*(.*)$/.exec(ln); block = { kind: m[1], arg: m[2], rest: m[3], items: [] }; }
      else if (ln === ':::') { flush(); const b = block; block = null; if (!b) continue;
        if (b.kind === 'quote') tgt().push(`<blockquote class="learn-quote">${b.items.join('')}<cite>${/^https?:/.test(b.arg) ? `<a class="lnk" href="${esc(b.arg)}" target="_blank" rel="noopener">${esc(b.rest || 'source')}</a>` : esc((b.arg + ' ' + b.rest).trim())}</cite></blockquote>`);
        else if (b.items.length) { const lab = b.kind === 'stage' ? cap(b.arg) : b.kind === 'note' ? retire((b.arg + ' ' + b.rest).trim()) : BLOCK[b.kind] || ''; tgt().push(`<div class="learn-block is-${esc(b.kind)}">${lab ? `<p class="label">${esc(lab)}</p>` : ''}${b.items.join('')}</div>`); } }
      else if (/^- /.test(ln)) { if (para.length || table) flush(); (list = list || []).push(ln.slice(2)); }
      else if (/^\|/.test(ln)) { if (para.length || list) flush(); (table = table || []).push(ln); }
      else if (!ln) flush();
      else if (list && !/^[-|#:]/.test(ln)) list[list.length - 1] += ' ' + ln;
      else para.push(ln);
    }
    flush();
    return { intro: out[0].join(''), heads, sections: out.slice(1).map(x => x.join('')) };
  }
  function mountRead(stage, p) {
    const pg = page(p.article), q = App.route.q, from = stepIndex(q.get('from') || ''), prover = App.system(q.get('prover')) || App.system(chosen);
    const back = from >= 0 && q.get('from') ? `<a class="crumb" href="${esc(stepHref(STEPS[from].id, prover ? { prover: prover.id } : null))}">Step ${from + 1}: ${esc(STEPS[from].title)}</a>` : `<a class="crumb" href="${esc(App.href('learn'))}">${esc(L.title)}</a>`;
    const body = articleBody(pg), map = HEAD_STEP[pg.slug] || {}, sid = t => 'learn-' + App.slug(t);
    const root = el(`<div class="page learn-read">${back}
      <header class="learn-rhead"><p class="label">${esc(pg.track)}</p><h1 class="h1" data-autofocus tabindex="-1">${esc(retire(pg.title))}</h1><p class="learn-rsum">${words(pg.summary)}</p></header>
      <div class="learn-rgrid"><nav class="learn-toc scroll" aria-label="Sections"><ol>${body.heads.map((h, n) => `<li><a href="#${sid(h)}" data-sec="${n}"><span class="label">${String(n + 1).padStart(2, '0')}</span><b>${esc(retire(h))}</b></a>${map[h] ? `<a class="lnk learn-tostep" href="${esc(stepHref(stepsOf(map[h]).first, prover ? { prover: prover.id } : null))}">${stepsOf(map[h]).label}</a>` : ''}</li>`).join('')}</ol>
        <div class="learn-others-read"><p class="label">${esc(L.title)}</p>${PAGES.filter(x => x.slug !== pg.slug).map(x => `<a href="${esc(App.href(['learn', 'read', x.slug]))}">${esc(retire(x.title))}</a>`).join('')}</div></nav>
      <article class="learn-article">${body.intro ? `<div class="learn-sec">${body.intro}</div>` : ''}${body.heads.map((h, n) => `<section class="learn-sec" id="${sid(h)}"><h2 class="h2" tabindex="-1">${esc(retire(h))}</h2>${body.sections[n]}</section>`).join('')}<p class="label learn-rsrc">${esc(pg.path)}</p></article></div></div>`);
    stage.append(root);
    /* a section's link moves the page, not the address: the address stays the article's */
    root.addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[data-sec]'); if (!a) return; e.preventDefault(); const sec = $$('.learn-article section', root)[+a.dataset.sec]; if (sec) { App.scrollTo(sec, true); $('h2', sec).focus({ preventScroll: true }); } });
    const toc = $$('.learn-toc a[data-sec]', root), secs = $$('.learn-article section', root);
    const spy = () => { let at = -1; secs.forEach((s, n) => { if (s.getBoundingClientRect().top < innerHeight * .4) at = n; }); toc.forEach((a, n) => a.classList.toggle('is-on', n === at)); };
    addEventListener('scroll', spy, { passive: true }); spy();
    App.reveal([$('.learn-rhead', root), $('.learn-rgrid', root)], { stagger: 40, y: 8 });
    return { unmount() { removeEventListener('scroll', spy); } };
  }

  App.view('learn', {
    place: 'learn',
    match(r) {
      if (r.path[0] !== 'learn') return null;
      const hub = { at: 'hub', prover: r.q.get('prover'), side: r.q.get('side') };
      /* an article: #/learn/read/<slug>, or App.learn('read/<slug>') */
      const art = r.path[1] === 'read' ? r.path[2] || '' : /^read\//.test(r.path[1] || '') ? r.path[1].slice(5) : null;
      if (art != null) return page(art) ? { at: 'read', article: art } : hub;
      /* a step nobody knows is the hub */
      return r.path[1] && stepIndex(r.path[1]) >= 0 ? { at: 'step', step: r.path[1], prover: r.q.get('prover'), side: r.q.get('side'), open: r.q.get('open') } : hub;
    },
    /* the address as this view reads it: the step by its own name, a prover the board knows, the side of the card only
       when it is not the one the step prints, nothing else */
    canon(p, r) {
      const sys = App.system(r.q.get('prover')), prover = sys ? sys.id : null;
      if (p.at === 'read') { const f = r.q.get('from'), fi = f ? stepIndex(f) : -1; return App.href(['learn', 'read', p.article], fi >= 0 ? { from: STEPS[fi].id, prover } : null); }
      if (p.at === 'hub') return App.href('learn', { prover, side: p.side === 'back' ? 'back' : null });
      const i = stepIndex(p.step), st = STEPS[i], side = (p.side === 'back' || p.side === 'front') && p.side !== sideAt(i) ? p.side : null;
      return stepHref(st.id, { prover, side, open: p.open === 'rule' && (st.check || st.crit) ? 'rule' : null });
    },
    title(p) {
      if (p.at === 'read') return ((page(p.article) || {}).title || L.title);
      if (p.at === 'step') { const i = stepIndex(p.step), s = proverOf(p); return `${STEPS[i < 0 ? 0 : i].title}, ${s ? s.name + ', ' : ''}${L.title}`; }
      return L.title;
    },
    up(p) { if (p.at === 'hub') return App.href(''); const f = App.route.q.get('from'); return p.at === 'read' && f && stepIndex(f) >= 0 ? stepHref(STEPS[stepIndex(f)].id, App.route.q.get('prover') ? { prover: App.route.q.get('prover') } : null) : App.href('learn'); },
    /* a row's tag says what the head of its group (Learn) does not: which step, or that it is an article */
    finder() {
      const nth = i => `Step ${i + 1} of ${STEPS.length}`;
      return [
        ...STEPS.map((s, i) => ({ label: s.title, kind: 'learn', sub: nth(i), keys: 'steps walk request ' + CH[s.ch][0] + ' ' + s.id + ' ' + (s.tab || ''), href: () => stepHref(s.id, chosen ? { prover: chosen } : null) })),
        ...PAGES.map(pg => ({ label: retire(pg.title), kind: 'learn', sub: 'Article', keys: 'article ' + pg.track + ' ' + pg.slug, href: 'learn/read/' + pg.slug })),
        { label: 'Replies per proof', kind: 'learn', sub: nth(SI('proving')), keys: 'replies per proof reply batch proving batch ' + STEPS[SI('proving')].title, href: () => stepHref('proving', chosen ? { prover: chosen } : null) },
      ];
    },
    mount(stage, p, from, how) {
      if (p.at === 'read') { const h = mountRead(stage, p); return { update: () => false, unmount: h.unmount }; }
      return mountWalk(stage, p, from, how);
    },
  });
})();

/* WORDING TO CHECK: what Learn prints that is neither the site's words nor computed from the data.
   Under the drawing and in the sums
     "to serve it", "to prove it", "for the prover to write it", "to write it and prove it", "to prove", "to serve"
     "1/N of one proof", "one proof" (under the proof's time); "N replies", "1 reply" (the tag on the proof)
     "N GPU-s to write, then N GPU-s to prove ÷ N GPU-s to serve", "N GPU-s to prove ÷ N GPU-s to serve" (the last step's rows)
     "Proving time ÷ serving time", "Writing time and proving time ÷ serving time" (the same rows with no figure)
     "Drawing: N of 512 positions dimmed, not the real ones." (the proved copy; N is computed)
   Sentences of a step with no figure
     "Serving one reply, in GPU time", "Proving one reply, as a multiple of serving it",
     "Writing a reply this prover's way, then proving it, as a multiple of serving it",
     "Proving each side, as a multiple of serving that side" with "not measured",
     "Reply positions where the proved copy picks the original model's token",
     "NAME's multiples would be divided by the time to serve one reply on MODEL",
     "GPU time spent once, before any reply", "Proof size per reply", "Time to check the proof, per reply" (not reachable with this data)
     "not measured" beside the name of such a step, in the row of tabs and in the hub's list (Next and Previous pass over it)
   The last step
     "Where each line of this card comes from", "The other side of this card: where each line on it comes from",
     the row labels "N criteria", "On MODEL", "Our N checks", "Writing, then proving", "Proving one reply costs",
     "Serving one reply takes N GPU-s", "Serving one reply: not measured, CAUSE", "The replies one proof covers"
     "Last step" over the control that leaves for the prover's page
   Names
     the steps "Reading, writing" (the two sides of serving) and "Fidelity check" (the sixth check, apart from the criterion Fidelity)
     "Not run yet for NAME" (a check we have not run); "Turn over" on both sides of the card (aria-pressed says which is up)
     "Step N", "Steps N to M" in an article's contents; "Step N of 25" and "Article" in the finder
   Elsewhere
     "our reading" after a grade (the site's term; leads to Rules, Criteria and grades, reading)
     "Replies per proof" (an entry of the finder, to the step Proving one reply)
     the captions of the drawing: "One-time work" on two lines at every width, "Model" or the model's name
   The site's words, changed or cut at display
     "which the row states" is printed "which the card states" (the glossary's Proving vs serving)
     a glossary term of a step is printed alone, as a link to its entry; "Prover" keeps its sentence on the hub
     the line under the two sides is a prover's page's line ("proving apportioned by position: 512 prompt, 512 reply")
   No longer printed
     "of GPU time", "writing it", "proving it" and the multiple of writing alone (no record holds it),
     "Proving time of each side: the prover's own phases.", "Proving time split by token positions.",
     the two routes ("Letting the system write the reply costs about the total; ...": a prover's page keeps it, under Cost) */
