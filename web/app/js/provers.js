/* provers.js: the home and what is laid on the table. Five views of the place "Provers":
     #/                        by model: each model's hand of cards            ?order=size|verify   ?open=<model>
     #/axes/<x>/<y>            the same provers as marks on two measures       x: size proving proof verify fidelity; y: all but size
     #/side/<a>/<b>            two cards and a ledger between                  '-' or nothing leaves a place to be picked; ?back=1
     #/not-run[/<reason>]      the systems not run, by reason                  ?s=<system> draws its card
     #/m/<model>               a model's card and its serving figures
   Every figure is read or computed from IP (the board) through App.board; the sentences marked "site" are the site's own. */
(function () {
  'use strict';
  const { esc, el } = App, IP = window.IP, Card = window.Card, V = window.VIEW || {};
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const val = o => (o && typeof o === 'object' && 'v' in o) ? o.v : o;
  const short = m => String(m).split(' ').slice(0, 3).join(' ');
  const clamp = (a, x, b) => Math.max(a, Math.min(b, x));
  const phone = () => App.is('phone');
  const H = (path, q) => { const s = new URLSearchParams(Object.entries(q || {}).filter(([, v]) => v != null && v !== '' && v !== false)).toString(); return '#/' + path + (s ? '?' + s : ''); };
  const fam = from => !!from && ['', 'axes', 'side', 'not-run', 'm', 'p'].includes(from.path[0] || '');

  /* ---------- the site's own words (web/index.html, web/checks.html "Order" and "Systems not run", web/flashprove.html "Fidelity").
     "Level 1" is printed as "the ladder" at display; the stored text is the site's. ---------- */
  const SITE = {
    h1: 'Proved inference, by model size',
    /* web/learn.html: the site's own opening, whole, as the Learn hub prints it (VIEW.learn.lead) */
    lede: (V.learn && V.learn.lead) || 'Suppose an AI provider sends back a reply to your prompt. A proof of inference lets anyone check, without seeing the model\'s weights, that the reply really came from a model committed in advance.',
    models: 'Systems are never ranked across models.',
    notRun: 'Systems without a row on the ladder are listed below with a single reason: the first criterion below that applies in their documentation, checked in order. Each entry cites and links the specific fact behind its classification.',
    reasons: [
      ['another kind of check', 'Does not produce a cryptographic proof of inference; instead uses hardware attestation, re-execution, a dispute game, or an activation fingerprint.'],
      ['a different statement', 'Proves a different claim from Level 1\'s requirement that the reply is the committed model\'s greedy output for a prompt given to the verifier.'],
      ['no public verifier', 'No public repository to pin, or no standalone public program that verifies a stored proof against an externally supplied commitment (including provers and verifiers that only run together, or verifiers that read the commitment from inside the proof file).'],
      ['licence', 'No licence file at the repository root, or a licence granting no use rights. Licences permitting internal testing and evaluation cover our own runs, though they do not permit redistributing the software.'],
      ['no configuration at the request', 'No documented configuration proves a reply to Level 1\'s request on any Level 1 model.'],
    ],
  };
  const ladder = t => App.words(t);
  /* on this page a system is a card, not a row: the first clause of the site's sentence, cut at its colon (the rest is the
     lede of the chapter of Rules the link under it opens) */
  const notRunLede = () => SITE.notRun.split(':')[0].replace('without a row on the ladder', 'without a card') + '.';

  /* ---------- small pieces ---------- */
  const fig = (text, cls) => App.fig(text, cls);
  const nilFig = (word, cls) => `<span class="fig is-nil${cls ? ' ' + cls : ''}"><b>${esc(word || 'not measured')}</b></span>`;
  /* the chevron of a picker is this file's; the turn, the arrows and the way out are the frame's (App.icon) */
  const ICON = { chev: '<svg class="provers-chev" viewBox="0 0 14 9" aria-hidden="true"><path d="M1.2 1.4 7 7.2l5.8-5.8" fill="none" stroke="currentColor" stroke-width="2"/></svg>' };
  /* the three layouts of the table, one control, always in the same place */
  let lastAxes = 'axes/size/proving';
  const sidePath = (a, b) => 'side' + (a || b ? '/' + (a || '-') : '') + (b ? '/' + b : '');
  const sideHref = () => H('side');
  function top(at, title, under, from) {
    const here = fam(from) && ['', 'axes', 'side'].includes(from.path[0] || '');           /* the reader came by this control: the focus stays on it */
    const b = (k, name, href) => `<a class="btn" href="${esc(href)}" data-seg="${k}"${k === at ? ' aria-current="page"' + (here ? ' data-autofocus' : '') : ''}>${name}</a>`;
    return `<header class="provers-top"><div class="provers-ttl">${title.replace('<h1 ', `<h1 tabindex="-1" ${here ? '' : 'data-autofocus '}`)}${under || ''}</div>
      <div class="provers-ctl"><nav class="seg provers-seg" aria-label="The table, laid three ways">${b('home', 'By model', H(''))}${b('axes', 'On two axes', H(lastAxes))}${b('side', 'Side by side', sideHref())}</nav></div></header>`;
  }
  const modelBand = (r, key) => `<a class="provers-band inkband" href="${H('m/' + r.id)}"${key ? ` data-key="model:${esc(r.id)}"` : ''}>${esc(short(r.model))}</a>`;

  /* a picker: a button that opens a list of options. Arrows, Enter, Esc; the button keeps the focus. */
  let pickN = 0;
  function picker(btn, getOptions, onPick, opts) {
    opts = opts || {}; let list = null, items = [], at = -1, off = null; const uid = 'provers-pk' + (++pickN);
    btn.setAttribute('aria-haspopup', 'listbox'); btn.setAttribute('aria-expanded', 'false');
    const setAt = i => { at = i; items.forEach((it, k) => { it.node.classList.toggle('is-on', k === i); it.node.setAttribute('aria-selected', k === i ? 'true' : 'false'); }); if (i >= 0) { btn.setAttribute('aria-activedescendant', items[i].node.id); items[i].node.scrollIntoView({ block: 'nearest' }); } else btn.removeAttribute('aria-activedescendant'); };
    const away = e => { if (list && !list.contains(e.target) && !btn.contains(e.target)) close(); };
    function close() { if (!list) return; list.remove(); list = null; items = []; btn.setAttribute('aria-expanded', 'false'); btn.removeAttribute('aria-activedescendant'); document.removeEventListener('pointerdown', away, true); if (off) { off(); off = null; } }
    function open() {
      if (list) return;
      list = el(`<div class="provers-list scroll${opts.cards ? ' is-cards' : ''}${opts.up ? ' is-up' : ''}" role="listbox" id="${uid}" aria-label="${esc(opts.label || btn.textContent.trim())}"></div>`);
      let box = list, n = 0;
      getOptions().forEach(o => {
        if (o.group) { list.append(el(`<div class="provers-lg label" role="presentation">${esc(o.group)}</div>`)); box = el('<div class="provers-lo" role="presentation"></div>'); list.append(box); return; }
        const node = el(`<div class="provers-opt" role="option" id="${uid}-${n++}" aria-selected="false"${o.on ? ' aria-current="true"' : ''}></div>`);
        if (o.node) node.append(o.node); else node.innerHTML = `<b>${esc(o.label)}</b>${o.sub ? `<span class="label">${esc(o.sub)}</span>` : ''}`;
        node.addEventListener('click', () => { const id = o.id; close(); onPick(id); });
        node.addEventListener('pointermove', () => { const i = items.findIndex(x => x.node === node); if (i !== at) setAt(i); });
        items.push({ o, node }); box.append(node);
      });
      (opts.host || btn.parentNode).append(list);
      /* the list lies between the two gutters of the page: pulled left when it would pass the right one, never past the left one */
      const b = list.getBoundingClientRect(), g = App.is('phone') ? 16 : 48; let dx = 0;
      if (b.right > innerWidth - g) dx = innerWidth - g - b.right; if (b.left + dx < g) dx = g - b.left;
      if (dx) list.style.left = ((parseFloat(getComputedStyle(list).left) || 0) + dx) + 'px';
      btn.setAttribute('aria-expanded', 'true'); btn.setAttribute('aria-controls', uid);
      setAt(Math.max(0, items.findIndex(x => x.o.on)));
      document.addEventListener('pointerdown', away, true); off = App.onLayout(close);
      if (!App.reduced) list.animate([{ opacity: 0, transform: `translateY(${opts.up ? 6 : -6}px)` }, { opacity: 1, transform: 'none' }], { duration: 140, easing: 'cubic-bezier(.22,.82,.24,1)' });
    }
    btn.addEventListener('click', () => { if (list) close(); else open(); });
    btn.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); if (!list) return open(); setAt((at + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length); }
      else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { if (list) { e.preventDefault(); e.stopPropagation(); setAt((at + (e.key === 'ArrowRight' ? 1 : items.length - 1)) % items.length); } }
      else if (e.key === 'Home' && list) { e.preventDefault(); setAt(0); } else if (e.key === 'End' && list) { e.preventDefault(); setAt(items.length - 1); }
      else if ((e.key === 'Enter' || e.key === ' ') && list) { e.preventDefault(); e.stopPropagation(); const it = items[at]; close(); if (it) onPick(it.o.id); }
      else if (e.key === 'Escape' && list) { e.preventDefault(); e.stopPropagation(); close(); }
      else if (e.key === 'Tab') close();
    });
    btn.addEventListener('blur', () => setTimeout(() => { if (list && !list.contains(document.activeElement)) close(); }, 120));
    return { open, close, get isOpen() { return !!list; } };
  }
  /* the provers as options: small cards under their model */
  /* the models, the one of the prover already laid first: its neighbours on the same model are the ones a reader compares */
  const rungsFirst = id => { const s = id && App.system(id), R = App.board.rungs; return s ? [s.rungRef, ...R.filter(r => r !== s.rungRef)] : R; };
  /* every prover but the one of this side (skip), the model of the other side (lead) first */
  function proverOptions(skip, lead) {
    const out = [];
    rungsFirst(lead || skip).forEach(r => { const list = r.systems.filter(s => s.id !== skip); if (!list.length) return; out.push({ group: short(r.model) });
      list.forEach(s => { const c = Card.create('prover', s, { size: 'mini', live: false }); c.tabIndex = -1; out.push({ id: s.id, node: c }); }); });
    return out;
  }
  const refocus = (root, sel) => { const n = $(sel, root); if (n) { try { n.focus({ preventScroll: true }); } catch (e) { /* gone */ } } };

  /* =====================================================================================================
     by model
     ===================================================================================================== */
  const ORDER = { board: ['Position', null, s => val(s.proving_x), Card.fmt.x], size: ['Proof size', s => val(s.proof_bytes), null, Card.fmt.mb], verify: ['Time to check', s => val(s.verify_s), null, Card.fmt.s] };
  /* the figure a filed card shows on its strip: the one its hand is ordered by (the position is read from the board, its figure is the lead) */
  const leadOf = (s, k) => { const o = ORDER[k] || ORDER.board, v = (o[2] || o[1])(s); return v == null ? null : o[3](v); };
  function sorted(r, k) {
    const f = ORDER[k] && ORDER[k][1]; if (!f) return r.systems.slice();
    return r.systems.map((s, i) => [s, i]).sort((a, b) => { const x = f(a[0]), y = f(b[0]); return ((x == null) - (y == null)) || (x - y) || (a[1] - b[1]); }).map(x => x[0]);
  }
  function home(stage, p, from) {
    const B = App.board, GAP = 16; let cur = p, cw = 280, raised = null;
    const many = B.rungs.some(r => r.systems.length > 1);
    const root = el(`<div class="page provers provers-home">${top('home', `<p class="label provers-eyebrow">Inference Proofs</p><h1 class="h1">${esc(SITE.h1)}</h1>`, `<p class="prose provers-lede">${esc(SITE.lede)}</p>`, from)}<div class="provers-table"></div></div>`);
    stage.append(root);
    const table = $('.provers-table', root), ctl = $('.provers-ctl', root), hands = [];
    if (many) ctl.append(el(`<div class="provers-order"><span class="label" id="provers-ol">Order</span><div class="seg" role="group" aria-labelledby="provers-ol">${Object.keys(ORDER).map(k => `<a class="btn" data-order="${k}" href="#/">${ORDER[k][0]}</a>`).join('')}</div></div>`));
    const q = over => { const o = Object.assign({ order: cur.order, open: cur.open }, over || {}); return H('', { order: o.order === 'board' ? null : o.order, open: o.open }); };
    /* closing a hand: one step back when that is the table in the order shown; else this entry without the hand, so that
       the order the reader chose while it was open stays (Back then never opens it again either) */
    const closeHand = () => { const to = q({ open: null }); if (!App.prev || App.prev === to) App.up(to); else App.go(to, { replace: true }); };
    function controls() { $$('[data-order]', root).forEach(a => { const on = a.dataset.order === cur.order; a.setAttribute('href', q({ order: a.dataset.order })); if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); }); }
    /* another order is the same screen: no step of the history */
    $$('[data-order]', root).forEach(a => a.addEventListener('click', e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); e.stopPropagation(); App.go(a.getAttribute('href'), { replace: true }); }));

    B.rungs.forEach(r => {
      const g = val(r.serving.gpu_s);
      const sec = App.inked(el(`<section class="provers-model" aria-label="${esc(r.model)}">
        <header class="provers-mh"><div class="provers-mn">${modelBand(r, !(from && from.path[0] === 'm'))}<button class="btn provers-all" type="button" hidden>All ${r.systems.length} provers</button></div>
          <dl class="provers-mf"><div><dt class="label">parameters</dt><dd>${fig(IP.params(r.parameters_total))}</dd></div>
          <div><dt class="label">Serving one reply,<br>no proof</dt><dd>${g == null ? nilFig('not measured') : fig(Card.fmt.ms(g))}</dd></div></dl></header>
        <div class="provers-hand"></div></section>`), r);
      const h = { r, sec, row: $('.provers-hand', sec), band: $('.provers-band', sec), all: $('.provers-all', sec), cards: new Map(), pile: null };
      h.all.addEventListener('click', () => { if (cur.open === r.id) closeHand(); else App.go(q({ open: r.id }), { from: h.all }); });
      /* a filed hand: the pointer run down a column draws each card out in turn */
      h.row.addEventListener('pointermove', e => {
        if (!h.row.classList.contains('is-filed') || e.pointerType === 'touch') return;
        const b = h.row.getBoundingClientRect(), list = $$(':scope > .ipc', h.row), rows = +h.row.dataset.rows, peek = +h.row.dataset.peek;
        const col = clamp(0, Math.floor((e.clientX - b.left) / (cw + GAP)), Math.ceil(list.length / rows) - 1), inCol = Math.min(rows, list.length - col * rows);
        raise(list[col * rows + clamp(0, Math.floor((e.clientY - b.top) / peek), inCol - 1)]);
      });
      h.row.addEventListener('pointerleave', () => raise(null));
      hands.push(h); table.append(sec);
    });
    function raise(c) { if (c === raised) return; if (raised) raised.classList.remove('is-up'); raised = c || null; if (raised) raised.classList.add('is-up'); }
    /* the pile of systems not run: the last cell of the last row when there is room, else one band under the table */
    const mkPile = size => { const c = Card.create('pile', { count: B.notRun.length, label: 'systems not run' }, { size }); c.addEventListener('click', () => App.go(H('not-run'), { from: c })); return c; };
    const pile = mkPile('table'), band = mkPile('mini');
    const aside = el('<section class="provers-model provers-aside" aria-label="Systems not run"></section>'); table.append(aside);
    function placePile() {
      const had = aside.contains(document.activeElement), last = hands[hands.length - 1];
      aside.classList.remove('is-band'); delete band.dataset.key; pile.dataset.key = 'pile:not-run'; aside.replaceChildren(pile);
      const alone = phone() || !last || Math.abs(aside.getBoundingClientRect().bottom - last.sec.getBoundingClientRect().bottom) > 2;
      if (alone) { delete pile.dataset.key; band.dataset.key = 'pile:not-run'; aside.classList.add('is-band'); aside.replaceChildren(band); }
      if (had) (alone ? band : pile).focus({ preventScroll: true });
    }

    function measure() {
      /* a phone: one card across; from two cards of 256 px (the narrowest a full card is drawn), two abreast */
      if (phone()) { const W = table.clientWidth, two = Math.floor((W - GAP) / 2); cw = two >= 256 ? two : Math.min(400, W); }
      else { const W = table.clientWidth, fit = n => Math.floor((W - (n - 1) * GAP) / n);
        /* the card grows with the window; it steps down, to 256 px at least, when that keeps the largest hand it can on one row */
        cw = Math.round(clamp(272, W * .22, 340));
        const one = B.rungs.map(r => r.systems.length).filter(n => n > 1 && fit(n) >= 256); if (one.length) cw = Math.min(cw, fit(Math.max(...one))); }
      table.style.setProperty('--card-w', cw + 'px');
    }
    const perRow = () => Math.max(1, Math.floor((table.clientWidth + GAP) / (cw + GAP)));
    function lay(h, how) {
      const before = new Map(); $$(':scope > .ipc', h.row).forEach(c => before.set(c, c.getBoundingClientRect()));
      const pileRect = h.pile && h.pile.isConnected ? h.pile.getBoundingClientRect() : null;
      const list = sorted(h.r, cur.order), n = list.length, per = perRow(), stack = n > 2 * per, open = stack && cur.open === h.r.id;
      const shown = stack && !open ? list.slice(0, Math.max(1, per - 1)) : list;
      const els = shown.map(s => { let c = h.cards.get(s.id); if (!c) { c = App.card(s, { size: 'table' }); h.cards.set(s.id, c); } return c; });
      const had = h.row.contains(document.activeElement) ? document.activeElement : null;
      h.pile = null;
      if (stack && !open) { h.pile = Card.create('pile', { count: n - shown.length, label: 'more provers' }, { size: 'table' }); h.pile.addEventListener('click', () => App.go(q({ open: h.r.id }), { from: h.pile })); }
      h.row.classList.toggle('is-filed', open);
      /* a hand of two rows is never four and one: its rows are even (three and two) */
      const lines = Math.ceil(shown.length / per); h.row.style.maxWidth = !stack && lines > 1 ? (Math.ceil(n / lines) * (cw + GAP) - GAP) + 'px' : '';
      /* a filed card shows its strip: its standing, and the figure the hand is ordered by where the standing needs no more words */
      els.forEach((c, i) => { const s = shown[i], rows = open ? Math.ceil(n / Math.min(per, n)) : 0, whole = !open || i % rows === rows - 1 || i === n - 1, lead = whole || !s.passed ? null : leadOf(s, cur.order);
        if (lead) c.dataset.lead = lead; else delete c.dataset.lead; });
      if (open) { const rows = Math.ceil(n / Math.min(per, n)), peek = Math.round(cw * (cw > 330 ? .254 : .268)); h.row.dataset.rows = rows; h.row.dataset.peek = peek;
        h.row.style.setProperty('--rows', rows); h.row.style.setProperty('--cols', Math.ceil(n / rows)); h.row.style.setProperty('--peek', peek + 'px'); }
      h.row.replaceChildren(...els, ...(h.pile ? [h.pile] : []));
      if (!n) h.row.append(el('<div class="provers-none empty"><span class="d">No prover run yet</span></div>'));
      if (open && els.length) { const st = $('.ipc-st', els[0]); if (st) h.row.style.setProperty('--lead-y', Math.round(st.getBoundingClientRect().top - els[0].getBoundingClientRect().top + st.offsetHeight / 2) + 'px'); }
      h.all.hidden = !stack; h.all.setAttribute('aria-pressed', open ? 'true' : 'false');
      h.sec.classList.toggle('is-wide', n > 1);
      if (had && had.isConnected) had.focus({ preventScroll: true }); else if (had && open && els.length) els[Math.min(els.length - 1, Math.max(1, per - 1))].focus({ preventScroll: true });
      if (how === 'still' || App.reduced || App.still) return;
      if (stack) {
        /* a large hand opens, closes or changes order in 300 ms: the cards that were on the table slide to their places,
           flat; the others come up where they stand, in the order of the file */
        let k = 0;
        els.forEach(c => { const a = before.get(c);
          /* a card new to the table, and every card of a file that changes order (strips that cross are a heap), comes up in place */
          if (!a || (open && how === 'move')) { c.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 140, delay: Math.min(160, k++ * 8), easing: 'ease-out', fill: 'backwards' }); return; }
          const b = c.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top; if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
          c.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.22,.82,.24,1)' }); });
        if (h.pile) h.pile.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
        return;
      }
      /* a hand changes order in under half a second, however many cards it holds */
      const head = h.band.getBoundingClientRect(), step = Math.min(16, 180 / Math.max(1, els.length));
      els.forEach((c, i) => Card.flight(c, before.get(c) || pileRect || head, { delay: i * step, duration: 300, z: 40 + i }));
      if (h.pile) h.pile.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
    }
    measure(); controls();
    const dealt = !fam(from);
    hands.forEach(h => lay(h, 'still')); placePile();
    /* the cards are dealt out of bands that are printed already (the heads of the models are in the first frame), each hand
       within half a second: the last card has landed 480 ms after the first one left */
    if (dealt && !App.reduced) hands.forEach(h => { const head = h.band.getBoundingClientRect(), list = $$(':scope > .ipc', h.row), step = Math.min(40, 200 / Math.max(1, list.length)); list.forEach((c, i) => Card.flight(c, head, { delay: i * step, duration: 280, z: 40 + i, entrance: true })); });
    if (dealt) App.reveal($$('.provers-ttl > *, .provers-ctl > *', root));
    /* back from a model's card: its band is printed again, from the left (a card cannot shrink into a band without bending its type) */
    if (from && from.path[0] === 'm' && !App.reduced && !App.still) { const h = hands.find(x => x.r.id === from.path[1]); if (h) h.band.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 300, easing: 'cubic-bezier(.22,.82,.24,1)' }); }
    /* the window changed size, or the faces landed: the table is laid again in the same frame, and nothing plays */
    App.onLayout(() => { measure(); hands.forEach(h => lay(h, 'still')); placePile(); });
    App.keys({ Escape: () => { if (cur.open) closeHand(); else App.back(); } });
    return {
      update(np) {
        const was = cur; cur = np; controls();
        /* the page does not scroll while a hand opens: its head, where the reader acted, stays where it is */
        hands.forEach(h => { if (was.order !== np.order || ((was.open === h.r.id) !== (np.open === h.r.id))) lay(h, was.order !== np.order ? 'move' : 'open'); });
        if (was.open !== np.open) placePile();
      },
    };
  }

  /* =====================================================================================================
     on two axes: one column a model; a prover is a mark at its value, with its small card
     ===================================================================================================== */
  const MEAS = {
    size:     { name: 'Model size' },
    proving:  { name: 'Proving vs serving', cap: 'Proving one reply, times serving it', get: s => val(s.proving_x), fmt: v => Card.fmt.x(v), tick: t => whole(t) + '×' },
    proof:    { name: 'Proof size', cap: 'Proof of one reply, MB', get: s => val(s.proof_bytes) == null ? null : val(s.proof_bytes) / 1e6, fmt: v => IP.sig(v) + ' MB', tick: t => whole(t) + ' MB' },
    verify:   { name: 'Time to check', cap: 'Checking one reply, seconds', get: s => val(s.verify_s), fmt: v => Card.fmt.s(v), tick: t => whole(t) + ' s' },
    fidelity: { name: 'Same tokens', cap: 'Reply tokens that match the original model’s, %', get: s => (s.fidelity && s.fidelity.percent != null) ? s.fidelity.percent : null, fmt: v => App.pct(v), tick: t => whole(t) + ' %', lin: true },
  };
  function whole(t) { return t >= 1 ? Math.round(t).toLocaleString('en-US') : String(Number(Number(t).toPrecision(3))); }
  const YS = ['proving', 'proof', 'verify', 'fidelity'], XS = ['size', 'proving', 'proof', 'verify', 'fidelity'];
  /* a scale. Fidelity has one everywhere on the site: 60 % to 100 % (lower only when a value is under it).
     A log scale starts on a decade, so the foot of a plot has a value; across a panel it ends on one too. */
  function scaleOf(m, vals, across) {
    if (!vals.length) return { pos: () => .5, ticks: [] };
    const mn = Math.min(...vals), mx = Math.max(...vals), ticks = [];
    if (m.lin) { const lo = Math.min(60, Math.floor(mn / 10) * 10), hi = 100; for (let t = lo; t <= hi + .01; t += 10) ticks.push({ at: (t - lo) / (hi - lo), t: m.tick(t) }); return { pos: v => (v - lo) / (hi - lo), ticks }; }
    const lo = Math.floor(Math.log10(mn) + 1e-9); let hi = across ? Math.ceil(Math.log10(mx) - 1e-9) : Math.log10(mx) + .3; if (hi - lo < 1) hi = lo + 1;
    for (let e = lo; e <= Math.floor(hi + 1e-9); e++) ticks.push({ at: (e - lo) / (hi - lo), t: m.tick(Math.pow(10, e)) });
    return { pos: v => (Math.log10(v) - lo) / (hi - lo), ticks };
  }
  function axes(stage, p, from) {
    let cur = p; const B = App.board, pickers = [];
    /* "by" never hangs at the end of a line: it stays with the measure it introduces */
    const root = el(`<div class="page provers provers-axes">${top('axes', `<h1 class="h1 provers-h1"><span class="provers-pick"><button type="button" class="provers-pb" data-pick="y"></button></span> <span class="provers-nw"><span class="provers-by">by</span> <span class="provers-pick"><button type="button" class="provers-pb" data-pick="x"></button></span></span></h1>`, '', from)}<div class="provers-cap"></div><div class="provers-plane"></div></div>`);
    stage.append(root);
    const plane = $('.provers-plane', root), by = $('[data-pick="y"]', root), bx = $('[data-pick="x"]', root);
    const go = (x, y) => { if (x === y) x = 'size'; App.go(H(`axes/${x}/${y}`), { replace: false }); };
    picker(by, () => YS.map(k => ({ id: k, label: MEAS[k].name, sub: MEAS[k].cap, on: k === cur.y })), k => go(cur.x === k ? 'size' : cur.x, k), { label: 'The measure going up' });
    picker(bx, () => XS.filter(k => k !== cur.y).map(k => ({ id: k, label: MEAS[k].name, sub: k === 'size' ? 'One column a model, largest first' : MEAS[k].cap, on: k === cur.x })), k => go(k, cur.y), { label: 'The measure going across' });

    function draw(prev) {
      /* a column a model needs 300 px for a mark and its name: under that the plots stand one under the other, as on a phone */
      const X = cur.x, Y = cur.y, facet = X !== 'size', mY = MEAS[Y], mX = MEAS[X], ph = phone() || (plane.clientWidth - (B.rungs.length - 1) * 24) / B.rungs.length < 300;
      lastAxes = `axes/${X}/${Y}`;
      pickers.splice(0).forEach(k => k.close());
      by.innerHTML = esc(mY.name) + ICON.chev; bx.innerHTML = esc(mX.name) + ICON.chev;
      $('.h1', root).setAttribute('aria-label', `${mY.name} by ${mX.name.toLowerCase()}`);
      /* the caption: what each axis measures, the site's sentence on models, and what a full and a hollow mark say */
      $('.provers-cap', root).innerHTML = `<span class="provers-capl"><span class="label"><i class="provers-arr is-up" aria-hidden="true"></i>${esc(mY.cap)}${mY.lin ? '' : ', log scale'}</span>${facet ? `<span class="label"><i class="provers-arr" aria-hidden="true"></i>${esc(mX.cap)}${mX.lin ? '' : ', log scale'}</span>` : ''}
        <a class="lnk provers-never" href="${H('rules/order')}">${esc(SITE.models)}</a></span>
        <span class="provers-key label"><span><i class="provers-sq is-passed" aria-hidden="true"></i>Passed</span><span><i class="provers-sq" aria-hidden="true"></i>Not passed yet</span></span>`;
      const sy = scaleOf(mY, B.systems.map(mY.get).filter(v => v != null)), sx = facet ? scaleOf(mX, B.systems.map(mX.get).filter(v => v != null), true) : null;
      /* on a phone a column is as tall as its marks need: every small card gets its place */
      const most = Math.max(1, ...B.rungs.map(r => r.systems.filter(s => mY.get(s) != null && (!facet || mX.get(s) != null)).length));
      const Hh = ph ? clamp(260, 80 + Math.min(most, 8) * 88, 640) : clamp(320, innerHeight - (facet ? 468 : 432), 660), PAD = 30, n = B.rungs.length;
      /* the reader's text size: what is measured in characters below follows it */
      const rem = (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) / 16;
      plane.className = 'provers-plane' + (facet ? ' is-facet' : '') + (ph ? ' is-stack' : ''); plane.style.setProperty('--n', n); plane.style.setProperty('--h', Hh + 'px');
      plane.replaceChildren();
      /* the foot of the scale is the foot of the plot; the room is above */
      const yAt = at => PAD + (1 - at) * (Hh - PAD), yOf = v => yAt(sy.pos(v));
      /* every model is its own plot: its own ticks, its own lines, a gap before the next */
      const cols = B.rungs.map((r, i) => {
        const head = App.inked(el(`<header class="provers-ch" style="--i:${i}">${modelBand(r, true)}<span class="label">${esc(IP.params(r.parameters_total))} parameters</span></header>`), r);
        const plot = App.inked(el(`<div class="provers-plot" style="--i:${i}" role="group" aria-label="${esc(short(r.model))}"><div class="provers-yax" aria-hidden="true">${sy.ticks.map(t => `<span style="top:${yAt(t.at).toFixed(1)}px">${esc(t.t)}</span>`).join('')}</div>${sy.ticks.map(t => `<i class="provers-gl${t.at === 0 ? ' is-foot' : ''}" style="top:${yAt(t.at).toFixed(1)}px"></i>`).join('')}<svg class="provers-lines" aria-hidden="true"></svg></div>`), r);
        const offp = el(`<footer class="provers-off" style="--i:${i}"></footer>`);
        plane.append(head, plot, offp);
        return { r, plot, offp, yax: $('.provers-yax', plot), svg: $('svg', plot) };
      });
      /* the labels of the scale end 12 px before the plot (8 px on a phone) and the longest starts at the page margin or after it */
      const G = Math.max(ph ? 62 : 68, Math.ceil(Math.max(0, ...$$('.provers-yax span', plane).map(x => x.offsetWidth))) + (ph ? 8 : 12));
      plane.style.setProperty('--g', G + 'px');
      const moved = [];
      cols.forEach(c => {
        const W = c.plot.clientWidth, svg = c.svg, r = c.r; svg.setAttribute('viewBox', `0 0 ${W} ${Hh}`); svg.setAttribute('width', W); svg.setAttribute('height', Hh);
        /* by model, the marks stand on one line: in the middle when small cards fit on both sides of it, else to the left */
        let lineX = Math.round(ph ? G + 14 : W >= G + 440 ? G + 220 : G + (W - G) * .4);
        plane.style.setProperty('--tv', W / 2 < 226 ? 'var(--d-xs)' : 'var(--d-s)');
        const xOf = v => facet ? G + sx.pos(v) * (W - G) : lineX;
        let lines = '';
        /* across a panel the scale runs from its left edge to its right edge: the first value starts at one, the last ends at the other,
           and a value between them is printed where it touches neither its neighbour nor the last */
        if (facet) { const last = sx.ticks.length - 1, wide = s => s.length * 7.4 * rem + 14; let free = -1e9;
          sx.ticks.forEach((t, ti) => { const x = G + t.at * (W - G), w = wide(t.t), from = ti === 0 ? x : ti === last ? x - w : x - w / 2;
            lines += `<line class="provers-gx" x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="0" y2="${Hh}"/>`;
            if (ti !== last && (from < free || from + w > W - wide(sx.ticks[last].t))) return; free = from + w;
            c.plot.append(el(`<span class="provers-xt${ti === last ? ' is-end' : ti ? '' : ' is-start'}" style="left:${x.toFixed(1)}px" aria-hidden="true">${esc(t.t)}</span>`)); }); }
        if (!r.systems.length) { c.plot.classList.add('is-void', 'is-none'); c.plot.append(el('<div class="provers-void"><span class="d">No prover run yet</span></div>')); svg.innerHTML = lines; return; }
        const on = [], out = [];
        r.systems.forEach(s => { const y = mY.get(s), x = facet ? mX.get(s) : 0; if (y == null || x == null) out.push({ s, x, y }); else on.push({ s, x, y, px: xOf(x), py: yOf(y) }); });
        if (!on.length) c.plot.classList.add('is-void');
        /* marks that stand on each other are one mark that says how many it is; in a column of more than twelve, so are marks within 10 px */
        const crowd = on.length > 12, near = crowd ? 10 : 2.5, groups = [];
        on.slice().sort((a, b) => (a.py - b.py) || (a.px - b.px)).forEach(m => { const g = groups.find(g => Math.abs(g.py - m.py) <= near && Math.abs(g.px - m.px) <= near); if (g) g.list.push(m); else groups.push({ px: m.px, py: m.py, list: [m] }); });
        for (let again = crowd; again;) { again = false;
          for (let i = 0; i < groups.length && !again; i++) for (let j = i + 1; j < groups.length && !again; j++) { const a = groups[i], b = groups[j]; if (a.list.length < 2 && b.list.length < 2) continue;
            const reach = (a.list.length > 1 ? 11 : 5) + (b.list.length > 1 ? 11 : 5) + 2, mid = g => g.list.reduce((s, m) => s + m.py, 0) / g.list.length, midx = g => g.list.reduce((s, m) => s + m.px, 0) / g.list.length;
            if (Math.abs(mid(a) - mid(b)) < reach && Math.abs(midx(a) - midx(b)) < reach) { a.list.push(...b.list); groups.splice(j, 1); again = true; } } }
        const marks = [];
        groups.forEach(g => {
          if (g.list.length === 1) {
            const m = g.list[0], s = m.s, st = Card.standing(s), text = mY.fmt(m.y);
            const mk = el(`<div class="provers-mk${s.passed ? ' is-passed' : ''}" data-id="${esc(s.id)}" style="left:${m.px.toFixed(1)}px;top:${m.py.toFixed(1)}px">
              <button type="button" class="provers-dot" data-dot="${esc(s.id)}" aria-label="${esc(`${s.name} on ${short(r.model)}, ${st.word}. ${mY.name}: ${text}${facet ? `. ${mX.name}: ${mX.fmt(m.x)}` : ''}`)}"></button><div class="provers-tag"></div></div>`);
            const plate = Card.create('prover', s, { size: 'plate', live: false }); plate.tabIndex = -1; plate.setAttribute('aria-hidden', 'true'); plate.dataset.key = App.key('card', s.id);
            const tag = $('.provers-tag', mk); tag.append(plate); if (!facet) tag.append(el(`<span class="provers-tv">${fig(text)}</span>`));     /* on two measures the values come with the pointer, on the axes */
            const open = () => App.open(s.id, plate);
            plate.addEventListener('click', open); $('.provers-dot', mk).addEventListener('click', open);
            const gd = { px: m.px, py: m.py, xt: facet ? mX.fmt(m.x) : '', yt: text };
            if (facet) { mk.addEventListener('pointerenter', () => guide(c, gd, W)); mk.addEventListener('pointerleave', () => guide(c, null)); mk.addEventListener('focusin', () => guide(c, gd, W)); mk.addEventListener('focusout', () => guide(c, null)); }
            c.plot.append(mk); marks.push({ px: m.px, py: m.py, mk, tag, one: m, s, v: m.y });
            return;
          }
          /* several provers at one place: a square with their number, one line in place of their names, and their small cards one gesture down */
          const list = g.list.slice().sort((a, b) => (b.s.passed - a.s.passed) || ((a.s.position || 1e9) - (b.s.position || 1e9))), k = list.length, passed = list.filter(m => m.s.passed).length;
          const px = list.reduce((a, m) => a + m.px, 0) / k, py = list.reduce((a, m) => a + m.py, 0) / k;
          const span = (f, get) => { const vs = list.map(get), lo = Math.min(...vs), hi = Math.max(...vs), a = f(lo), b = f(hi); return a === b ? [a] : [a, b]; };
          const ys = span(mY.fmt, m => m.y), xs = facet ? span(mX.fmt, m => m.x) : [], said = `${k} provers`;
          const mk = el(`<div class="provers-mk is-group${passed === k ? ' is-passed' : passed ? ' is-mixed' : ''}" data-id="${esc(list[0].s.id)}" data-ids="${esc(list.map(m => m.s.id).join(' '))}" style="left:${px.toFixed(1)}px;top:${py.toFixed(1)}px">
            <button type="button" class="provers-dot provers-gdot" aria-label="${esc(`${said} on ${short(r.model)}${passed === k ? ', Passed' : passed ? `, ${passed} Passed` : ', Not passed yet'}. ${mY.name}: ${ys.join(' to ')}${facet ? `. ${mX.name}: ${xs.join(' to ')}` : ''}`)}">${k}</button>
            <div class="provers-tag is-line" aria-hidden="true"><span class="provers-gn">${esc(said)}</span>${facet ? '' : `<span class="provers-tv">${ys.map(t => fig(t)).join('<span class="label">to</span>')}</span>`}</div></div>`);
          const btn = $('.provers-gdot', mk), tag = $('.provers-tag', mk);
          pickers.push(picker(btn, () => list.map(m => { const cd = Card.create('prover', m.s, { size: 'mini', live: false }); cd.tabIndex = -1; return { id: m.s.id, node: cd }; }), id => App.open(id, btn), { cards: true, up: c.plot.getBoundingClientRect().top + py > innerHeight * .56, host: mk, label: `${said} on ${short(r.model)}` }));
          tag.addEventListener('click', () => { btn.focus({ preventScroll: true }); btn.click(); });
          const gd = { px, py, xt: xs.join(' to '), yt: ys.join(' to ') };
          if (facet) { mk.addEventListener('pointerenter', () => guide(c, gd, W)); mk.addEventListener('pointerleave', () => guide(c, null)); mk.addEventListener('focusin', () => guide(c, gd, W)); mk.addEventListener('focusout', () => guide(c, null)); }
          c.plot.append(mk); marks.push({ px, py, mk, tag, group: list, v: Math.min(...list.map(m => m.y)) });
        });
        /* the names. A card that would lie on another, or on a mark, is moved by steps, then set on the other side, then left to the pointer.
           In a column of more than twelve, the groups, the first and the last by value are named, and any other that fits on its own mark. */
        /* by model: the line stands where the longest name still fits at its right, further left than its place when it must */
        if (!facet && marks.length) { const need = Math.max(...marks.map(m => (m.group ? 20 : 16) + m.tag.offsetWidth)), fit = Math.max(G + 14, Math.min(lineX, Math.floor(W - need)));
          if (fit !== lineX) { lineX = fit; marks.forEach(m => { m.px = fit; m.mk.style.left = fit + 'px'; }); } }
        if (!facet) lines += `<line class="provers-ml" x1="${lineX}" x2="${lineX}" y1="0" y2="${Hh}"/>`;
        const byV = marks.slice().sort((a, b) => a.v - b.v), ends = new Set([byV[0], byV[byV.length - 1]]);
        const rank = m => m.group ? 0 : crowd ? (ends.has(m) ? 1 : 2) : 1;
        const order = marks.slice().sort((a, b) => (rank(a) - rank(b)) || (!!b.group - !!a.group) || (a.group ? b.group.length - a.group.length : (b.s.passed - a.s.passed) || ((a.s.position || 1e9) - (b.s.position || 1e9))));
        const dots = marks.map(m => ({ x: m.px, y: m.py, r: m.group ? 14 : 7 })), boxes = [];
        const bare = m => { const w = m.tag.offsetWidth, h = m.tag.offsetHeight, off = m.group ? 20 : 16, left = m.px + off + w > W; m.mk.classList.add('is-bare'); if (left) m.tag.classList.add('is-left'); m.tag.style.transform = `translate(${left ? -off - w : off}px,${-h / 2}px)`; };
        if (!facet) {
          /* by model the marks stand on one line: their names stand in one column beside it, each as near its mark as the others
             leave it, a line leading to it when it had to move; a name with no room left comes with the pointer */
          const top0 = -10, top1 = Hh + 10, gap = 6, chosen = []; let need = 0;
          order.forEach(m => { m.w = m.tag.offsetWidth; m.h = m.tag.offsetHeight; const room = (top1 - top0) * (crowd && rank(m) === 2 ? .7 : 1);
            if (m.px + (m.group ? 20 : 16) + m.w <= W + 2 && need + m.h <= room) { chosen.push(m); need += m.h + gap; } else bare(m); });
          chosen.sort((a, b) => a.py - b.py);
          let edge = top0; chosen.forEach(m => { m.top = Math.max(m.py - m.h / 2, edge); edge = m.top + m.h + gap; });
          edge = top1; for (let i = chosen.length - 1; i >= 0; i--) { const m = chosen[i]; m.top = Math.min(m.top, edge - m.h); edge = m.top - gap; }
          chosen.forEach(m => { const off = m.group ? 20 : 16, dy = m.top + m.h / 2 - m.py, far = Math.abs(dy) > 5, x = m.px + off + (far ? 10 : 0);
            m.tag.style.transform = `translate(${(x - m.px).toFixed(1)}px,${(m.top - m.py).toFixed(1)}px)`;
            if (far) lines += `<line class="provers-ld" x1="${(m.px + (m.group ? 12 : 6)).toFixed(1)}" y1="${m.py.toFixed(1)}" x2="${(x - 3).toFixed(1)}" y2="${(m.top + m.h / 2).toFixed(1)}"/>`; });
        } else order.forEach(m => {
          const w = m.tag.offsetWidth, h = m.tag.offsetHeight, step = 18, off = m.group ? 20 : 16, steps = crowd && rank(m) === 2 ? [0] : [0, 1, -1, 2, -2, 3, -3, 4, -4];
          let put = null;
          /* on its mark to the right, then to the left, then moved by steps on either side */
          for (const k of steps) { for (const sideR of [true, false]) {
            const bx0 = sideR ? m.px + off : m.px - off - w, by0 = m.py - h / 2 + k * step;
            if (bx0 < G - 2 || bx0 + w > W + 2 || by0 < -8 || by0 + h > Hh + 8) continue;
            if (boxes.some(b => bx0 < b.x + b.w + 6 && bx0 + w + 6 > b.x && by0 < b.y + b.h + 3 && by0 + h + 3 > b.y)) continue;
            if (dots.some(d => !(d.x === m.px && d.y === m.py) && d.x > bx0 - d.r && d.x < bx0 + w + d.r && d.y > by0 - d.r && d.y < by0 + h + d.r)) continue;
            put = { x: bx0, y: by0, w, h, k, sideR }; break; } if (put) break; }
          if (!put) { bare(m); return; }
          if (!put.sideR) m.tag.classList.add('is-left');
          boxes.push(put); m.tag.style.transform = `translate(${(put.x - m.px).toFixed(1)}px,${(put.y - m.py).toFixed(1)}px)`;
          if (put.k) lines += `<line class="provers-ld" x1="${m.px.toFixed(1)}" y1="${m.py.toFixed(1)}" x2="${(put.sideR ? put.x : put.x + w).toFixed(1)}" y2="${(put.y + Math.min(h / 2, 20)).toFixed(1)}"/>`;
        });
        svg.innerHTML = lines + '<g class="provers-guide"></g>';
        if (out.length) {
          const groupsOut = new Map(); out.forEach(o => { const k = [o.x == null && facet ? mX.name : '', o.y == null ? mY.name : ''].filter(Boolean).join(' and '); if (!groupsOut.has(k)) groupsOut.set(k, []); groupsOut.get(k).push(o.s); });
          groupsOut.forEach((list, k) => { const row = el(`<div class="provers-offr"><span class="label">${esc(k)} not measured</span><span class="provers-offc"></span></div>`);
            list.forEach(s => { const pl = Card.create('prover', s, { size: 'plate' }); pl.dataset.key = App.key('card', s.id); pl.addEventListener('click', () => App.open(s.id, pl)); $('.provers-offc', row).append(pl); }); c.offp.append(row); });
        }
        marks.forEach(m => moved.push(m.mk));
      });
      /* the journey: each mark from where it was */
      if (prev && !App.reduced) moved.forEach((mk, i) => { const a = prev.get(mk.dataset.id); if (!a) { mk.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240 }); return; } const b = $('.provers-dot', mk).getBoundingClientRect(), dx = a.left + a.width / 2 - b.left - b.width / 2, dy = a.top + a.height / 2 - b.top - b.height / 2; if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
        mk.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: Math.round(clamp(220, 180 + Math.hypot(dx, dy) * .3, 340)), delay: Math.min(i, 10) * 12, easing: 'cubic-bezier(.22,.82,.24,1)', fill: 'backwards' }); });
      return moved;
    }
    /* pointing at a mark on two measures: a line to each axis, and the value across at its foot */
    function guide(c, m, W) {
      const g = $('.provers-guide', c.svg); $$('.provers-flag', c.plot).forEach(n => n.remove()); if (!g) return; g.innerHTML = '';
      if (!m) return; const Hh = c.plot.clientHeight, G = parseFloat(plane.style.getPropertyValue('--g')) || 0;
      g.innerHTML = `<line x1="${G}" x2="${m.px.toFixed(1)}" y1="${m.py.toFixed(1)}" y2="${m.py.toFixed(1)}"/><line x1="${m.px.toFixed(1)}" x2="${m.px.toFixed(1)}" y1="${m.py.toFixed(1)}" y2="${Hh}"/>`;
      const fy = el(`<span class="provers-flag is-y" style="top:${m.py.toFixed(1)}px" aria-hidden="true">${esc(m.yt)}</span>`);
      c.plot.append(el(`<span class="provers-flag" style="left:${clamp(G + 34, m.px, W - 34).toFixed(1)}px" aria-hidden="true">${esc(m.xt)}</span>`), fy);
      if (fy.offsetWidth + 4 > G) fy.style.left = (fy.offsetWidth + 4) + 'px';             /* a long value: the flag starts at the page margin */
    }
    const dotsNow = () => { const out = new Map(); $$('.provers-mk', plane).forEach(mk => { const b = $('.provers-dot', mk).getBoundingClientRect(); (mk.dataset.ids || mk.dataset.id).split(' ').forEach(id => out.set(id, b)); }); return out; };
    const marks = draw(null);
    if (!fam(from) || (from.path[0] || '') === 'axes') App.reveal([...$$('.provers-ttl > *, .provers-cap, .provers-ch', root), ...marks], { stagger: 16, y: 6 });
    else if (!App.reduced && !App.still) { $$('.provers-dot, .provers-tv, .provers-lines, .provers-gl, .provers-yax, .provers-xt', root).forEach(n => n.animate([{ opacity: 0 }, { opacity: 0, offset: .4 }, { opacity: 1 }], { duration: 420 })); }
    /* the window changed size, or the faces landed: the plots are drawn again in the same frame, and nothing plays */
    App.onLayout(() => draw(null));
    return {
      update(np) { const had = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.pick : null, prev = App.still ? null : dotsNow(); cur = np; draw(prev); if (had) refocus(root, `[data-pick="${had}"]`); },
      unmount() { pickers.forEach(k => k.close()); },
    };
  }

  /* =====================================================================================================
     side by side: two cards, a ledger between them. One row a quantity, one unit a quantity.
     ===================================================================================================== */
  const cellOf = c => App.cell(App.gradeInk(c));
  function missing(s) {
    const st = Card.standing(s); if (s.passed) return st.detail;
    const failed = s.checks.filter(c => c.state === 'failed'), und = s.checks.filter(c => c.state !== 'held' && c.state !== 'failed'), bits = [];
    if (failed.length) bits.push(`${failed.map(c => c.name).join(', ')} failed`);
    if (und.length) bits.push(`${und.map(c => c.name).join(', ')} ${st.open}`);
    return bits.join('; ');
  }
  /* the rows: [key, the part of the card it is, the name, value(system) -> {t: text with unit, n: number} | {html} | null with a word] */
  function ledgerRows(a, b) {
    const one = a && b && a.rungRef === b.rungRef, rows = [];
    const num = (get, f, w) => s => { const o = get(s), v = val(o); return v == null ? { nil: w || 'not measured' } : { t: f(v), n: v }; };
    const any = a || b;
    if (a && b && !one) {
      rows.push({ k: 'model', part: 'model', name: 'Model', ends: true, get: s => ({ html: `<a class="provers-chip inkband" style="--m:${App.ink(s.rungRef)}" href="${H('m/' + s.rungRef.id)}">${esc(short(s.rungRef.model))}</a>` }), under: `<a class="lnk" href="${H('rules/order')}">${esc(SITE.models)}</a>` });
      rows.push({ k: 'serving', name: 'Serving, GPU time', get: num(s => s.rungRef.serving.gpu_s, Card.fmt.ms) });
    } else if (any) rows.push({ k: 'model', part: 'model', name: '', whole: `<span class="label">${a && b ? 'Both on' : 'On'}</span> <a class="provers-chip inkband" style="--m:${App.ink(any.rungRef)}" href="${H('m/' + any.rungRef.id)}">${esc(short(any.rungRef.model))}</a>` });
    rows.push({ k: 'standing', part: 'standing', name: `Our ${any ? any.checks.length : Object.keys(IP.check_names).length} checks`, get: s => ({ html: App.standing(s) }),
      under: [a, b].filter(s => s && !s.passed).map(s => `<span class="provers-miss" data-cell="standing:u-${esc(s.id)}"><b>${esc(s.name)}</b> ${esc(missing(s))}</span>`).join('') });
    rows.push({ k: 'proving', part: 'proving', sep: true, name: 'Proving vs serving', get: num(s => s.proving_x, Card.fmt.x), bar: one });
    rows.push({ k: 'rpp', part: 'replies-per-proof', name: 'Replies per proof', get: s => s.replies_per_proof == null ? { nil: 'not stated' } : { t: String(s.replies_per_proof), n: s.replies_per_proof } });
    rows.push({ k: 'total', part: 'total', name: 'Cost vs serving', get: num(s => s.total_x, Card.fmt.x), bar: one });
    rows.push({ k: 'once', part: 'one-time', name: 'One-time work', get: num(s => s.once && s.once.gpu_s, Card.fmt.gpuh), bar: one });
    rows.push({ k: 'size', part: 'proof-size', name: 'Proof size', get: num(s => s.proof_bytes, Card.fmt.mb), bar: one });
    rows.push({ k: 'verify', part: 'verify-time', name: 'Time to check', get: num(s => s.verify_s, Card.fmt.s), bar: one });
    rows.push({ k: 'fidelity', part: 'fidelity', name: 'Same tokens', get: s => (s.fidelity && s.fidelity.percent != null) ? { t: App.pct(s.fidelity.percent), n: s.fidelity.percent } : { nil: 'not measured' } });
    Object.entries(IP.criteria_names).forEach(([id, name], i) => rows.push({ k: 'c-' + id, part: 'criterion:' + id, name, sep: !i, get: s => { const c = s.criteria.find(x => x.id === id); return c ? { html: `<span class="provers-grade">${esc(c.grade)}</span>${cellOf(c)}`, word: c.grade } : { nil: 'not stated' }; } }));
    return rows;
  }
  function side(stage, p, from) {
    let cur = p, timer = 0, lit = null, marked = false, narrow = false; const slots = {}, cards = {}, picks = {};
    const root = el(`<div class="page provers provers-sidev">${top('side', '<h1 class="h1">Side by side</h1>', '', from)}
      <div class="provers-pair"><div class="provers-slot" data-slot="a"></div><div class="provers-ledger" role="table" aria-label="The two provers, one quantity a row"></div><div class="provers-slot" data-slot="b"></div></div></div>`);
    stage.append(root);
    const turnB = el(`<button type="button" class="btn provers-turn" hidden>${App.icon.turn}<span>Turn both</span></button>`); turnB.addEventListener('click', () => turn());
    $('.provers-ctl', root).prepend(turnB);
    const led = $('.provers-ledger', root); slots.a = $('[data-slot="a"]', root); slots.b = $('[data-slot="b"]', root);
    const sys = k => App.system(cur[k]) || null, other = k => (k === 'a' ? 'b' : 'a');
    const to = (k, id) => { const o = { a: cur.a, b: cur.b }; o[k] = id; if (o[other(k)] === id) o[other(k)] = cur[k]; return H(sidePath(o.a, o.b), { back: cur.back ? 1 : null }); };
    const wantSide = () => (cur.back ? 'back' : 'front');
    const both = () => ['a', 'b'].map(k => cards[k]).filter(c => c && c.dataset.size === 'hand');

    function slot(k, animate) {
      const s = sys(k), box = slots[k], was = cards[k];
      if (s && was && was.isConnected && was._ipc && was._ipc.size === (narrow ? 'mini' : 'hand')) {            /* the same place, another record: the numerals roll */
        if (was._ipc.data !== s) { Card.update(was, s); was.dataset.key = App.key('card', s.id); }
        if (!narrow) Card.flip(was, wantSide());
        $('.provers-open', box).setAttribute('href', H('p/' + s.id)); $('.provers-open', box).textContent = 'Open ' + s.name;
        return;
      }
      box.replaceChildren(); cards[k] = null; picks[k] = null; box.classList.toggle('is-empty', !s);
      if (!s) {
        /* the first place to fill takes the cards of the table: each one travels to its small card here, and home again
           (the frame carries what keeps its data-key) */
        const second = k === 'b' || !!sys(other(k)), keyed = k === 'a' || !!sys('a');
        const list = el(`<div class="provers-choose empty"><span class="d">${second ? 'Choose a second prover' : 'Choose a prover'}</span><div class="provers-lo scroll"></div></div>`), lo = $('.provers-lo', list);
        rungsFirst(cur[other(k)]).forEach(r => { const l = r.systems.filter(x => x.id !== cur[other(k)]); if (!l.length) return; lo.append(el(`<div class="provers-lg label">${esc(short(r.model))}</div>`));
          l.forEach(x => { const c = Card.create('prover', x, { size: 'mini' }); if (keyed) c.dataset.key = App.key('card', x.id); c.addEventListener('click', () => App.go(to(k, x.id), { from: c })); lo.append(c); }); });
        box.append(list);
        /* a small card out of sight in its list is no place to travel to */
        if (keyed) { const b = lo.getBoundingClientRect(); $$('.ipc', lo).forEach(c => { const r = c.getBoundingClientRect(); if (r.top < b.top - 1 || r.bottom > b.bottom + 1) delete c.dataset.key; }); }
        return;
      }
      const c = App.card(s, { size: narrow ? 'mini' : 'hand', side: narrow ? 'front' : wantSide(), open: false }); cards[k] = c;
      if (narrow) c.addEventListener('click', () => App.open(s.id, c)); else c.addEventListener('click', () => turn());
      c.addEventListener('ipc:part', e => light(e.detail.part));
      /* the list holds every prover but the one of this side; the other side's is in it (picking it swaps the two).
         With one prover on the whole board there is nothing to change to: no button */
      const acts = el(`<div class="provers-acts"><a class="btn provers-open" href="${H('p/' + s.id)}">Open ${esc(s.name)}</a>${App.board.systems.length > 1 ? `<span class="provers-pick"><button type="button" class="btn provers-change" data-pick="${k}">Change prover${ICON.chev}</button></span>` : ''}</div>`);
      $('.provers-open', acts).addEventListener('click', e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); e.stopPropagation(); App.open(cur[k], cards[k]); });
      box.append(c, acts);
      const change = $('.provers-change', acts);
      if (change) picks[k] = picker(change, () => proverOptions(cur[k], cur[other(k)]), id => App.go(to(k, id)), { cards: true, up: !narrow, label: 'Change the prover on this side' });
      if (animate && !App.reduced) Card.flight(c, box.getBoundingClientRect().width ? { left: box.getBoundingClientRect().left + (k === 'a' ? -60 : 60), top: box.getBoundingClientRect().top + 20, width: c.offsetWidth, height: c.offsetHeight } : null);
    }
    function cellHTML(v, bar) {
      if (!v) return '';
      if (v.nil) return nilFig(v.nil);
      if (v.html) return v.html;
      return fig(v.t).replace('<b>', '<b data-roll>') + (bar != null ? `<i class="provers-bar" style="--f:${bar.toFixed(4)}" aria-hidden="true"></i>` : '');
    }
    function ledger() {
      const a = sys('a'), b = sys('b'), old = new Map($$('[data-roll]', led).map(n => [n.closest('[data-cell]').dataset.cell, n.dataset.t || n.textContent]));
      const oldWords = new Map($$('[data-cell]', led).map(n => [n.dataset.cell, n.textContent]));
      /* no card laid yet: the names of the rows stand on their rules, their values come with the cards */
      const none = !a && !b; led.classList.toggle('is-none', none); turnB.hidden = true;
      if (none) led.setAttribute('aria-hidden', 'true'); else led.removeAttribute('aria-hidden');
      const rows = ledgerRows(a, b);
      if (a && b && a.rungRef === b.rungRef) App.inked(led, a.rungRef); else led.style.removeProperty('--m');
      led.innerHTML = rows.map((r, i) => {
        if (r.whole) return `<div class="provers-row is-whole" role="row" data-part="${r.part || ''}" data-k="${r.k}"><span role="cell">${r.whole}</span></div>`;
        const va = a ? r.get(a) : null, vb = b ? r.get(b) : null, mx = r.bar && va && vb && va.n != null && vb.n != null ? Math.max(va.n, vb.n) : 0;
        return `<div class="provers-row${r.ends ? ' is-ends' : ''}${r.sep ? ' is-sep' : ''}" role="row"${none ? '' : ` tabindex="${i === 1 ? 0 : -1}"`} data-part="${r.part || ''}" data-k="${r.k}"><span class="provers-va" role="cell" data-cell="${r.k}:a">${cellHTML(va, mx ? va.n / mx : null)}</span><span class="provers-k label" role="rowheader">${esc(r.name)}</span><span class="provers-vb" role="cell" data-cell="${r.k}:b">${cellHTML(vb, mx ? vb.n / mx : null)}</span>${r.under ? `<span class="provers-under">${r.under}</span>` : ''}</div>`;
      }).join('');
      turnB.hidden = !(a || b) || narrow; turnB.setAttribute('aria-pressed', cur.back ? 'true' : 'false'); turnB.lastChild.textContent = a && b ? 'Turn both' : 'Turn over';
      const first = $('.provers-row[tabindex]', led); $$('.provers-row[tabindex]', led).forEach(r => r.tabIndex = -1); if (first) first.tabIndex = 0;
      /* what changed says so: numerals roll, words come up */
      if (!App.reduced && !App.still) $$('[data-cell]', led).forEach(c => { const k = c.dataset.cell, n = $('[data-roll]', c), was = old.get(k);
        if (n && was != null && was !== n.textContent) { const now = n.textContent; n.textContent = was; App.roll(n, now); }
        else if (oldWords.has(k) && oldWords.get(k) !== c.textContent && c.firstElementChild) c.animate([{ opacity: 0, transform: 'translateY(5px)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.22,.82,.24,1)' }); });
    }
    /* a row is the same thing as a part of both cards: pointing at one marks the other */
    function mark(part, now) {
      clearTimeout(timer);
      const run = () => { marked = !!part; both().forEach(c => { if (part && Card.sideOf(c, part)) Card.mark(c, part, { turn: true }); else { Card.mark(c, null); if (!part) Card.flip(c, wantSide()); } }); };
      if (now || !part) run(); else timer = setTimeout(run, 150);
    }
    function light(part) { if (lit) lit.classList.remove('is-lit'); lit = part ? $(`.provers-row[data-part="${CSS.escape(part)}"]`, led) : null; if (lit) lit.classList.add('is-lit'); }
    led.addEventListener('pointerover', e => { const r = e.target.closest('.provers-row'); if (r && r.dataset.part && r.dataset.part !== 'model') mark(r.dataset.part); else mark(null); });
    led.addEventListener('pointerleave', () => mark(null));
    led.addEventListener('focusin', e => { const r = e.target.closest('.provers-row'); if (r && r.matches(':focus-visible')) mark(r.dataset.part && r.dataset.part !== 'model' ? r.dataset.part : null, true); });
    led.addEventListener('focusout', e => { if (!led.contains(e.relatedTarget)) mark(null); });
    led.addEventListener('keydown', e => {
      const r = e.target.closest('.provers-row[tabindex]'); if (!r || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
      const list = $$('.provers-row[tabindex]', led), n = list[clamp(0, list.indexOf(r) + (e.key === 'ArrowDown' ? 1 : -1), list.length - 1)];
      e.preventDefault(); e.stopPropagation(); list.forEach(x => x.tabIndex = -1); n.tabIndex = 0; n.focus();
    });
    function turn() { App.go(H(sidePath(cur.a, cur.b), { back: cur.back ? null : 1 }), { replace: true }); }
    /* two cards in hand and a ledger between need room: when the ledger would have under 440 px (a window narrow for its
       height), the cards go above it in their small form. base.css: --card-hand, --gut 48 px, --bar-h 56 px */
    /* the ledger's 440 px are 27.5rem: they follow the reader's text size */
    const tight = () => innerWidth < 1180 || root.clientWidth - 2 * Math.min(460, innerWidth - 96, Math.max(256, (innerHeight - 284) / 1.52)) - 64 < 27.5 * (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16);
    function all(animate) {
      narrow = tight(); root.classList.toggle('is-narrow', narrow);
      slot('a', animate); slot('b', animate); ledger();
    }
    all(false);
    App.keys({ f: () => { if (sys('a') || sys('b')) turn(); } });
    if (!fam(from)) App.reveal($$('.provers-ttl > *, .provers-choose, .provers-row, .provers-acts', root), { stagger: 14, y: 6 });
    else App.reveal($$('.provers-choose, .provers-row, .provers-acts', root), { stagger: 12, y: 6 });
    /* the window changed size: the two forms of this screen change over in the same frame */
    App.onLayout(() => { if (tight() !== narrow) { cards.a = cards.b = null; all(false); } });
    return {
      update(np) {
        const had = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.pick : null, turned = document.activeElement && document.activeElement.classList.contains('provers-turn');
        const same = np.a === cur.a && np.b === cur.b; cur = np; mark(null, true);
        if (same) { both().forEach(c => Card.flip(c, wantSide())); turnB.setAttribute('aria-pressed', cur.back ? 'true' : 'false'); return; }
        all(!App.still);
        if (had) refocus(root, `[data-pick="${had}"]`); else if (turned) refocus(root, '.provers-turn');
        else { const f = $('.provers-slot:not(.is-empty) .ipc, .provers-choose .ipc', root); if (f && !root.contains(document.activeElement)) f.focus({ preventScroll: true }); }
      },
      unmount() { clearTimeout(timer); },
    };
  }

  /* =====================================================================================================
     the systems not run: small dark cards under their reason; one drawn at a time turns to its reason and its cited fact
     ===================================================================================================== */
  /* where "Put back" leads: the address the card was drawn from when that is this list (so Back never draws it again), else its reason */
  const putBack = p => (App.prev && /^#\/not-run(\/|\?|$)/.test(App.prev) && !/[?&]s=/.test(App.prev) ? App.prev : H('not-run' + (p.reason ? '/' + p.reason : '')));
  function notRun(stage, p, from, how) {
    let cur = p, held = null; const B = App.board, minis = new Map();
    const by = new Map(); B.notRun.forEach(n => { if (!by.has(n.reason)) by.set(n.reason, []); by.get(n.reason).push(n); });
    const reasons = [...SITE.reasons.filter(([k]) => by.has(k)), ...[...by.keys()].filter(k => !SITE.reasons.some(r => r[0] === k)).map(k => [k, ''])];
    const order = reasons.flatMap(([k]) => by.get(k));
    const root = el(`<div class="page provers provers-nr"><a class="crumb" href="#/">Provers</a>
      <div class="provers-nrg"><div class="provers-nrl"><h1 class="h1" tabindex="-1" data-autofocus>Systems not run</h1><p class="prose provers-lede">${esc(notRunLede())}</p><p class="provers-more"><a class="lnk" href="${H('rules/not-run')}">Rules: why a system is not run</a></p><div class="provers-reasons"></div></div>
      <aside class="provers-deck hand-size" aria-label="The card drawn"><div class="provers-deckc"></div><div class="provers-decka"></div></aside></div></div>`);
    stage.append(root);
    const box = $('.provers-reasons', root), deck = $('.provers-deck', root), deckc = $('.provers-deckc', root), decka = $('.provers-decka', root);
    reasons.forEach(([reason, def]) => {
      const list = by.get(reason), id = App.slug(reason);
      const sec = el(`<section class="provers-reason" data-reason="${esc(id)}"><header><h2 class="h3"><a href="${H('not-run/' + id)}">${esc(reason)}</a></h2><span class="label">${list.length} of ${B.notRun.length}</span></header>
        <p class="provers-def">${esc(ladder(def))}</p><div class="provers-minis"></div></section>`);
      list.forEach(n => { const c = Card.create('notrun', n, { size: 'mini' }); c.addEventListener('click', () => { if (cur.s === n.id) App.up(putBack(cur)); else App.go(H('not-run/' + id, { s: n.id }), { from: c, replace: !!cur.s }); }); minis.set(n.id, c); $('.provers-minis', sec).append(c); });
      box.append(sec);
    });
    const pile = Card.create('pile', { count: B.notRun.length, label: 'systems not run' }, { size: 'hand', live: false }); pile.dataset.key = 'pile:not-run'; pile.tabIndex = -1; pile.setAttribute('aria-hidden', 'true');
    deckc.append(pile);
    function reasonLit() { $$('.provers-reason', root).forEach(s => s.classList.toggle('is-on', !!cur.reason && s.dataset.reason === cur.reason)); }
    /* the actions under the card drawn: built once a card, so a key held on one of them keeps the focus */
    function actions(n) {
      const src = (V.not_run || []).find(x => x.id === n.id), url = src && src.source && src.source.url;
      if (!decka.firstChild) {
        decka.innerHTML = `<div class="seg"><button type="button" class="btn" data-step="-1" aria-label="The system before">${App.icon.back}</button><button type="button" class="btn" data-step="1" aria-label="The next system">${App.icon.arrow}</button></div>
          <a class="btn provers-src" target="_blank" rel="noopener noreferrer">Source${App.icon.out}</a><button type="button" class="btn provers-put">Put back</button>`;
        $$('[data-step]', decka).forEach(bn => bn.addEventListener('click', () => step(+bn.dataset.step)));
        $('.provers-put', decka).addEventListener('click', () => App.up(putBack(cur)));
      }
      const a = $('.provers-src', decka); a.hidden = !url; if (url) a.setAttribute('href', url); else a.removeAttribute('href');
    }
    /* drawing a system is one move: the card leaves its small card and turns on the way, and lands on its reason.
       The next system is the same card with another record: its text changes in place. */
    function draw(animate) {
      const n = cur.s ? B.notRun.find(x => x.id === cur.s) : null, was = held, quiet = App.reduced || App.still || !animate;
      minis.forEach((c, id) => c.classList.toggle('is-out', !!n && id === n.id));
      if (n && was && was.isConnected) { Card.update(was, n); actions(n); return; }
      const gone = () => { if (was) was.remove(); if (!held) deck.classList.remove('has-card'); };
      if (was) { held = null; const m = minis.get(was._ipc.data.id), a = was.getBoundingClientRect(), b = m && m.getBoundingClientRect();
        if (quiet || !b || !a.width) gone();
        else { was.inert = true; const an = was.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${b.left + b.width / 2 - a.left - a.width / 2}px,${b.top + b.height / 2 - a.top - a.height / 2}px) scale(${b.width / a.width})`, opacity: 0 }], { duration: 260, easing: 'cubic-bezier(.5,0,.2,1)' }); an.onfinish = gone; an.oncancel = gone; } }
      decka.replaceChildren();
      if (!n) { deck.classList.remove('has-card'); if (was && !quiet) deck.classList.add('has-card'); return; }
      deck.classList.add('has-card');
      const c = held = Card.create('notrun', n, { size: 'hand', side: quiet ? 'back' : 'front' });
      c.classList.add('provers-drawn'); c.addEventListener('click', () => Card.flip(c)); deckc.append(c);
      if (!quiet) {
        const m = minis.get(n.id), T = 340;
        Card.flight(c, m && m.getBoundingClientRect(), { duration: T - 20 }); Card.flip(c, 'back');
        /* the turn is the card's own, played in the time of the flight */
        c.classList.add('is-quick');
        c.getAnimations({ subtree: true }).forEach(an => { const tm = an.effect && an.effect.getComputedTiming(), end = tm ? tm.endTime : 0; if (end > T) an.updatePlaybackRate(end / T); });
        setTimeout(() => c.classList.remove('is-quick'), T + 40);
      }
      actions(n);
      /* the buttons come when the card has landed: none is drawn under a card in flight */
      if (!quiet) decka.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120, delay: 340, fill: 'backwards' });
    }
    function step(d) { const i = order.findIndex(x => x.id === cur.s); if (i < 0) return; const n = order[(i + d + order.length) % order.length]; App.go(H('not-run/' + App.slug(n.reason), { s: n.id }), { replace: true }); }
    reasonLit(); draw(false);
    /* the reason of the address is brought in sight, unless the frame puts the reader back where they were */
    if (cur.reason && !cur.s && !(how && (how.pop || (how.first && how.y != null)))) { const s = $(`.provers-reason[data-reason="${CSS.escape(cur.reason)}"]`, root); if (s) setTimeout(() => App.scrollTo(s, false, { block: 'center' }), 0); }
    /* the pile opens: its cards are dealt to their reasons, in reading order, with the page (the last has landed within
       half a second). Where no pile is on screen (a narrow window) there is nothing to deal from: they come with their rows */
    const pr = pile.getBoundingClientRect(), dealt = pr.width > 0 && !cur.s;
    if (dealt && !App.reduced) { const step = Math.min(14, 220 / Math.max(1, minis.size)); let i = 0; minis.forEach(c => { const b = c.getBoundingClientRect(); Card.flight(c, { left: pr.left + pr.width / 2 - b.width / 2, top: pr.top + pr.height * .3 - b.height / 2, width: b.width, height: b.height }, { delay: i++ * step, duration: 260, entrance: true }); }); }
    App.reveal($$(`.provers-lede, .provers-more, .provers-reason > header, .provers-def${dealt ? '' : ', .provers-minis'}`, root), { stagger: 18, y: 6 });
    App.keys({ ArrowRight: () => { if (cur.s) step(1); else return false; }, ArrowLeft: () => { if (cur.s) step(-1); else return false; }, f: () => { if (held) Card.flip(held); else return false; } });
    return {
      update(np, route, how) {
        const was = cur, at = document.activeElement, onAct = decka.contains(at); cur = np; reasonLit();
        if (was.s !== np.s) { draw(true);
          /* the keys follow the eye: the card drawn, or, once it is put back, its small card */
          if (np.s && held && !onAct) held.focus({ preventScroll: true });
          else if (!np.s && was.s && minis.get(was.s)) minis.get(was.s).focus({ preventScroll: true }); }
        if (np.reason && np.reason !== was.reason && !np.s && !(how && how.pop)) { const s = $(`.provers-reason[data-reason="${CSS.escape(np.reason)}"]`, root); if (s) App.scrollTo(s, true, { block: 'center' }); } },
    };
  }

  /* =====================================================================================================
     a model's card, and its serving figures
     ===================================================================================================== */
  function model(stage, p, from) {
    let cur = p, card = null; const B = App.board;
    /* no model at this address: the frame's page for it, in one column; another address mounts the view again */
    if (!App.rung(p.id)) { stage.append(App.lost('No model at this address', '#/m/' + (p.id || ''))); return { update() { return false; } }; }
    const root = el(`<div class="page provers provers-mv"><a class="crumb" href="#/">Provers</a><div class="provers-mg"><div class="provers-mheld hand-size"></div><div class="provers-mbody"></div></div></div>`);
    stage.append(root);
    const list = a => (a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : String(a[0]));
    const turnM = () => { Card.flip(card); const b = $('.provers-mturn', root); if (b) b.setAttribute('aria-pressed', card.dataset.side === 'back' ? 'true' : 'false'); };
    const heldBox = $('.provers-mheld', root), body = $('.provers-mbody', root);
    const near = d => { const i = B.rungs.findIndex(r => r.id === cur.id); return i < 0 ? null : B.rungs[i + d] || null; };
    function draw(first) {
      const r = App.rung(cur.id);
      App.inked(root, r);
      if (card && card.isConnected) { Card.update(card, r); Card.flip(card, 'front'); card.dataset.key = 'model:' + r.id; $('.provers-mturn', heldBox).setAttribute('aria-pressed', 'false'); }
      else { card = Card.create('model', r, { size: 'hand' }); card.dataset.key = 'model:' + r.id; card.addEventListener('click', turnM);
        const acts = el(`<div class="provers-acts"><button type="button" class="btn provers-mturn" aria-pressed="false">${App.icon.turn}<span>Turn over</span></button><div class="seg"><a class="btn" data-near="-1" href="#/"></a><a class="btn" data-near="1" href="#/"></a></div></div>`);
        $('.provers-mturn', acts).addEventListener('click', turnM); heldBox.append(card, acts); }
      [-1, 1].forEach(d => { const a = $(`[data-near="${d}"]`, heldBox), o = near(d); a.hidden = !o; if (o) { a.setAttribute('href', H('m/' + o.id)); a.innerHTML = d < 0 ? `${App.icon.back}<span>${esc(short(o.model))}</span>` : `<span>${esc(short(o.model))}</span>${App.icon.arrow}`; a.setAttribute('aria-label', (d < 0 ? 'The larger model, ' : 'The smaller model, ') + short(o.model)); } });
      const sv = r.serving, g = val(sv.gpu_s), pg = val(sv.prompt_gpu_s), rg = val(sv.reply_gpu_s), cause = sv.cause || 'not measured';
      let html = `<h1 class="h1" tabindex="-1" data-autofocus>${esc(r.model)}</h1><p class="label provers-mmeta">${esc(r.publisher || '')}, ${esc(IP.params(r.parameters_total))} parameters${r.parameters_active && r.parameters_active !== r.parameters_total ? `, ${esc(IP.params(r.parameters_active))} active in a reply` : ''}</p>`;
      /* one reply; where the board holds them, its two sides to scale; a side with no record says so */
      html += `<section class="provers-sec"><h2 class="h3">Serving one reply</h2>`;
      if (g == null) html += `<p class="provers-nilp">${nilFig('not measured')}<span class="label">${esc(cause)}</span></p>`;
      else {
        const split = pg != null && rg != null, fa = split ? `flex:${(pg * 1e4).toFixed(0)} 1 0` : 'flex:1 1 0', fb = split ? `flex:${(rg * 1e4).toFixed(0)} 1 0` : 'flex:1 1 0';
        html += `<p class="label">GPU time, ${IP.request.prompt_tokens} prompt tokens and ${IP.request.output_tokens} reply tokens</p>`;
        if (split) html += `<div class="provers-two" aria-hidden="true"><i style="${fa}"></i><i style="${fb}"></i></div>`;
        else html += `<p class="provers-nilp">${fig(Card.fmt.gpus(g))}</p>`;
        /* the two sides of serving: to scale when the board holds both; one line when it holds neither */
        if (pg == null && rg == null) html += `<p class="label provers-nos">Reading the prompt, writing the reply: not measured</p>`;
        else html += `<dl class="provers-split"><div style="${fa}"><dt class="label">Reading the prompt</dt><dd>${pg == null ? nilFig('not measured') : fig(Card.fmt.gpus(pg))}</dd></div>
          <div style="${fb}"><dt class="label">Writing the reply</dt><dd>${rg == null ? nilFig('not measured') : fig(Card.fmt.gpus(rg))}</dd></div></dl>`;
      }
      html += `</section>`;
      /* the serving ladder: replies per GPU-second by replies served at once. Drawn when the board holds it */
      if (sv.ladder && sv.ladder.length) { const mx = Math.max(...sv.ladder.map(l => l.replies_per_gpu_s));
        html += `<section class="provers-sec"><h2 class="h3">Replies served at once</h2><p class="label">Replies per GPU-second${sv.gpus ? `, on ${esc(sv.gpus)} × ${esc(sv.gpu_model)}` : ''}</p><ol class="provers-lad" style="--n:${sv.ladder.length}">${sv.ladder.map(l => { const on = l.concurrency === sv.concurrency;
          return `<li class="${on ? 'is-on' : ''}"${on ? ' aria-current="true"' : ''}><span class="provers-lv">${esc(IP.sig(l.replies_per_gpu_s))}</span><i style="--f:${(l.replies_per_gpu_s / mx).toFixed(4)}"></i><span class="provers-lc">${esc(whole(l.concurrency))}</span>${on ? '<span class="provers-lf label">full load</span>' : ''}</li>`; }).join('')}</ol></section>`; }
      /* the share of same tokens: the model's standard copies, and the provers run on it, on one line each. Drawn when one has a figure */
      const copies = Card.copies(r).map(c => ({ name: c.name, pct: c.percent, bits: c.bits }));
      const provs = r.systems.filter(s => s.fidelity && s.fidelity.percent != null).map(s => ({ name: s.name, pct: s.fidelity.percent, s })), nof = r.systems.filter(s => !(s.fidelity && s.fidelity.percent != null));
      if (copies.length || provs.length) { const rowsF = [...copies, ...provs].sort((a, b) => b.pct - a.pct), lo = Math.min(60, Math.floor(Math.min(...rowsF.map(x => x.pct)) / 10) * 10), at = v => ((v - lo) / (100 - lo) * 100).toFixed(2), ticks = []; for (let v = lo; v <= 100; v += 10) ticks.push(v);
        html += `<section class="provers-sec"><h2 class="h3">Same tokens as the original${copies.length ? `, beside ${copies.length > 1 ? 'copies' : 'a copy'} at ${esc(list(copies.map(c => c.bits)))} bits` : ''}</h2>`;
        /* the drawing of a prover's page: a square on a dotted line, the prover's full in the model's ink, the copies hollow */
        html += `<p class="label">Reply tokens that match the original model’s, from ${lo} % to 100 %</p><ul class="provers-fid" style="--ticks:${ticks.length - 1}"><li class="provers-fax" aria-hidden="true"><span></span><span></span><span class="provers-ft">${ticks.map((v, i) => `<em class="${i === 0 ? 'is-start' : i === ticks.length - 1 ? 'is-end' : ''}" style="left:${at(v)}%">${v} %</em>`).join('')}</span></li>${rowsF.map(x => `<li class="${x.s ? 'is-prover' : ''}">${x.s ? `<a class="provers-fn" href="${H('p/' + x.s.id + '/fidelity')}" title="${esc(x.name)}" aria-label="${esc(x.name)}">${esc(x.name)}</a>` : `<span class="provers-fn">${esc(x.name)}</span>`}${fig(App.pct(x.pct))}<span class="provers-ft"><i style="left:${at(x.pct)}%"></i></span></li>`).join('')}</ul>`;
        if (nof.length) html += `<p class="label provers-nof">Not measured: ${nof.map(s => esc(s.name)).join(', ')}</p>`;
        html += `</section>`; }
      html += `<section class="provers-sec"><h2 class="h3">${r.systems.length ? 'Provers run on it' : 'No prover run yet'}</h2><div class="provers-on"></div></section>`;
      body.innerHTML = html;
      r.systems.forEach(s => { const c = Card.create('prover', s, { size: 'mini' }); c.dataset.key = App.key('card', s.id); c.addEventListener('click', () => App.open(s.id, c)); $('.provers-on', body).append(c); });
      if (!first) { App.reveal($$('.provers-mbody > *', root), { stagger: 20, y: 6 }); grow(); }
    }
    /* the bars of the serving ladder grow from their foot, all within 370 ms */
    const grow = () => { if (!App.reduced && !App.still) $$('.provers-lad i', body).forEach((b, i) => b.animate([{ transform: 'scaleY(0)' }, { transform: 'none' }], { duration: 260, delay: i * 12, easing: 'cubic-bezier(.22,.82,.24,1)', fill: 'backwards' })); };
    draw(true);
    App.reveal($$('.provers-mbody > *, .provers-acts', root), { stagger: 22, y: 8 });
    grow();
    const stepTo = d => { const o = near(d); if (o) App.go(H('m/' + o.id), { replace: true }); else return false; };
    App.keys({ f: () => { if (card) turnM(); }, ArrowLeft: () => stepTo(-1), ArrowRight: () => stepTo(1) });
    return { update(np) {
      if (!App.rung(np.id)) return false;
      const at = document.activeElement, k = at && at.dataset ? at.dataset.near : null, lost = !at || at === document.body || body.contains(at) || at === stage; cur = np; draw(false);
      if (k) { const a = $(`[data-near="${k}"]`, heldBox); if (a && !a.hidden) a.focus({ preventScroll: true }); else if (card) card.focus({ preventScroll: true }); }
      else if (lost) { const h = $('h1', body); if (h) h.focus({ preventScroll: true }); }       /* the title was drawn again: the keys stay on it */
    } };
  }

  /* =====================================================================================================
     the views
     ===================================================================================================== */
  App.view('provers', {
    place: 'provers',
    match(route) { if (route.path.length) return null; const o = route.q.get('order'), m = route.q.get('open'); return { order: ORDER[o] ? o : 'board', open: m && App.rung(m) ? m : null }; },
    canon(p) { return H('', { order: p.order === 'board' ? null : p.order, open: p.open }); },
    mount: home,
    title() { return 'Provers'; },
    up(p) { return p.open ? H('', { order: p.order === 'board' ? null : p.order }) : null; },
    finder() {
      const out = [{ label: 'By model', kind: 'place', href: '' }, { label: 'On two axes', kind: 'place', href: 'axes/size/proving' }, { label: 'Side by side', kind: 'place', href: 'side' }];
      YS.forEach(k => out.push({ label: `${MEAS[k].name} by model size`, kind: 'place', href: `axes/size/${k}`, sub: 'On two axes', keys: MEAS[k].cap }));
      return out;
    },
  });
  App.view('provers-axes', {
    place: 'provers',
    match(route) { if (route.path[0] !== 'axes') return null; let y = YS.includes(route.path[2]) ? route.path[2] : 'proving', x = XS.includes(route.path[1]) ? route.path[1] : 'size'; if (x === y) x = 'size'; return { x, y }; },
    canon(p) { return H('axes/' + p.x + '/' + p.y); },
    mount: axes,
    title(p) { return `${MEAS[p.y].name} by ${MEAS[p.x].name.toLowerCase()}`; },
    up() { return H(''); },
  });
  App.view('provers-side', {
    place: 'provers',
    match(route) { if (route.path[0] !== 'side') return null; const ok = id => (id && App.system(id) ? id : null); let a = ok(route.path[1]), b = ok(route.path[2]); if (a && a === b) b = null; return { a, b, back: route.q.get('back') === '1' }; },
    canon(p) { return H(sidePath(p.a, p.b), { back: p.back ? 1 : null }); },
    mount: side,
    title(p) { const a = App.system(p.a), b = App.system(p.b); return a && b ? `${a.name} and ${b.name}, side by side` : 'Side by side'; },
    up() { return H(''); },
  });
  App.view('provers-not-run', {
    place: 'provers',
    /* a card drawn is under its own reason; a reason the board does not hold is dropped */
    match(route) { if (route.path[0] !== 'not-run') return null; const s = route.q.get('s'), n = s && App.board.notRun.find(x => x.id === s), r = route.path[1];
      return { reason: n ? App.slug(n.reason) : r && App.board.notRun.some(x => App.slug(x.reason) === r) ? r : null, s: n ? n.id : null }; },
    canon(p) { return H('not-run' + (p.reason ? '/' + p.reason : ''), { s: p.s }); },
    mount: notRun,
    title(p) { const n = p.s && App.board.notRun.find(x => x.id === p.s); return n ? `${n.name}, not run` : 'Systems not run'; },
    up(p) { return p.s ? putBack(p) : H(''); },
  });
  App.view('provers-model', {
    place: 'provers',
    match(route) { return route.path[0] === 'm' ? { id: route.path[1] || '' } : null; },
    mount: model,
    title(p) { const r = App.rung(p.id); return r ? r.model : 'No model at this address'; },
    up() { return H(''); },
  });
})();
