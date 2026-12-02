/* card.js: window.Card, the card of the site.
   Needs window.IP (data/ip.js, with js/format.js) and the two faces of data/fonts.css. When window.VIEW is there it also
   prints the line on a changed pin and the cited fact of a system not run. Every figure is read or computed from
   the record that is passed in; one quantity keeps one unit on every card (MB, s, GPU-h, GPU-s, %).

   Card.create(kind, data, opts) -> HTMLElement (a <button>; the caller listens to click)
       kind 'prover' | 'model' | 'notrun' | 'pile'      opts {size:'hand'|'table'|'mini'|'plate', side:'front'|'back', live:true}
   Card.flip(el [, side])            a real turn
   Card.update(el, data)             the same card, another record: numerals roll, the ink changes
   Card.flight(el, fromRect [, o])   the element is already at its new place: it travels there from fromRect.
                                     o {delay, duration, z, guard, entrance}: z stays between 40 and 50 (under the bar);
                                     entrance: true marks a flight that is an arrival, not a move: it does not play while
                                     App.still is true (Back, Forward, a reload, a resize)
   Card.deal(els, fromRect [, {stagger}])     an arrival: does nothing while App.still is true
   Card.reorder(parent, elsInNewOrder [, {stagger}])
   Card.fonts                        a promise: the two faces are really loaded (App.fonts is the same)
   Card.size(el, size)               the same element at another size
   Card.sizes  Card.ratio  Card.ink(rung)
   Card.standing(system)             {word, passed, detail, long, mid, short, ...}: the standing in words, with the fullest
                                     form that fits a card in hand (long), on the table from 280 px (mid), at 256 px (short)
   A card lies flat on the page at rest and is seen in perspective only while it is off the table: the classes is-lit,
   is-raised, is-turning, is-flying are set here and read by card.css. No shadow under a card.
   Card.fmt                          the units a card prints, for every view: mb(bytes) s(seconds) gpuh(GPU-seconds, in GPU-h)
                                     gpus(GPU-seconds; .ms is its old name and prints GPU-s too) pct(percent, one decimal)
                                     rate(tokens per GPU-second: an integer from 10,000) x(multiple)
   On load this file also puts two of the five questions the right way round (ASKS below), on the records every view reads.
   Card.reading(system, criterionId) true when the grade rests on our reading (VIEW rows[].glyph[].reading); App.reading is the same
   Card.copies(rung)                 the model's standard copies with a measured share of same tokens: [{name: '8-bit copy', percent}]
   Card.nth(n)                       '2nd'
   Card.part(el, name)               the element of a part of the print on the side that is up, or null (to measure, to lead a line to)
   Card.sideOf(el, name)             'front' | 'back' | null
   Card.mark(el, name [, {turn}])    point at a part: corner brackets and a rule in the model's ink are laid around it,
                                     the rest of the print stays as it is; Card.mark(el, null) lets go
   Card.show(el, names | null)       print only these parts (others stay unprinted); a part that arrives is wiped in
   el.addEventListener('ipc:part', e => e.detail.part)     the part under the pointer, or null (bubbles). Sent only after
                                     the pointer has really moved over the card since it was made or stopped flying: a card
                                     that lands under a resting pointer tells nothing
   A turn button outside the card carries aria-pressed (the view sets it); the card's own aria-label names the side that is up.
   Parts: name standing model position proving replies-per-proof proof-size verify-time fidelity criteria criterion:<id> imprint
          total one-time checks check:<id> pin */
(function () {
  'use strict';
  const IP = window.IP;
  const SIZES = { hand: 460, table: 280, mini: 172, plate: 124 };
  const RATIO = 76 / 50;                                  /* height over width, as in card.css */
  /* one ink a model, by its place on the ladder; none is a state ink */
  const INKS = ['#9a7bff', '#ff62b0', '#3ed3f5', '#c9f23a', '#5b7bff'];
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const val = o => (o && typeof o === 'object' && 'v' in o) ? o.v : o;
  const WHY = { missing_input: 'not measured' };
  const nil = o => (o && o.why && WHY[o.why]) || 'not measured';
  const shortModel = m => String(m).split(' ').slice(0, 3).join(' ');
  const plural = (n, w) => `${n} ${w === 'reply' && n !== 1 ? 'replies' : w + (n === 1 || w === 'reply' ? '' : 's')}`;
  const nth = n => { const e = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (e[(v - 20) % 10] || e[v] || e[0]); };
  /* one unit a quantity, on every card and in every view: proof size in MB, time to check in s, one-time work in GPU-h,
     the GPU time of a reply in GPU-s (as a prover's page prints it), the share of same tokens with one decimal (as the
     site prints it; the runs do not carry more), a rate of 10,000 or more as an integer. A measured zero is "0". */
  const fmt = {
    mb: b => IP.sig(b / 1e6) + ' MB', s: s => IP.sig(s) + ' s', gpuh: s => (s === 0 ? '0' : IP.sig(s / 3600)) + ' GPU-h',
    gpus: s => (s === 0 ? '0' : IP.sig(s)) + ' GPU-s', pct: p => Number(p).toFixed(1) + ' %', x: x => IP.x(x),
    rate: x => x >= 1e4 ? Math.round(x).toLocaleString('en-US') : IP.sig(x),
  };
  fmt.ms = fmt.gpus;                                       /* the old name: nothing on the site is printed in milliseconds */
  const VIEW = () => window.VIEW || null;
  /* the five questions, each put so that Met is its yes. Two of the stored ones read the other way round ("Could a fake
     reply pass verification? Partly met"): they are changed here, once, on the records every view reads. */
  const ASKS = { unforgeable: 'Are fake replies ruled out?', no_trusted_party: 'Does checking work without a trusted setup or party?' };
  if (IP.criteria_asks) Object.assign(IP.criteria_asks, ASKS);
  for (const r of IP.rungs || []) for (const s of r.systems || []) for (const c of s.criteria || []) if (ASKS[c.id]) c.ask = ASKS[c.id];
  /* a grade that rests on our reading of the publisher's words, not on a sentence that says it */
  function reading(s, cid) {
    const v = VIEW(), id = s && s.id || s, rid = s && (s.rung || (s.rungRef && s.rungRef.id));
    for (const r of (v && v.rungs) || []) { if (rid && r.id !== rid) continue; const row = (r.rows || []).find(x => x.system === id), g = row && (row.glyph || []).find(x => x.id === cid); if (g) return !!g.reading; }
    return false;
  }
  /* the model's standard copies that have a measured share of same tokens, most bits first */
  const copies = r => ((r && r.fidelity_copies) || []).map(c => { const m = /^q(\d+)_/.exec(c.id); return m && c.percent != null ? { id: c.id, bits: +m[1], name: `${m[1]}-bit copy`, percent: c.percent } : null; }).filter(Boolean).sort((a, b) => b.bits - a.bits);
  try { CSS.registerProperty({ name: '--m', syntax: '<color>', inherits: true, initialValue: '#9a7bff' }); } catch (e) { /* registered already, or not supported: the ink then changes at once */ }

  /* ---------- type: widths in em, so a name, a numeral or a line is set to fit ---------- */
  const ADV = { '1': .274, '.': .25, ',': .251, ' ': .2 };
  let ctx = null;
  /* true once the faces are really loaded (Card.fonts, below): document.fonts.check alone answers true too early in WebKit */
  let fontsOk = false;
  const fontsIn = () => fontsOk;
  const still = () => !!(window.App && window.App.still);
  function em(text, weight) {
    if (fontsIn()) { ctx = ctx || document.createElement('canvas').getContext('2d'); ctx.font = `${weight || 900} 100px "Big Shoulders Display"`; return ctx.measureText(text).width / 100; }
    return [...text].reduce((a, c) => a + (ADV[c] != null ? ADV[c] : /\d/.test(c) ? .5 : .4), 0);
  }
  /* a line of small display type, tracked: its width in em of its own size */
  const line = (t, w, track) => em(String(t).toUpperCase(), w) + String(t).length * track;
  function nameSize(name, max, room, two) {
    const w = em(name.toUpperCase());
    if (w * max <= room) return { ns: max, long: false };
    if (room / w >= max * .6) return { ns: +(room / w).toFixed(2), long: false };
    return { ns: two, long: true };
  }
  /* the figures of one row share one size: the largest at which the widest of them fits its column */
  /* the small size of a card, in hundredths of its width, at the narrowest the size is drawn (the px floors of card.css) */
  const TABLE_MIN = 256;                                  /* five to a row on a 1440 px window */
  const SMALL = { hand: 4.55, table: +(14.5 / TABLE_MIN * 100).toFixed(2) };
  const figSize = (texts, room, max, size) => { const fd = SMALL[size] || SMALL.table; let fs = max; for (const t of texts) { if (!t) continue; const [n, u] = splitUnit(t); fs = Math.min(fs, (room - (u ? (em(u, 700) + u.length * .02 + .24) * fd : 0)) / em(n, 800)); } return +Math.max(4, fs).toFixed(2); };
  /* large words on one line if they fit at `max`, else on two balanced lines, broken where the wider line is narrowest */
  function fitTwo(text, max, room, min) {
    const words = String(text).toUpperCase().split(' '), one = em(words.join(' '));
    if (one * max <= room || words.length < 2) return { size: +Math.min(max, room / one).toFixed(2), html: esc(text) };
    let best = Infinity, at = 1;
    for (let i = 1; i < words.length; i++) { const w = Math.max(em(words.slice(0, i).join(' ')), em(words.slice(i).join(' '))); if (w < best) { best = w; at = i; } }
    const raw = String(text).split(' ');
    return { size: +Math.max(min || 0, Math.min(max, room / best)).toFixed(2), html: `${esc(raw.slice(0, at).join(' '))}<br>${esc(raw.slice(at).join(' '))}` };
  }
  const leadSize = (t, max, unit) => +Math.min(max, 88.2 / (em(t) + (unit == null ? .32 : unit))).toFixed(2);
  const nilSize = (t, max) => +Math.min(max, 87 / em(t.toUpperCase())).toFixed(2);

  /* ---------- the record, read ---------- */
  function rungOf(s) {
    if (s.rungRef) return s.rungRef;
    return IP.rungs.find(r => r.systems.includes(s)) || IP.rungs.find(r => r.id === s.rung) || null;
  }
  function ink(r) {
    if (!r) return '#c9ccd6';
    let i = IP.rungs.findIndex(x => x.id === r.id);
    if (i < 0) i = [...String(r.id)].reduce((a, c) => a + c.charCodeAt(0), 0);
    return INKS[i % INKS.length];
  }
  /* the standing in words, with what is missing counted from the record's checks. `detail` is the full sentence;
     `long`, `mid` and `short` are the fullest forms that fit beside the chip on a card in hand, on a card on the table
     (280 px and up) and on the narrowest card on the table (256 px).
     A check not decided says whose move it is when the record does: "not run" is ours, and is said "not run yet",
     with "our" where the line has room for the noun ("4 of our 6 checks not run yet"). */
  const checkName = c => c.id === 'fidelity' ? 'Fidelity check' : c.name;       /* the criterion is Fidelity; the check says it is a check */
  function standing(s) {
    const n = s.checks.length, by = st => s.checks.filter(c => c.state === st);
    const held = by('held'), failed = by('failed'), und = s.checks.filter(c => c.state !== 'held' && c.state !== 'failed');
    const causes = [...new Set(und.map(c => c.cause).filter(Boolean))];
    const cause = und.length && causes.length === 1 && und.every(c => c.cause) ? causes[0] : null;
    const ours = cause === 'not run', open = ours ? 'not run yet' : 'not decided';
    const openOf = c => c.cause === 'not run' ? 'not run yet' : 'not decided';
    const passedForm = `${held.length} of ${n} checks passed`;
    let forms;
    if (s.passed) forms = [passedForm];
    else {
      /* one or two checks are named; more are counted */
      const few = failed.length + und.length <= 2;
      const named = few ? [...failed.map(c => `${checkName(c)} failed`), ...und.map(c => `${checkName(c)} ${openOf(c)}`)].join(', ') : null;
      const one = failed.length + und.length === 1 ? (failed[0] ? `${failed[0].name} check failed` : ours ? `${und[0].name} check not run yet` : `${und[0].name} check not decided`) : null;
      if (failed.length && und.length) forms = [named, `${failed.length} of ${n} checks failed, ${und.length} ${open}`, `${failed.length} failed, ${und.length} ${open}`, passedForm, `${held.length} of ${n} passed`];
      else if (failed.length) forms = [one, named, `${failed.length} of ${n} checks failed`, `${failed.length} of ${n} failed`, `${failed.length} failed`];
      else if (ours) forms = [one, `${und.length} of our ${n} checks not run yet`, `${und.length} checks not run yet`, `${und.length} not run yet`];
      else forms = [one, named, `${und.length} of ${n} checks not decided`, `${und.length} of ${n} not decided`, `${und.length} not decided`];
      forms = forms.filter(Boolean);
    }
    /* widths: in hundredths of the card for a card in hand; in px at the floors of the narrowest card on the table (TABLE_MIN) */
    const chipU = (line(s.standing, 800, .05) + .8) * SMALL.hand, chipPx = (line(s.standing, 800, .05) + .8) * 14.5;
    const fit = (roomOf, size) => forms.find(f => line(f, 700, .035) * size <= roomOf) || forms[forms.length - 1];
    const r = rungOf(s), passed = r ? r.systems.filter(x => x.passed).length : 0;
    /* a place among the provers that passed on this model: "2nd of 3 passed". With one passed there is no place to print.
       A prover that passed and has no place says so: "not ranked". */
    let rank = null;
    if (s.passed && s.position != null && passed > 1) {
      const word = nth(s.position), onW = line('on ' + (r ? shortModel(r.model) : s.rung), 700, .035) * 14.5, box = (Math.max(1.36, em(word.toUpperCase(), 900) + .44) + .36) * 14.5;
      const tails = [`of ${passed} passed`, `of ${passed}`];
      rank = { n: s.position, of: passed, word, long: tails[0], short: tails.find(t => onW + 8 + box + line(t, 700, .035) * 14.5 <= TABLE_MIN * .888) || tails[1] };
    } else if (s.passed && s.position == null) rank = { n: null, of: passed, word: '', long: 'not ranked', short: 'not ranked' };
    return { word: s.standing, passed: !!s.passed, detail: forms[0], long: fit(88.8 - chipU - 2.6, SMALL.hand), mid: fit(280 * .888 - chipPx - 8, 14.5), short: fit(TABLE_MIN * .888 - chipPx - 8, 14.5),
      failed: failed.length, held, und, failedList: failed, cause, open, ours, rank };
  }
  const gradeInk = c => c.ink === 'green' ? 'is-green' : c.ink === 'amber' ? 'is-amber' + (c.step === 'amber_lower' ? ' is-lower' : '') : c.ink === 'red' ? 'is-red' + (c.grade === 'Not stated' ? ' is-open' : '') : 'is-hollow';
  const checkInk = c => c.state === 'held' ? 'is-green' : c.state === 'failed' ? 'is-red' : 'is-hollow';
  const splitUnit = t => { const i = t.lastIndexOf(' '); return i < 0 ? [t, ''] : [t.slice(0, i), t.slice(i + 1)]; };

  /* ---------- pieces of print ---------- */
  const chars = t => [...t].map(c => `<span class="ipc-c">${esc(c)}</span>`).join('');
  /* a numeral is one run of text at rest, so the face keeps its own spacing; it is cut into columns only while it rolls */
  const roll = (key, t) => `<span class="ipc-roll" data-roll="${key}" data-t="${esc(t)}" aria-label="${esc(t)}">${esc(t)}</span>`;
  const ts = (cls, fill) => `<svg class="${cls}" viewBox="0 0 30 20" aria-hidden="true"><path fill="${fill}" d="M0 0h3.4v20H0zM7 6.4h6v7.2H7zM15 6.4h6v7.2h-6zM23 6.4h6v7.2h-6z"/></svg>`;
  /* the imprint, the one line of the card set in the mono: the release and the day its runs go up to, then what the card
     rests on. A build that carries a note (a preview) prints the note's tag in place of the release its figures are not. */
  const edition = () => (window.NOTE && window.NOTE.tag) || IP.release.id;
  const foot = (right, date) => `<span class="ipc-foot" data-part="imprint"><span class="ipc-lab">${ts('ipc-ts', 'currentColor')}${esc(edition())}${date === false ? '' : `<span class="ipc-date">runs to ${esc(IP.release.date)}</span>`}</span><span class="ipc-lab">${right}</span></span>`;
  const commit = s => `<span class="ipc-cw">commit </span>${esc((s.commit || '').slice(0, 7))}`;
  const nameHTML = (name, max, room, two) => { const f = nameSize(name, max, room, two); return `<span class="ipc-name${f.long ? ' is-long' : ''}" data-k="name" data-part="name" style="--ns:${f.ns}">${esc(name)}</span>`; };
  const chip = st => `<span class="ipc-chip ${st.passed ? 'is-green' : 'is-hollow'}">${esc(st.word)}</span>`;

  function figure(key, label, text, missing, part) {
    if (text == null) return `<span class="ipc-fig" data-k="${key}" data-part="${part || key}"><span class="ipc-v is-nil">${esc(missing)}</span><span class="ipc-fl">${label}</span></span>`;
    const [n, u] = splitUnit(text);
    return `<span class="ipc-fig" data-part="${part || key}"><span class="ipc-v">${roll(key, n)}${u ? `<small>${esc(u)}</small>` : ''}</span><span class="ipc-fl">${label}</span></span>`;
  }
  /* the sentence of a field: its words, the numeral, its last words; `note` travels with the figure, against the right
     margin of the last line. With no figure there is no sentence to keep: the quantity is named (`noun`), the words stand
     where the numeral would, then the cause. */
  function sentence(key, before, o, after, max, cause, note, noun) {
    const x = val(o);
    if (x == null) { const t = nil(o); return `<span class="ipc-lab is-wrap">${noun || before}</span><span class="ipc-lead is-nil" data-k="${key}" style="--ls:${nilSize(t, max * .54)}">${esc(t)}</span><span class="ipc-lab is-wrap">${esc(cause || '')}</span>`; }
    const t = IP.sig(x);
    return `<span class="ipc-lab is-wrap">${before}</span><span class="ipc-lead" style="--ls:${leadSize(t, max)}">${roll(key, t)}<span class="ipc-x">×</span></span><span class="ipc-after"><span class="ipc-lab">${after}</span>${note ? `<span class="ipc-d ipc-per" data-k="${key}-note" data-part="replies-per-proof">${esc(note)}</span>` : ''}</span>`;
  }
  /* why a multiple is missing: the model's serving baseline, when that is what is missing */
  const noBase = r => r && val(r.serving.gpu_s) == null ? r.serving.cause : null;
  const perProof = s => s.replies_per_proof == null ? '' : `${plural(s.replies_per_proof, 'reply')} per proof`;

  function proverFront(s, size) {
    const r = rungOf(s), st = standing(s), fid = s.fidelity && s.fidelity.percent;
    const asks = Math.min(3.3, 83 / Math.max(...s.criteria.map(c => em(c.ask || '', 600) + (c.ask || '').length * .02))).toFixed(2);
    const figs = [val(s.proof_bytes) == null ? null : fmt.mb(val(s.proof_bytes)), val(s.verify_s) == null ? null : fmt.s(val(s.verify_s)), fid == null ? null : fmt.pct(fid)];
    return `<span class="ipc-id">${nameHTML(s.name, 13.4, 88.8, 6.2)}
        <span class="ipc-st" data-k="st" data-part="standing">${chip(st)}<span class="ipc-det ipc-d is-long">${esc(st.long)}</span><span class="ipc-det ipc-d is-mid">${esc(st.mid)}</span><span class="ipc-det ipc-d is-short">${esc(st.short)}</span></span>
        <span class="ipc-on"><span class="ipc-onl ipc-d" data-k="on" data-part="model">on ${esc(r ? shortModel(r.model) : s.rung)}</span>${st.rank ? `<span class="ipc-rank ipc-d" data-k="rank" data-part="position">${st.rank.word ? `<b>${st.rank.word}</b>` : ''}<span class="ipc-full">${st.rank.long}</span><span class="ipc-brief">${st.rank.short}</span></span>` : ''}</span></span>
      <span class="ipc-field${st.passed ? '' : ' is-open'}" data-part="proving">${sentence('lead', 'Proving one reply costs', s.proving_x, 'serving it', 26.5, noBase(r), perProof(s), 'Proving one reply, times serving it')}</span>
      <span class="ipc-figs" style="--fs:${figSize(figs, 24, 8.6, size)}">${figure('size', 'Proof size', figs[0], nil(s.proof_bytes), 'proof-size')}${figure('verify', 'To check it', figs[1], nil(s.verify_s), 'verify-time')}${figure('fid', 'Same tokens', figs[2], 'not measured', 'fidelity')}</span>
      <span class="ipc-crit is-asks" data-k="crit" data-part="criteria" style="--as:${asks}"><span class="ipc-lab ipc-ch">${s.criteria.length} criteria</span>${s.criteria.map(c => `<span class="ipc-cr" data-part="criterion:${esc(c.id)}"><span class="ipc-cn ipc-d">${esc(c.name)}</span><span class="ipc-gr ipc-d">${reading(s, c.id) ? '<span class="ipc-rd">our reading</span>' : ''}${esc(c.grade)}</span><i class="ipc-cell ${gradeInk(c)}"></i>${c.ask ? `<span class="ipc-ask">${esc(c.ask)}</span>` : ''}</span>`).join('')}</span>
      ${foot(commit(s))}`;
  }

  /* a check is passed, failed or not decided; "not run" is our move: the head of the list says whose ("Our 6 checks,
     4 not run yet"), the row says "Not run yet" */
  const checkForms = c => c.cause === 'not run' ? ['Not run yet'] : c.cause ? [`Not decided: ${c.cause}`, c.cause] : ['Not decided'];
  /* [on a card in hand, on the table]. The rows of one card that are not decided share one form: the fullest that
     fits beside the longest of their names. */
  function checkWords(s) {
    const und = s.checks.filter(c => c.state !== 'held' && c.state !== 'failed'), longest = Math.max(0, ...und.map(c => line(checkName(c), 800, .03)));
    const room = (88.8 - 2.7 - 2.2 - 2.2) / SMALL.hand, nForms = Math.max(1, ...und.map(c => checkForms(c).length));
    let at = 0; while (at < nForms - 1 && und.some(c => { const f = checkForms(c); return longest + line(f[Math.min(at, f.length - 1)], 700, .035) + .4 > room; })) at++;
    return c => c.state === 'held' ? ['Passed', 'Passed'] : c.state === 'failed' ? ['Failed', 'Failed']
      : (f => [f[Math.min(at, f.length - 1)], c.cause === 'not run' ? 'Not run yet' : c.cause || 'Not decided'])(checkForms(c));
  }
  /* the line on a changed pin, when the site's view of the board is loaded */
  function pinLine(s) {
    const v = VIEW(), pin = v && v.systems && v.systems[s.id] && v.systems[s.id].pin; if (!pin || pin.pull == null) return '';
    return `<span class="ipc-pin" data-part="pin">PR #${esc(pin.pull)}${pin.by_owner ? ', written by this project’s owner' : ''}${pin.merged ? '' : `, not merged by ${esc(s.name)}`}</span>`;
  }
  function proverBack(s, size) {
    const r = rungOf(s), st = standing(s), once = s.once && s.once.gpu_s, rp = s.replies_per_proof, wordsOf = checkWords(s), notRun = s.checks.filter(c => c.state !== 'held' && c.state !== 'failed' && c.cause === 'not run').length;
    const figs = [rp == null ? null : String(rp), val(once) == null ? null : fmt.gpuh(val(once))];
    return `<span class="ipc-bh ipc-id">${nameHTML(s.name, 9.2, 88.8, 4.3)}
        <span class="ipc-on"><span class="ipc-onl ipc-d" data-k="on" data-part="model">on ${esc(r ? shortModel(r.model) : s.rung)}</span><span data-k="st" data-part="standing">${chip(st)}</span></span></span>
      <span class="ipc-field is-b${st.passed ? '' : ' is-open'}" data-part="total">${sentence('total', 'Writing a reply this prover’s way, then proving it, costs', s.total_x, 'serving it', 17, noBase(r), null, 'Writing it, then proving it, times serving it')}</span>
      <span class="ipc-figs is-2" style="--fs:${figSize(figs, 38, 8.6, size)}">${figure('rpp', rp === 1 ? 'Reply per proof' : 'Replies per proof', figs[0], 'not stated', 'replies-per-proof')}${figure('once', 'One-time work', figs[1], nil(once), 'one-time')}</span>
      <span class="ipc-crit" data-k="chk" data-part="checks"><span class="ipc-lab ipc-ch">Our ${plural(s.checks.length, 'check')}${notRun ? `, ${notRun} not run yet` : ''}</span>${s.checks.map(c => { const [l, sh] = wordsOf(c); return `<span class="ipc-cr" data-part="check:${esc(c.id)}"><span class="ipc-cn ipc-d">${esc(checkName(c))}</span><span class="ipc-det ipc-d is-long">${esc(l)}</span><span class="ipc-det ipc-d is-mid is-short">${esc(sh)}</span><i class="ipc-cell ${checkInk(c)}"></i></span>`; }).join('')}</span>
      ${pinLine(s)}
      ${foot(`<span class="ipc-repo">${esc((s.repo || '').split('/').pop())} </span>${commit(s)}`, false)}`;
  }

  const row = (k, o, f) => { const x = val(o); if (x == null) return `<span class="ipc-row"><span class="ipc-rk ipc-d">${k}</span><span class="ipc-rv is-nil">${esc(nil(o))}</span></span>`; const [n, u] = splitUnit(f(x)); return `<span class="ipc-row"><span class="ipc-rk ipc-d">${k}</span><span class="ipc-rv">${esc(n)}${u ? `<small>${esc(u)}</small>` : ''}</span></span>`; };
  /* a model's hand, by standing, as many as the sheet holds: a heading takes a line, the rest is counted */
  function modelHand(r) {
    const n = r.systems.length, p = r.systems.filter(s => s.passed).length;
    const order = [...r.systems].sort((a, b) => (b.passed - a.passed) || ((a.position || 1e9) - (b.position || 1e9)));
    let shown = order, lines = (p ? 1 : 0) + (p < n ? 1 : 0) + n;
    if (lines > 6) {                                                /* six lines: a line is kept for "and N more" */
      shown = []; lines = 1; let lastPassed = null;
      for (const s of order) { const need = (s.passed !== lastPassed ? 1 : 0) + 1; if (lines + need > 6) break; lines += need; lastPassed = s.passed; shown.push(s); }
    }
    return { n, p, shown, lines };
  }
  /* the standard copies stand under a short hand, on the front; under a long one they go to the other side */
  const copiesFront = (r, hand) => { const c = copies(r); return c.length && hand.lines + c.length + 1 <= 8 ? c : []; };
  const COPIES = 'Same tokens as the original';
  function modelFront(r, size) {
    const sv = r.serving, g = val(sv.gpu_s), name = shortModel(r.model), hand = modelHand(r), { n, p, shown } = hand, cp = copiesFront(r, hand);
    let lead;
    if (g == null) lead = `<span class="ipc-lab">Serving one reply</span><span class="ipc-lead is-nil" data-k="lead" style="--ls:${nilSize(nil(sv.gpu_s), 15)}">${esc(nil(sv.gpu_s))}</span><span class="ipc-lab is-wrap">${esc(sv.cause || '')}</span>`;
    else { const [num, u] = splitUnit(fmt.gpus(g)); lead = `<span class="ipc-lab">Serving one reply takes</span><span class="ipc-lead is-last" style="--ls:${leadSize(num, 28, .2 + em(u) * .44)}">${roll('lead', num)}<small>${esc(u)}</small></span>`; }
    const groups = [['Passed', shown.filter(s => s.passed)], ['Not passed yet', shown.filter(s => !s.passed)]];
    /* the two sides of serving are printed when the board holds a figure for one of them (a model's page says "not measured" once) */
    const sides = [val(sv.prompt_gpu_s) == null ? null : fmt.gpus(val(sv.prompt_gpu_s)), val(sv.reply_gpu_s) == null ? null : fmt.gpus(val(sv.reply_gpu_s))];
    return `<span class="ipc-kind ipc-lab">Model, ${esc(r.publisher || '')}</span>
      <span class="ipc-id">${nameHTML(name, 13.4, 88.8, 6.2)}
        <span class="ipc-on"><span class="ipc-onl ipc-d">${esc(IP.params(r.parameters_total))} parameters</span><span class="ipc-d">${n ? `${plural(n, 'prover')}, ${p} passed` : 'No prover run yet'}</span></span></span>
      <span class="ipc-field">${lead}</span>
      ${sides.some(x => x != null) ? `<span class="ipc-figs is-2" style="--fs:${figSize(sides, 38, 8.6, size)}">${figure('ps', `Reading the prompt`, sides[0], nil(sv.prompt_gpu_s))}${figure('rs', `Writing the reply`, sides[1], nil(sv.reply_gpu_s))}</span>` : ''}
      <span class="ipc-list">${groups.map(([word, list]) => list.length ? `<span class="ipc-lh ipc-lab">${word}</span>` + list.map(s => `<span class="ipc-li"><span class="ipc-cn ipc-d">${esc(s.name)}</span>${val(s.proving_x) == null ? `<span class="ipc-lv is-nil">${esc(nil(s.proving_x))}</span>` : `<span class="ipc-lv">${esc(IP.x(val(s.proving_x)))}</span>`}</span>`).join('') : '').join('')}${n > shown.length ? `<span class="ipc-li is-more"><span class="ipc-cn ipc-d">and ${n - shown.length} more</span></span>` : ''}${cp.length ? `<span class="ipc-lh ipc-lab">${COPIES}</span>` + cp.map(c => `<span class="ipc-li"><span class="ipc-cn ipc-d">${esc(c.name)}</span><span class="ipc-lv">${esc(fmt.pct(c.percent))}</span></span>`).join('') : ''}</span>
      ${foot('', false)}`;
  }
  function modelBack(r) {
    const sv = r.serving, name = shortModel(r.model), tps = val(sv.tokens_per_gpu_s), cp = copiesFront(r, modelHand(r)).length ? [] : copies(r);
    let lead;
    if (tps == null) lead = `<span class="ipc-lab">Serving, tokens per GPU-second</span><span class="ipc-lead is-nil" style="--ls:${nilSize(nil(sv.tokens_per_gpu_s), 9.2)}">${esc(nil(sv.tokens_per_gpu_s))}</span><span class="ipc-lab is-wrap">${esc(sv.cause || '')}</span>`;
    else { const t = fmt.rate(tps); lead = `<span class="ipc-lab">Serving writes</span><span class="ipc-lead" style="--ls:${leadSize(t, 17, 0)}">${roll('tps', t)}</span><span class="ipc-lab is-wrap">tokens per GPU-second${sv.gpus ? `, on ${esc(sv.gpus)} × ${esc(sv.gpu_model)}` : ''}</span>`; }
    return `<span class="ipc-bh">${nameHTML(name, 9.2, 88.8, 4.3)}<span class="ipc-on"><span class="ipc-onl ipc-d">${esc(IP.params(r.parameters_total))} parameters, ${esc(r.publisher || '')}</span></span></span>
      <span class="ipc-field is-b">${lead}</span>
      <span class="ipc-rows">${sv.concurrency ? row('Replies served at once', sv.concurrency, x => String(x)) : ''}${r.parameters_active ? row('Parameters active in a reply', r.parameters_active, x => IP.params(x)) : ''}${cp.length ? `<span class="ipc-lh ipc-lab">${COPIES}</span>` + cp.map(c => row(esc(c.name), c.percent, fmt.pct)).join('') : `<span class="ipc-row"><span class="ipc-rk ipc-d">${esc(r.model)}</span></span>`}</span>
      ${foot('', false)}`;
  }

  /* the unprinted side of a card: flat dark stock, and the word that matters as its texture (card.css draws it) */
  function tex(word) {
    const unit = String(word).toUpperCase() + ' ', n = Math.ceil(34 / unit.length) + 1, a = unit.repeat(n), b = unit.repeat(n + 1).slice(Math.ceil(unit.length / 2), Math.ceil(unit.length / 2) + a.length);
    return `<span class="ipc-tex" aria-hidden="true" data-t="${esc(Array.from({ length: 18 }, (x, i) => (i % 2 ? b : a)).join('\n'))}"></span>`;
  }
  const words = t => (window.App && window.App.words ? window.App.words(t) : t);
  /* where a cited fact is: the repository, or the host */
  function sourceOf(url) {
    try { const u = new URL(url), host = u.hostname.replace(/^www\./, ''), seg = u.pathname.split('/').filter(Boolean); return host === 'github.com' && seg.length >= 2 ? `${host}/${seg[0]}/${seg[1]}` : host === 'arxiv.org' && seg.length >= 2 ? `${host}/${seg[0]}/${seg[1]}` : host; } catch (e) { return ''; }
  }
  function notrunFront(d) {
    const f = fitTwo(d.name, 13, 88, 7);
    return `${tex('Not run')}${ts('ipc-mark', '#5b7bff')}<span class="ipc-id" style="margin-top:auto"><span class="ipc-name" style="--ns:${f.size}"><span>${f.html}</span></span><span class="ipc-on"><span class="ipc-onl ipc-d">Not run</span></span></span>${foot('')}`;
  }
  function notrunBack(d) {
    const same = IP.not_run.filter(n => n.reason === d.reason), others = same.filter(n => n !== d && n.id !== d.id), shown = others.slice(0, others.length > 5 ? 4 : 5);
    const why = fitTwo(d.reason, 13, 87, 7);
    /* the cited fact, in the site's words, when its view of the board is loaded; else the others not run for the same reason */
    const v = VIEW(), src = v && v.not_run && (v.not_run.find(n => n.id === d.id) || {}).source, at = src && src.url ? sourceOf(src.url) : '';
    const under = src && src.words ? `<span class="ipc-fact${src.words.length > 150 ? ' is-dense' : src.words.length <= 90 ? ' is-brief' : ''}">${esc(words(src.words))}</span>${at ? `<span class="ipc-src">Source: ${esc(at)}</span>` : ''}`
      : `<span class="ipc-list">${shown.length ? '<span class="ipc-lh ipc-lab">For the same reason</span>' : ''}${shown.map(n => `<span class="ipc-li"><span class="ipc-cn ipc-d">${esc(n.name)}</span></span>`).join('')}${others.length > shown.length ? `<span class="ipc-li is-more"><span class="ipc-cn ipc-d">and ${others.length - shown.length} more</span></span>` : ''}</span>`;
    return `<span class="ipc-bh">${nameHTML(d.name, 9.2, 88.8, 4.3)}<span class="ipc-on"><span class="ipc-chip is-hollow">Not run</span></span></span>
      <span class="ipc-field"><span class="ipc-lab">Not run because</span><span class="ipc-why" style="--ls:${why.size}"><span>${why.html}</span></span><span class="ipc-lab">${same.length} of the ${IP.not_run.length} not run</span></span>
      ${under}
      ${foot('', false)}`;
  }
  function pileFront(d) {
    /* the word of the pile: what its cards have in common ("19 systems not run": NOT RUN; "32 more provers": MORE PROVERS) */
    return `${tex(/not run/i.test(d.label) ? 'Not run' : d.label)}${ts('ipc-mark', '#5b7bff')}<span class="ipc-count">${esc(d.count)}</span><span class="ipc-plab">${esc(d.label)}</span>`;
  }

  /* the same sheet cut down, for a list and the chart. The lead figure is one size on every small card: the block
     is as wide as its figure needs. */
  const MINI_FIG = 15.5;
  /* the field of every small prover card has one width, so that the names of a column share a left edge: what the widest
     figure of the board needs, 62 px at least ("24,020×"; the body of a 172 px card then holds NOT PASSED YET) */
  const miniNeed = t => Math.ceil(em(t) * MINI_FIG + em('×') * 12 + 1 + 12);                 /* 6 px each side of the figure */
  let miniW = 0;
  function miniWide() {
    if (miniW) return miniW;
    const w = Math.max(62, ...(IP.rungs || []).flatMap(r => r.systems || []).map(s => (val(s.proving_x) == null ? 0 : miniNeed(IP.sig(val(s.proving_x))))));
    if (fontsIn()) miniW = w;
    return w;
  }
  function small(kind, d, size) {
    const plate = size === 'plate';
    let name, chipH = '', open = false, tag = '', label, block = '', dark = false, wide = 62;
    if (kind === 'prover') {
      const st = standing(d), px = val(d.proving_x); name = d.name; open = !st.passed; chipH = chip(st); label = `${d.name}, ${st.word}`;
      wide = miniWide();
      if (px == null) block = `<span class="ipc-mn is-nil">${esc(nil(d.proving_x))}</span>`;
      else { const t = IP.sig(px); wide = Math.max(wide, miniNeed(t)); block = `<span class="ipc-mn">${esc(t)}<small>×</small></span>`; label += `, proving one reply costs ${IP.x(px)} serving it`; }
    }
    else if (kind === 'model') { name = shortModel(d.model); tag = `<span class="ipc-d">${esc(IP.params(d.parameters_total))} parameters</span>`; label = name; }
    else if (kind === 'notrun') { name = d.name; dark = true; label = `${d.name}, not run`; }
    else { name = `${d.count} ${d.label}`; dark = true; label = name; }
    const room = plate ? 106 : kind === 'prover' ? 172 - wide - 16 : dark ? 116 : 150, max = plate ? 17 : 19;
    /* a name too long for one line at 13 px goes on two where the card has the height for it (a plate, a small card with
       nothing under its name): it is never cut there */
    const one = room / em(String(name).toUpperCase()), two = one < 13 && (plate || (!chipH && !tag)) ? fitTwo(name, 15, room, 12) : null;
    const nm = two ? `<span class="ipc-name is-two" style="font-size:${two.size.toFixed(1)}px">${two.html}</span>`
      : `<span class="ipc-name" style="font-size:${Math.max(13, Math.min(max, one)).toFixed(1)}px">${esc(name)}</span>`;
    if (plate) return { label, html: `<span class="ipc-edge${open ? ' is-open' : ''}${dark ? ' is-dark' : ''}"></span><span class="ipc-pb">${nm}${chipH}${tag}</span>` };
    if (kind === 'prover') return { label, html: `<span class="ipc-mf${open ? ' is-open' : ''}"${wide !== 62 ? ` style="width:${wide}px"` : ''}>${block}</span><span class="ipc-mb">${nm}${chipH}</span>` };
    if (kind === 'model') return { label, html: `<span class="ipc-mf is-model"></span><span class="ipc-mb">${nm}${tag}</span>` };
    return { label, html: `${dark ? `<span class="ipc-mf is-dark">${ts('ipc-mmark', '#5b7bff')}</span>` : ''}<span class="ipc-mb">${nm}${chipH}${tag}</span>` };
  }

  const FACES = {
    prover: [proverFront, proverBack], model: [modelFront, modelBack], notrun: [notrunFront, notrunBack], pile: [pileFront, null],
  };
  function label(kind, d, side) {
    if (kind === 'prover') { const st = standing(d), r = rungOf(d), px = val(d.proving_x), tx = val(d.total_x), why = noBase(r), miss = o => `${nil(o)}${why ? ', ' + why : ''}`;
      return side === 'back' ? `${d.name}, the other side. ${tx == null ? `Writing a reply this prover's way, then proving it, against serving it: ${miss(d.total_x)}` : `Writing a reply this prover's way, then proving it, costs ${IP.x(tx)} serving it`}. Our checks: ${st.detail}.`
        : `${d.name} on ${r ? shortModel(r.model) : d.rung}. ${st.word}, ${st.detail}${st.rank ? (st.rank.n == null ? ', not ranked' : `, ${st.rank.word} of ${st.rank.of} passed on this model`) : ''}. ${px == null ? `Proving one reply against serving it: ${miss(d.proving_x)}` : `Proving one reply costs ${IP.x(px)} serving it`}.`; }
    if (kind === 'model') return `${shortModel(d.model)}, ${IP.params(d.parameters_total)} parameters`;
    if (kind === 'notrun') return side === 'back' ? `${d.name}, not run: ${d.reason}` : `${d.name}, not run`;
    return `${d.count} ${d.label}`;
  }

  /* ---------- the object ---------- */
  const lights = '<span class="ipc-shade"></span><span class="ipc-dim"></span><span class="ipc-glint"></span>';
  const slabs = [-.5, 0, .5].map(z => `<span class="ipc-slab" style="--z:${z}"></span>`).join('');
  function build(el) {
    const { kind, data, size } = el._ipc;
    if (kind === 'prover' || kind === 'model') el.style.setProperty('--m', ink(kind === 'model' ? data : rungOf(data)));
    if (size === 'mini' || size === 'plate') {
      const s = small(kind, data, size);
      /* a small card is flat ink: no light layer on it */
      el.innerHTML = `<span class="ipc-tilt"><span class="ipc-heave"><span class="ipc-turn"><span class="ipc-face ipc-front"><span class="ipc-print">${s.html}</span></span></span></span></span>`;
      el.setAttribute('aria-label', s.label); return;
    }
    const [front, back] = FACES[kind];
    const under = kind === 'pile' ? [[-2.4, 1.8, 1.7], [1.9, 1.3, 1], [-1, .6, .5]].map(([a, x, y]) => `<span class="ipc-under" style="transform:translate(calc(var(--u)*${x}),calc(var(--u)*${y})) rotate(${a}deg)"></span>`).join('') : '';
    el.innerHTML = `${under}<span class="ipc-tilt"><span class="ipc-heave"><span class="ipc-turn">${back ? slabs : ''}
      <span class="ipc-face ipc-front"><span class="ipc-print">${front(data, size)}</span>${lights}</span>
      ${back ? `<span class="ipc-face ipc-back"><span class="ipc-print">${back(data, size)}</span>${lights}</span>` : ''}</span></span></span>`;
    sync(el);
    if (el._mark) mark(el, el._mark);
  }
  function sync(el) {
    const { kind, data } = el._ipc, side = el.dataset.side;
    el.setAttribute('aria-label', label(kind, data, side));
    const f = el.querySelector('.ipc-front'), b = el.querySelector('.ipc-back');
    if (f) f.setAttribute('aria-hidden', side === 'back' ? 'true' : 'false');
    if (b) b.setAttribute('aria-hidden', side === 'back' ? 'false' : 'true');
  }

  /* ---------- the answer to a pointer: one loop for every card that is being answered. A card on the table leans
     2 degrees at most and comes up 6 px; a card in hand does not lean (it is being read): it comes up 4 px. No shadow:
     the hard cut edge of the stock grounds the card. Everything settles in under 300 ms. The light is half what the lamp gives on a turn, and it falls
     on stock and ink only: black type stays black (card.css). ---------- */
  const live = new Set(); let raf = 0;
  const POSE = ['rx', 'ry', 'z', 'gx', 'gy', 'gl', 'lie'];
  function state(el) {
    if (el._st) return el._st;
    const lie = el._ipc.lie;
    return (el._st = { el, hot: false, c: { rx: 0, ry: 0, z: 0, gx: 0, gy: 0, gl: 0, lie }, t: { rx: 0, ry: 0, z: 0, gx: 0, gy: 0, gl: 0, lie } });
  }
  function paint(st) {
    const el = st.el, c = st.c, tilt = el.firstElementChild && el.querySelector('.ipc-tilt'); if (!tilt) return;
    const u = el.offsetWidth / 100, flat = el._ipc.size === 'mini' || el._ipc.size === 'plate';
    /* z is the lift, in px */
    tilt.style.transform = flat ? `translate3d(0,${(-c.z * .5).toFixed(2)}px,0)`
      : `translate3d(0,${(-c.z * .5).toFixed(2)}px,${c.z.toFixed(2)}px) rotate(${c.lie.toFixed(3)}deg) rotateX(${c.rx.toFixed(3)}deg) rotateY(${c.ry.toFixed(3)}deg)`;
    if (flat) return;
    /* the cut edge of the stock shows on the side that is nearer the reader */
    const base = Math.max(1.5, u * .62);
    el.style.setProperty('--lx', (-c.ry * .085 * u).toFixed(2) + 'px'); el.style.setProperty('--ly', (base + c.rx * .085 * u).toFixed(2) + 'px');
    const back = el.dataset.side === 'back', lit = c.gl > .004;
    el.classList.toggle('is-lit', st.hot || lit);
    /* off the table (lifted or leaning): the card is seen in perspective. At rest it is flat on the page, so its rules
       and type fall on whole pixels (card.css) */
    el.classList.toggle('is-raised', c.z > .01 || Math.abs(c.rx) > .001 || Math.abs(c.ry) > .001);
    /* the band's own light, under its type (card.css .ipc-field:before) */
    if (lit) { el.style.setProperty('--gl', c.gl.toFixed(3)); el.style.setProperty('--gx', (c.gx * (back ? -1 : 1)).toFixed(3)); el.style.setProperty('--gy', c.gy.toFixed(3)); } else if (el.style.getPropertyValue('--gl')) { el.style.removeProperty('--gl'); el.style.removeProperty('--gx'); el.style.removeProperty('--gy'); }
    for (const face of el.querySelectorAll('.ipc-face')) {
      const isBack = face.classList.contains('ipc-back'), mir = isBack ? -1 : 1, on = isBack === back ? c.gl : 0;
      const S = face.querySelector('.ipc-shade'), G = face.querySelector('.ipc-glint');
      /* at rest the lights carry no transform: they are paint on the face, not layers */
      if (S) { S.style.opacity = on > .004 ? (.14 + on * .7).toFixed(3) : ''; S.style.transform = on > .004 ? `translate3d(${((c.gx * mir * 15 + 13) * on).toFixed(2)}%,${((c.gy * 15 + 15) * on).toFixed(2)}%,0)` : ''; }
      if (G) { G.style.opacity = on.toFixed(3); G.style.transform = lit ? `translate3d(${((c.gx * mir * .8 + c.gy * .34) * 10.5).toFixed(2)}%,0,0)` : ''; }
    }
  }
  function tick() {
    for (const st of [...live]) {
      let moving = false;
      for (const k of POSE) { const d = st.t[k] - st.c[k]; if (Math.abs(d) > .004) { st.c[k] += d * .3; moving = true; } else st.c[k] = st.t[k]; }
      paint(st);
      if (!moving && !st.hot) live.delete(st);
    }
    raf = live.size ? requestAnimationFrame(tick) : 0;
  }
  const wake = st => { live.add(st); if (!raf) raf = requestAnimationFrame(tick); };
  function rest(st) { st.hot = false; Object.assign(st.t, { rx: 0, ry: 0, z: 0, gl: 0, lie: st.el._ipc.lie }); wake(st); }
  const LEAN = { table: 2 }, LIFT = { hand: 4, table: 6, mini: 4, plate: 4 }, GLOSS = .5;
  /* where the pointer last was, for every card (one listener for the page) */
  let ptr = null;
  document.addEventListener('pointermove', e => { if (e.pointerType !== 'touch') ptr = { x: e.clientX, y: e.clientY }; }, { capture: true, passive: true });
  function listen(el) {
    const amp = () => LEAN[el._ipc.size] || 0, lift = () => LIFT[el._ipc.size] || 4;
    el.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch' || calm()) return;
      const st = state(el), b = el.getBoundingClientRect(), px = (e.clientX - b.left) / b.width - .5, py = (e.clientY - b.top) / b.height - .5;
      st.hot = true; Object.assign(st.t, { ry: px * 2 * amp(), rx: -py * 2 * amp() * .8, z: e.buttons ? 1 : lift(), gx: px * 2, gy: py * 2, gl: GLOSS, lie: 0 }); wake(st);
    });
    el.addEventListener('pointerleave', () => { if (el._st && !el.matches(':focus-visible')) rest(el._st); else if (el._st) focusPose(el); });
    /* which part the pointer is on: a view can answer (a prover's page lights the section that holds it) */
    /* A part is told only once the pointer has really moved over the card: a card that lands under a resting pointer,
       or is drawn under it, tells nothing. el._at is where the pointer was when the card was made, stopped flying or was
       left; the first move away from there counts. */
    let over = null, moved = false;
    const tell = p => { if (p === over) return; over = p; el.dispatchEvent(new CustomEvent('ipc:part', { bubbles: true, detail: { part: p, side: el.dataset.side, card: el } })); };
    const partAt = e => { const n = e.target.closest && e.target.closest('[data-part]'); return n ? n.dataset.part : null; };
    el._at = ptr && { x: ptr.x, y: ptr.y }; el._unmoved = () => { moved = false; el._at = ptr && { x: ptr.x, y: ptr.y }; tell(null); };
    el.addEventListener('pointermove', e => {
      if (!moved) { if (el._fly) return; if (!el._at) { el._at = { x: e.clientX, y: e.clientY }; return; } if (e.clientX === el._at.x && e.clientY === el._at.y) return; moved = true; }
      tell(partAt(e));
    });
    el.addEventListener('pointerover', e => { if (moved) tell(partAt(e)); });
    el.addEventListener('pointerleave', () => el._unmoved());
    el.addEventListener('pointerdown', () => { if (el._st && !calm()) { el._st.t.z = 1; wake(el._st); } });
    el.addEventListener('pointerup', () => { if (el._st && el._st.hot) { el._st.t.z = lift(); wake(el._st); } });
    el.addEventListener('focus', () => { if (el.matches(':focus-visible')) focusPose(el); });
    el.addEventListener('blur', () => { if (el._st) rest(el._st); });
  }
  /* keyboard focus: the card comes up, square, and no light crosses it: the ring says where the keys are */
  function focusPose(el) {
    if (calm()) return; const st = state(el);
    st.hot = false; Object.assign(st.t, { rx: 0, ry: 0, z: LIFT[el._ipc.size] || 4, gl: 0, lie: 0 }); wake(st);
  }

  /* ---------- the contract ---------- */
  function create(kind, data, opts) {
    opts = Object.assign({ size: 'table', side: 'front', live: true }, opts || {});
    const el = document.createElement('button'); el.type = 'button';
    el.className = `ipc ipc-${kind}`; el.dataset.size = opts.size; el.dataset.side = kind === 'pile' ? 'front' : opts.side; el.dataset.kind = kind;
    if (data && data.id) el.dataset.id = data.id;
    /* opts.lie: true lays a table card a little off square, by a fixed angle of its own. Off by default: turned type is soft. */
    const seed = [...String((data && (data.id || data.name || data.label)) || kind)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 997, 7);
    const lie = opts.lie === true && opts.size === 'table' && kind !== 'pile' ? [-.5, -.34, -.18, .18, .34, .5][seed % 6] : 0;
    el._ipc = { kind, data, size: opts.size, live: !!opts.live, lie };
    if (fontsIn()) el._fitted = 1; else fontsReady.then(() => refit(el));
    build(el);
    /* a card that has just flown under the pointer does not take the second click of a double click (keys stay live) */
    el.addEventListener('click', e => { if (el.dataset.landing && e.detail > 0) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
    if (opts.live) { listen(el); if (lie) paint(state(el)); } else el.tabIndex = -1;
    return el;
  }

  /* the turn, in 420 ms: the card comes off the table, and each side is as bright as it faces the lamp. Nothing runs after it.
     The turn is one number, --turn (0 the front, 1 the back), registered so that it can be moved: card.css turns the card
     by it and dims each face by the same number, so a turn stopped half way and sent back dims exactly as far as it
     went. A second gesture during a turn turns the card round from where it is; nothing starts again from zero. */
  let TURNS = false;
  try { CSS.registerProperty({ name: '--turn', syntax: '<number>', inherits: true, initialValue: '0' }); TURNS = true; document.documentElement.classList.add('ipc-turns'); } catch (e) { /* not supported: the turn of card.css without the number, the dim on its own clock (below) */ }
  function flip(el, side) {
    if (!el.querySelector('.ipc-back')) return el;
    const cur = el.dataset.side; side = side || (cur === 'back' ? 'front' : 'back'); if (side === cur) return el;
    const turn = el.querySelector('.ipc-turn'), heave = el.querySelector('.ipc-heave');
    if (TURNS && !calm()) getComputedStyle(turn).getPropertyValue('--turn');          /* where the turn is now: it leaves from there */
    el.dataset.side = side; sync(el);
    if (el._mark && sideOf(el, el._mark) !== side) mark(el, null);
    if (el._st) paint(el._st);
    if (calm()) return el;
    const u = el.offsetWidth / 100, D = 420, ease = 'cubic-bezier(.3,.6,.3,1)', TURN = 'cubic-bezier(.42,.02,.18,1.16)';   /* as .ipc-turn in card.css */
    const lift = () => heave.animate([{ transform: 'translateZ(0) rotateX(0)' }, { transform: `translateZ(${11 * u}px) rotateX(${side === 'back' ? 5 : -5}deg)`, offset: .4 }, { transform: `translateZ(${-.4 * u}px) rotateX(0)`, offset: .88 }, { transform: 'translateZ(0) rotateX(0)' }], { duration: D, easing: ease });
    if (TURNS) {
      el.classList.add('is-turning');
      /* the lift: a turn sent back while it runs takes the lift back down the way it came */
      /* the side turned away is back in sight for the turn (card.css .is-turning) and leaves when the turn and its lift are over */
      const running = () => turn.getAnimations().some(a => a.transitionProperty === '--turn' && a.playState === 'running');
      const settle = () => { if (!running() && !el._heave) el.classList.remove('is-turning'); };
      const up = el._heave;
      if (up && up.playState === 'running') up.reverse();
      else { const an = el._heave = lift(), end = () => { if (el._heave === an) { el._heave = null; settle(); } }; an.onfinish = end; an.oncancel = end; }
      if (turn._ipcEnd) { turn.removeEventListener('transitionend', turn._ipcEnd); turn.removeEventListener('transitioncancel', turn._ipcEnd); }
      turn._ipcEnd = e => { if (e.target === turn && e.propertyName === '--turn') settle(); }; turn.addEventListener('transitionend', turn._ipcEnd); turn.addEventListener('transitioncancel', turn._ipcEnd);
      /* a card that is not drawn (out of the page, display:none) does not turn: nothing will end, so nothing is waited for */
      getComputedStyle(turn).getPropertyValue('--turn');
      if (!running()) { if (el._heave) el._heave.cancel(); el.classList.remove('is-turning'); }
      return el;
    }
    (el._turn || []).forEach(a => a.cancel());
    const an = el._turn = [];
    el.classList.add('is-turning');
    an.push(lift());
    /* a face is as bright as it faces the lamp: the dim follows the turn's own timing, and is full when the card is edge on */
    const K = .64, dim = [[0, 0], [.15, .11], [.3, .41], [.42, .76], [.5, 1], [.58, .76], [.7, .41], [.85, .11], [1, 0]].map(([offset, v]) => ({ offset, opacity: v * K }));
    el.querySelectorAll('.ipc-dim').forEach(d => an.push(d.animate(dim, { duration: D, easing: TURN })));
    const last = an[0], over = () => { if (el._turn === an) el.classList.remove('is-turning'); };
    last.onfinish = over; last.oncancel = over;
    return el;
  }

  /* a figure that changes rolls to its new value, column by column, the short way round */
  function rollNode(node, from, to, i0) {
    if (from === to) return;
    const token = node._roll = (node._roll || 0) + 1;
    node.classList.add('is-rolling'); node.innerHTML = chars(to);
    const cols = [...node.children], pad = Math.max(0, to.length - from.length), src = ' '.repeat(pad) + from;
    let pending = 0;
    const done = () => { if (--pending <= 0 && node._roll === token && node.isConnected) { node.classList.remove('is-rolling'); node.textContent = to; } };
    cols.forEach((col, i) => {
      const a = src[src.length - to.length + i] || ' ', b = to[i]; if (a === b) return;
      let seq = [a];
      if (/\d/.test(a) && /\d/.test(b)) { const up = (+b - +a + 10) % 10, dn = (+a - +b + 10) % 10, step = up <= dn ? 1 : 9; let d = +a; while (d !== +b) { d = (d + step) % 10; seq.push(String(d)); } }
      else seq.push(b);
      col.classList.add('is-roll');
      col.innerHTML = `<span class="ipc-cz">${esc(b)}</span><span class="ipc-cs">${seq.map(c => `<i>${c === ' ' ? '&nbsp;' : esc(c)}</i>`).join('')}</span>`;
      pending++;
      const an = col.lastChild.animate([{ transform: 'translateY(0)' }, { transform: `translateY(-${seq.length - 1}em)` }],
        { duration: 300 + seq.length * 24, delay: (i0 || 0) + (cols.length - 1 - i) * 28, easing: 'cubic-bezier(.2,.85,.25,1.06)', fill: 'both' });
      an.onfinish = done; an.oncancel = done;
    });
    if (!pending) { node.classList.remove('is-rolling'); node.textContent = to; }
  }
  function update(el, data) {
    const old = {}, txt = {}, side = n => (n.closest('.ipc-back') ? 'b:' : 'f:');
    el.querySelectorAll('[data-roll]').forEach(n => { old[side(n) + n.dataset.roll] = n.dataset.t; });
    el.querySelectorAll('[data-k]').forEach(n => { txt[side(n) + n.dataset.k] = n.textContent; });
    el._ipc.data = data; if (data && data.id) el.dataset.id = data.id;
    const { kind, size } = el._ipc;
    if (size === 'mini' || size === 'plate') { build(el); return el; }
    const was = el.style.getPropertyValue('--m'), now = kind === 'prover' || kind === 'model' ? ink(kind === 'model' ? data : rungOf(data)) : was;
    if (now) el.style.setProperty('--m', now);
    const [front, back] = FACES[kind];
    el.querySelector('.ipc-front .ipc-print').innerHTML = front(data, size);
    if (back) el.querySelector('.ipc-back .ipc-print').innerHTML = back(data, size);
    sync(el);
    if (el._mark) mark(el, el._mark);
    if (calm()) return el;
    /* another model: the ink changes through the old one, it does not jump */
    if (was && now && was !== now) { try { if (el._inkAn) el._inkAn.cancel(); el._inkAn = el.animate([{ '--m': was }, { '--m': now }], { duration: 320, easing: 'ease-out' }); } catch (e) { /* the ink changes at once */ } }
    el.querySelectorAll('[data-roll]').forEach(n => { const k = side(n) + n.dataset.roll; if (old[k] != null) rollNode(n, old[k], n.dataset.t, 0); });
    el.querySelectorAll('[data-k]').forEach(n => { const k = side(n) + n.dataset.k; if (txt[k] !== n.textContent) n.animate([{ opacity: 0, transform: 'translateY(.3em)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' }); });
    return el;
  }

  /* the element is already at its new place: it travels there from fromRect. It comes up and goes down square: no lean
     (a lean would report nothing). opts.guard: until 150 ms after it has landed the card takes no pointer click. */
  function flight(el, from, opts) {
    opts = opts || {};
    if (el._fly) { el._fly.cancel(); el._fly = null; el.classList.remove('is-flying'); }
    if (!from || calm() || (opts.entrance && still())) return null;
    const to = el.getBoundingClientRect(); if (!to.width) return null;
    const dx = from.left + from.width / 2 - (to.left + to.width / 2), dy = from.top + from.height / 2 - (to.top + to.height / 2), s = from.width / to.width;
    const dist = Math.hypot(dx, dy); if (dist < 1 && Math.abs(s - 1) < .01) return null;
    const dur = opts.duration || Math.round(Math.min(opts.max || 380, 220 + dist * .16)), u = to.width / 100;
    if (el._unmoved) el._unmoved();                           /* a part is told again only after the pointer moves on the landed card */
    const z = el.style.zIndex; el.style.zIndex = Math.max(40, Math.min(50, opts.z || 40));           /* a card in flight: 40 to 50, under the bar */
    el.classList.add('is-flying');
    const fly = el._fly = el.animate([{ transform: `translate(${dx}px,${dy}px) scale(${s})` }, { transform: 'none' }],
      { duration: dur, delay: opts.delay || 0, easing: 'cubic-bezier(.22,.82,.24,1)', fill: 'backwards' });
    const heave = el.querySelector('.ipc-heave'), up = Math.min(15, 4 + dist / 40) * u;
    if (heave) heave.animate([{ transform: 'translateZ(0)' }, { transform: `translateZ(${up}px)`, offset: .4 }, { transform: `translateZ(${-.5 * u}px)`, offset: .9 }, { transform: 'translateZ(0)' }],
      { duration: dur, delay: opts.delay || 0, easing: 'ease-out' });
    if (opts.guard) { el.dataset.landing = '1'; clearTimeout(el._landT); }
    const done = () => { if (el._fly === fly) { el._fly = null; el.style.zIndex = z; el.classList.remove('is-flying'); if (el._unmoved) el._unmoved(); } if (opts.guard) { clearTimeout(el._landT); el._landT = setTimeout(() => { delete el.dataset.landing; }, 150); } };
    fly.onfinish = done; fly.oncancel = done;
    return fly;
  }

  /* beside the contract: a hand dealt from one place, and a hand that changes order */
  /* each flight 300 ms at most, the whole hand down within 500 ms of the gesture, whatever the caller asks */
  function deal(els, from, opts) {
    opts = opts || {}; if (still()) return els.map(() => null);
    const step = Math.min(opts.stagger == null ? 46 : opts.stagger, 200 / Math.max(1, els.length));
    return els.map((el, i) => flight(el, typeof from === 'function' ? from(el, i) : from, { delay: i * step, z: 40 + i, duration: opts.duration ? Math.min(300, opts.duration) : 0, max: 300 }));
  }
  function reorder(parent, els, opts) {
    const first = new Map(els.map(el => [el, el.getBoundingClientRect()]));
    els.forEach(el => { if (el._fly) { el._fly.cancel(); el._fly = null; } });
    els.forEach(el => parent.appendChild(el));
    return els.map((el, i) => flight(el, first.get(el), { delay: i * ((opts && opts.stagger) || 0), z: 40 + els.length - i }));
  }

  /* names and numerals are set to fit with the real face once it has loaded */
  const refit = el => { if (el._ipc && !el._fitted && fontsIn()) { el._fitted = 1; build(el); if (el._st) paint(el._st); } };
  /* Card.fonts: the two faces of the site, really loaded (the display face for the fit of a card, the mono for the frame) */
  const fontsReady = document.fonts && document.fonts.load ? Promise.all([...[900, 800, 700, 600].map(w => document.fonts.load(`${w} 20px "Big Shoulders Display"`)), ...[400, 500].map(w => document.fonts.load(`${w} semi-condensed 13px "Martian Mono"`))]).catch(() => {}) : Promise.resolve();
  fontsReady.then(() => { fontsOk = !document.fonts || !document.fonts.check || document.fonts.check('900 20px "Big Shoulders Display"'); document.querySelectorAll('.ipc').forEach(refit); });

  /* beside the contract: the same element at another size (a card picked up from the table) */
  function size(el, sz) { el.dataset.size = sz; el._ipc.size = sz; el._ipc.lie = 0; if (el._st) { el._st.t.lie = 0; el._st.c.lie = 0; } el.style.removeProperty('--lx'); el.style.removeProperty('--ly'); build(el); if (el._st) paint(el._st); return el; }

  /* ---------- the parts of a prover's print, by name: name, standing, model, position, proving, replies-per-proof,
     proof-size, verify-time, fidelity, criteria, criterion:<id>, imprint (front); total, one-time, checks, check:<id>, pin (back) ---------- */
  const faceUp = el => el.querySelector(el.dataset.side === 'back' ? '.ipc-back' : '.ipc-front');
  const kin = (a, b) => a === b || a.contains(b) || b.contains(a);
  function part(el, name, anySide) {
    const sel = `[data-part="${String(name).replace(/"/g, '')}"]`, up = faceUp(el);
    return (up && up.querySelector(sel)) || (anySide ? el.querySelector(sel) : null);
  }
  const sideOf = (el, name) => { const n = part(el, name, true); return n ? (n.closest('.ipc-back') ? 'back' : 'front') : null; };
  /* where a part is on its sheet, in px of the sheet as laid out (a card that is flying or leaning measures the same) */
  function boxIn(node, root) { let x = 0, y = 0, n = node; while (n && n !== root) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; } return n === root ? { x, y, w: node.offsetWidth, h: node.offsetHeight } : null; }
  /* point at a part. A card has two inks, black at full strength or not printed: nothing on it is washed out. The part
     meant gets corner brackets and a rule in the model's ink at its left (black where the part lies on the ink). The
     brackets slide from one part to the next. Card.mark(el, null) lets go. */
  function mark(el, name, opts) {
    const off = () => { el.classList.remove('has-mark'); el._mark = null; el.querySelectorAll('.ipc-key').forEach(k => k.remove()); return null; };
    el.querySelectorAll('.is-marked').forEach(n => n.classList.remove('is-marked'));
    if (!name) return off();
    const side = sideOf(el, name); if (!side) return off();
    if (side !== el.dataset.side) { if (opts && opts.turn) flip(el, side); else return off(); }
    const target = part(el, name), print = target && target.closest('.ipc-print'); if (!print) return off();
    el._mark = name; el.classList.add('has-mark'); target.classList.add('is-marked');
    el.querySelectorAll('.ipc-key').forEach(k => { if (k.parentElement !== print) k.remove(); });
    const b = boxIn(target, print), u = print.offsetWidth / 100;
    if (!b || !u || !b.w) return target;                              /* not laid out yet: the mark is drawn when the card is built again */
    /* out into the margin by a little; a part that runs edge to edge (the band) is bracketed just inside its edges */
    const bleed = b.w >= print.offsetWidth - 1, padX = bleed ? -1.5 * u : Math.min(2.2 * u, b.x - 1.2 * u), padY = bleed ? -1.5 * u : target.classList.contains('ipc-cr') ? 0 : .9 * u;
    const x = (b.x - padX) / u, y = (b.y - padY) / u, w = (b.w + 2 * padX) / u, h = (b.h + 2 * padY) / u;
    let key = print.querySelector(':scope > .ipc-key'); const fresh = !key;
    if (fresh) { key = document.createElement('span'); key.className = 'ipc-key'; key.setAttribute('aria-hidden', 'true'); print.append(key); }
    key.classList.toggle('is-on-ink', !!target.closest('.ipc-field:not(.is-open)') || el._ipc.kind === 'model');
    const quiet = fresh || still();                                    /* a screen put back, a window that changes size: no slide */
    if (quiet || calm()) key.style.transition = 'none';
    key.style.width = `calc(var(--u)*${w.toFixed(2)})`; key.style.height = `calc(var(--u)*${h.toFixed(2)})`;
    key.style.transform = `translate(calc(var(--u)*${x.toFixed(2)}),calc(var(--u)*${y.toFixed(2)}))`;
    if (quiet) { void key.offsetWidth; if (!calm()) key.style.transition = ''; }
    if (fresh && !calm() && !still()) key.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120, easing: 'ease-out' });
    return target;
  }
  /* the place of a mark is written in the card's unit, which follows the window at once: the mark goes with it, it does not slide */
  let keyT = 0;
  addEventListener('resize', () => {
    const keys = document.querySelectorAll('.ipc-key'); if (!keys.length) return;
    keys.forEach(k => { k.style.transition = 'none'; }); cancelAnimationFrame(keyT);
    keyT = requestAnimationFrame(() => { keyT = requestAnimationFrame(() => { if (!calm()) document.querySelectorAll('.ipc-key').forEach(k => { k.style.transition = ''; }); }); });
  });
  /* print only some parts (Learn lays the figures one by one); a part that arrives is wiped in. Card.show(el, null) prints all. */
  function show(el, names) {
    const keep = names == null ? null : new Set(names);
    el.querySelectorAll('[data-part]').forEach(n => {
      const on = !keep || keep.has(n.dataset.part) || [...keep].some(k => { const t = n.querySelector(`[data-part="${k}"]`); return !!t; });
      const was = n.classList.contains('is-unprinted'); n.classList.toggle('is-unprinted', !on);
      if (was && on && !calm()) n.animate([{ clipPath: 'inset(0 100% 0 0)', opacity: 1 }, { clipPath: 'inset(0 0 0 0)', opacity: 1 }], { duration: 300, easing: 'cubic-bezier(.3,.6,.3,1)' });
    });
    return el;
  }

  window.Card = { create, flip, update, flight, sizes: SIZES, ratio: RATIO, deal, reorder, size, ink, standing, fmt, inks: INKS, part, sideOf, mark, show, reading, copies, nth, fonts: fontsReady };
})();
