/* core.js: the frame. window.App. Needs data/ip.js and data/view.js (window.IP and window.VIEW, written by the site
   build) and js/card.js.

   THE API A VIEW USES (the whole list; nothing else of this file is meant to be reached)

   Views
     App.view(name, {place, match, mount, title, finder, up})      register a view
         App.view('prover', {
           place: 'provers',                                        // which place of the bar is lit: 'provers' | 'learn' | 'rules'
           match(route) { return route.path[0] === 'p' ? {id: route.path[1], section: route.path[2]} : null },
           mount(stage, params, from) { ...; return {update(params, route) {}, unmount() {}} },
           title(params) { return App.system(params.id).name },     // document.title and the finder
           finder() { return [{label: 'Cost', kind: 'FlashProve', href: App.prover('flashprove', 'cost')}] },
           up(params) { return App.href('') },                      // where Esc and the way back lead
           canon(params, route) { return App.prover(params.id) },   // optional: the address as the view reads it
         })
         mount builds into `stage` (already empty). `from` is the route left, or null. Without update(), or when
         update() returns false, new params mount the view again.
         On a mount the frame flies every element whose data-key was on screen before (the card as the shared element),
         scrolls to the top (or back to where the reader was, on Back) and moves focus to [data-autofocus] or the stage.
         On an update the view moves its own pieces (App.move) and its own scroll.

   Routes (every state has a URL)
     App.route                          {path: ['p','flashprove','cost'], q: URLSearchParams, key: 'p/flashprove/cost'}
     App.href(path [, query])           App.href('p/flashprove/cost'), App.href(['learn', 3], {prover: 'sash'}) -> '#/learn/3?prover=sash'
     App.go(href [, {replace, from}])   App.go(App.prover('sash')); {from: el} names the element the reader acted on
     App.back()                         one step up: the view's up(), else Provers
     App.prover(id [, section])         '#/p/flashprove/cost'        <a href="${App.prover(s.id, 'cost')}">
     App.model(id)                      '#/m/llama-4-maverick'
     App.side(a, b)                     '#/side/flashprove/sash'
     App.notRun([reason])               '#/not-run/licence'
     App.learn([step [, prover]])       '#/learn/proof?prover=sash'  <a class="lnk" href="${App.learn('proof', s.id)}">
     App.rule(section [, item])         '#/rules/checks/model'       <a class="lnk" href="${App.rule('checks', 'model')}">
     App.term(word)                     '#/glossary/further-reply'   <a class="term" href="${App.term('further reply')}">
     App.slug(text)                     'Verify without weights' -> 'verify-without-weights'
     A plain <a href="#/..."> works too: the frame takes the click.

   The board (never typed: read from IP)
     App.board                          {rungs, systems, notRun}; a system knows its model as s.rungRef
     App.system(id)   App.rung(id)      a record, or null
     App.ink(rungOrId)                  the model's ink, '#9a7bff'; also on :root as --ink-<model id, dots as dashes>
     App.inked(el, rungOrId)            sets --m on el to that ink (base.css pieces read --m)

   The card (js/card.js is window.Card: its own list is at the top of that file. A view uses it directly:
             Card.create(kind, data, {size, side}), Card.flip, Card.update, Card.deal, Card.reorder, Card.size,
             Card.fmt (one formatter a quantity, for every view: mb, s, gpuh, gpus, pct, rate, x), Card.copies, Card.nth,
             Card.part / Card.mark / Card.show for the parts of the print, and the 'ipc:part' event.
             The two calls below add the key that lets a prover's card travel, and the way in.)
     App.card(system [, opts])          a prover's card with data-key and a click that opens its page
                                        App.card(s, {size: 'table'}); opts.open: false leaves the click to the caller
     App.key(kind, id)                  'card:flashprove', the data-key of a shared element
     App.open(id [, fromEl])            go to a prover's page, the card flying from fromEl

   Motion (all quiet under prefers-reduced-motion; tokens --d1..--d4, --e-out, --e-io in base.css)
     App.move(el, fn)                   run fn (a DOM change); el and every element that keeps its data-key travel
                                        from where they were: App.move(null, () => list.append(...cards))
     App.roll(el, text)                 the element's text rolls to another: App.roll(figEl, IP.sig(v))
     App.reveal(els [, {stagger, y}])   staggered arrival: App.reveal(stage.querySelectorAll('.row'))
     App.scrollTo(y | el [, smooth, o]) the page scrolled to a place in at most 420 ms; the reader's wheel or key takes over
     App.reduced                        true when motion is to stay quiet

   Keys and the finder
     App.keys({f: fn, ArrowRight: fn})  keys for the mounted view (cleared when it leaves); not heard while typing
     App.finder.add(entries)            [{label, kind, href, sub, keys, card: {kind: 'prover', id}}]; also a view's finder()
     App.finder.open([text])   App.finder.close()      Back closes the finder too: it holds one step of the history while open

   Small helpers
     App.esc(text)                      HTML-escape
     App.el(html)                       one element from a string
     App.fig(text)                      '18.78 MB' -> '<span class="fig"><b>18.78</b><i>MB</i></span>' (a figure with its unit)
     App.standing(system)               '<span class="standing is-green">Passed</span>'
     App.grade(criterion [, 'is-l'])    a grade as the card prints it: its cell and its word (base.css .mark, .cell)
     App.state(check)                   a check's state the same way: Passed, Failed, Not decided
     App.cell(inkClasses)  App.mark(word, inkClasses)  App.gradeInk(criterion)  App.checkInk(check)
     App.reading(system, criterionId)   true when that grade rests on our reading (VIEW rows[].glyph[].reading): print "our reading"
     App.copyLink(button)               copies this address and says so in the button for two seconds
     App.words(text)                    the site's text with its retired words changed (glyph, petal, Level 1, rung, system page,
                                        "the level's", "the level file", "this row")
     App.retire(root)                   the same, for every text node already under root
     App.start()                        called once, by js/start.js
*/
(function () {
  'use strict';
  const IP = window.IP, Card = window.Card;
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const el = html => { const t = document.createElement('template'); t.innerHTML = String(html).trim(); return t.content.firstElementChild; };
  const val = o => (o && typeof o === 'object' && 'v' in o) ? o.v : o;
  const slug = t => String(t == null ? '' : t).toLowerCase().normalize('NFKD').replace(/[^a-z0-9.]+/g, '-').replace(/^-+|-+$/g, '');
  const mq = matchMedia('(prefers-reduced-motion: reduce)');
  const App = window.App = {};
  Object.defineProperty(App, 'reduced', { get: () => mq.matches });
  App.esc = esc; App.el = el; App.slug = slug;

  /* ================= the board ================= */
  const rungs = IP.rungs.map(r => { const c = Object.assign({}, r); c.systems = r.systems.map(s => Object.assign({}, s, { rungRef: c })); return c; });
  const systems = rungs.flatMap(r => r.systems);
  App.board = { rungs, systems, notRun: IP.not_run };
  App.system = id => systems.find(s => s.id === id) || null;
  App.rung = id => rungs.find(r => r.id === id) || null;
  App.ink = r => Card.ink(typeof r === 'string' ? App.rung(r) : r && r.rungRef ? r.rungRef : r);
  App.inked = (node, r) => { node.style.setProperty('--m', App.ink(r)); return node; };
  rungs.forEach(r => document.documentElement.style.setProperty('--ink-' + r.id.replace(/\./g, '-'), App.ink(r)));

  /* ================= routes ================= */
  function parse(hash) {
    const h = String(hash || '').replace(/^#\/?/, ''), i = h.indexOf('?');
    const q = new URLSearchParams(i < 0 ? '' : h.slice(i + 1));
    const path = (i < 0 ? h : h.slice(0, i)).split('/').filter(Boolean).map(p => { try { return decodeURIComponent(p); } catch (e) { return p; } });
    return { path, q, key: path.join('/') };
  }
  function build(path, query) {
    const p = (Array.isArray(path) ? path : String(path || '').replace(/^#?\/?/, '').split('/')).filter(x => x !== '' && x != null).map(x => encodeURIComponent(x).replace(/%2C/gi, ','));
    const q = new URLSearchParams(query instanceof URLSearchParams ? query.toString() : typeof query === 'string' ? query.replace(/^\?/, '') : '');
    if (query && typeof query === 'object' && !(query instanceof URLSearchParams)) for (const k in query) if (query[k] != null && query[k] !== '') q.set(k, query[k]);
    const s = q.toString();
    return '#/' + p.join('/') + (s ? '?' + s : '');
  }
  /* any '#/…' string or path comes back whole */
  App.href = (path, query) => {
    if (typeof path === 'string' && path.includes('?') && query == null) { const r = parse(path); return build(r.path, r.q); }
    return build(path, query);
  };
  App.prover = (id, section) => App.href(['p', id, section]);
  App.model = id => App.href(['m', id]);
  App.side = (a, b) => App.href(['side', a, b]);
  App.notRun = reason => App.href(['not-run', reason ? slug(reason) : null]);
  App.learn = (step, prover) => App.href(['learn', step], prover ? { prover } : null);
  App.rule = (section, item) => App.href(['rules', ...String(section || '').split('/'), item]);
  App.term = word => App.href(['glossary', word ? slug(word) : null]);
  App.key = (kind, id) => kind + ':' + id;

  /* ================= views and the stage ================= */
  const views = [], places = { provers: '', learn: 'learn', rules: 'rules' };
  let stage, current = null, keymap = null, depth = 0, acted = null, actedAt = 0, skipPop = 0;
  App.route = parse(location.hash);
  App.view = (name, def) => { views.push({ name, def }); };
  App.keys = map => { keymap = Object.assign(keymap || {}, map); return () => { for (const k in map) if (keymap && keymap[k] === map[k]) delete keymap[k]; }; };

  const near = r => r.width > 0 && r.bottom > -200 && r.top < innerHeight + 200 && r.right > -200 && r.left < innerWidth + 200;
  /* where every keyed element is, before a change */
  function snapshot() {
    const m = new Map(), all = new Set();
    m.all = all;                                                   /* every keyed element that was there, in sight or not */
    for (const n of $$('[data-key]')) {
      all.add(n);
      const r = n.getBoundingClientRect(); if (!near(r)) continue;
      const k = n.dataset.key, was = m.get(k), mine = acted && Date.now() - actedAt < 1200 && (acted === n || n.contains(acted));
      /* the one the reader acted on is where the element leaves from; else the first one on the stage */
      if (!was || mine) m.set(k, { rect: r, el: n, mine });
    }
    return m;
  }
  function travel(node, from, opts) {
    if (App.reduced || !from || !node.isConnected) return null;
    if (node.classList.contains('ipc')) return Card.flight(node, from, opts);
    const to = node.getBoundingClientRect(); if (!to.width || !near(to)) return null;
    const dx = from.left - to.left, dy = from.top - to.top, sx = from.width / to.width, sy = from.height / to.height;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(sx - 1) < .01 && Math.abs(sy - 1) < .01) return null;
    return node.animate([{ transformOrigin: '0 0', transform: `translate(${dx}px,${dy}px) scale(${sx},${sy})` }, { transformOrigin: '0 0', transform: 'none' }],
      { duration: Math.round(Math.min(360, 200 + Math.hypot(dx, dy) * .16)), easing: 'cubic-bezier(.22,.82,.24,1)' });
  }
  /* a card that lands as its small form (a mark on a chart, a plate): the card itself goes there and gives way to the small one */
  const isSmall = n => n.dataset.size === 'mini' || n.dataset.size === 'plate';
  function morph(node, was) {
    const from = was.rect, to = node.getBoundingClientRect();
    const g = was.el.cloneNode(true), s = to.width / from.width, D = 340;
    g.removeAttribute('data-key'); g.removeAttribute('data-autofocus'); g.inert = true; g.setAttribute('aria-hidden', 'true');
    g.style.cssText = `position:fixed;left:${from.left}px;top:${from.top}px;margin:0;z-index:80;pointer-events:none;--card-w:${from.width}px;transform-origin:0 0`;
    document.body.append(g);
    const end = () => g.remove();
    const an = g.animate([{ transform: 'none', opacity: 1 }, { opacity: 1, offset: .6 }, { transform: `translate(${to.left - from.left}px,${to.top - from.top}px) scale(${s})`, opacity: 0 }], { duration: D, easing: 'cubic-bezier(.5,0,.2,1)' });
    an.onfinish = end; an.oncancel = end;
    node.animate([{ opacity: 0 }, { opacity: 0, offset: .55 }, { opacity: 1 }], { duration: D });
  }
  /* after a change: one element a key takes the journey. A card at full size first, then a small one (a mark on a chart,
     a plate at the head of a column). */
  function land(snap, skip, guard) {
    if (App.reduced) return;
    const rank = n => (isSmall(n) ? 1 : 0), best = new Map();
    for (const n of $$('[data-key]', stage)) {
      const k = n.dataset.key, was = snap.get(k); if (!was || (skip && skip.has(n))) continue;
      if (!near(n.getBoundingClientRect())) continue;
      const b = best.get(k); if (!b || rank(n) < rank(b)) best.set(k, n);
    }
    /* guard: a card that lands on the stage after a change of address takes no pointer click until it has landed */
    best.forEach((n, k) => { const was = snap.get(k); if (isSmall(n) && was.el.classList.contains('ipc') && !isSmall(was.el)) morph(n, was); else travel(n, was.rect, guard && !isSmall(n) && was.el !== n ? { guard: true } : null); });
  }
  App.move = (node, fn) => {
    const list = node ? [].concat(node instanceof NodeList ? [...node] : node) : [], first = new Map(list.map(n => [n, n.getBoundingClientRect()]));
    const snap = snapshot();
    if (fn) fn();
    list.forEach(n => travel(n, first.get(n)));
    land(snap, new Set(list));
  };

  function titleOf(v, params) { try { return (v.def.title && v.def.title(params)) || ''; } catch (e) { return ''; } }
  function render(opts) {
    opts = opts || {};
    let route = parse(location.hash); const prev = App.route;
    let found = null;
    for (const v of views) { let p = null; try { p = v.def.match(route); } catch (e) { console.error(e); } if (p) { found = { v, p }; break; } }
    if (!found) found = { v: lost, p: { key: route.key } };
    /* an address a view reads another way than it is written (a measure it does not have, a prover it does not know) is
       rewritten as the view reads it: def.canon(params, route) gives the address, and the history keeps one entry */
    if (found.v.def.canon) { let want = null; try { want = found.v.def.canon(found.p, route); } catch (e) { console.error(e); }
      if (want && want !== build(route.path, route.q)) { history.replaceState(history.state, '', location.pathname + location.search + want); route = parse(want); } }
    App.route = route;
    syncURL();
    const snap = snapshot();
    let same = !!(current && current.v === found.v && current.handle && typeof current.handle.update === 'function');
    /* update() may answer false: "not mine, mount me again" */
    if (same) { try { if (current.handle.update(found.p, route) === false) same = false; } catch (e) { console.error(e); } current.p = found.p; }
    if (!same) {
      if (current && current.handle && current.handle.unmount) { try { current.handle.unmount(); } catch (e) { console.error(e); } }
      keymap = null;
      stage.replaceChildren(); stage.className = 'stage view-' + found.v.name; stage.removeAttribute('style');
      let handle = null; try { handle = found.v.def.mount(stage, found.p, opts.first ? null : prev) || {}; } catch (e) { console.error(e); stage.append(el(`<p class="label">This view could not be drawn.</p>`)); }
      current = { v: found.v, p: found.p, handle };
    }
    const t = titleOf(found.v, found.p); document.title = (t ? t + ', ' : '') + 'Inference Proofs';
    bar.place(found.v.def.place || null, false, route);
    if (!same) {
      const y = opts.pop && history.state && history.state.y ? history.state.y : 0;
      window.scrollTo(0, y);
      land(snap, null, true);
      /* the keys start where the eye is: the card that has just flown home from its page; else the view's own choice when it
         is in sight; else the stage (a reader brought back down a page) */
      if (!opts.first) {
        const seen = n => { if (!n) return false; const r = n.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight; };
        const home = prev && prev.path[0] === 'p' && prev.path[1] && route.path[0] !== 'p' ? $$('[data-key]', stage).find(n => n.dataset.key === App.key('card', prev.path[1]) && !n.disabled && n.tabIndex >= 0) : null;
        let f = seen(home) ? home : $('[data-autofocus]', stage) || stage;
        if (f !== stage && !seen(f)) f = stage;
        try { f.focus({ preventScroll: true }); } catch (e) { /* not focusable */ }
      }
    }
  }
  /* the address is always written one way */
  function syncURL() {
    const r = parse(location.hash), want = build(r.path, r.q);
    if (want !== (location.hash || '#/') && !(want === '#/' && !location.hash)) history.replaceState(history.state, '', location.pathname + location.search + want);
  }
  App.go = (href, opts) => {
    opts = opts || {};
    if (opts.from) { acted = opts.from; actedAt = Date.now(); }
    const r = parse(href), want = build(r.path, r.q);
    /* a result picked in the finder: the finder's step of the history becomes the new address, so Back leads to the page it was opened on */
    const onFinder = finder.close(true, { keep: true });
    if (want === location.hash) { if (onFinder) finder.drop(); if (current && !opts.force) return; }
    else if (onFinder) history.replaceState({ d: ++depth }, '', location.pathname + location.search + want);
    else if (opts.replace) history.replaceState(history.state, '', location.pathname + location.search + want);
    else { saveScroll(); history.pushState({ d: ++depth }, '', location.pathname + location.search + want); }
    render({ replace: !!opts.replace });
  };
  App.back = () => {
    const up = current && current.v.def.up ? current.v.def.up(current.p) : null;
    if (up) return App.go(up);
    if (App.route.key !== '') App.go(App.href(''));
  };
  App.open = (id, from) => App.go(App.prover(id), { from });
  App.card = (s, opts) => {
    opts = opts || {}; if (typeof s === 'string') s = App.system(s);
    const c = Card.create('prover', s, opts); c.dataset.key = App.key('card', s.id);
    if (opts.open !== false) c.addEventListener('click', () => App.open(s.id, c));
    return c;
  };
  /* the page scrolled to a place in a time the frame chooses (the browser's own smooth scroll takes as long as it likes):
     App.scrollTo(y | element [, smooth [, {block: 'start' | 'center' | 'nearest', pad}]]). Returns the time it takes, in ms.
     The reader's wheel, touch or key takes over at once. */
  let scrollRaf = 0, scrollOff = null;
  App.scrollTo = (to, smooth, o) => {
    o = o || {}; cancelAnimationFrame(scrollRaf); if (scrollOff) scrollOff();
    let y = to;
    if (to instanceof Element) {
      const r = to.getBoundingClientRect(), top = (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bar-h')) || 56) + (o.pad == null ? 16 : o.pad), foot = innerHeight - 16;
      if (o.block === 'nearest') { if (r.top >= top && r.bottom <= foot) return 0; y = scrollY + (r.top < top || r.height > foot - top ? r.top - top : r.bottom - foot); }
      else if (o.block === 'center') y = scrollY + r.top + r.height / 2 - (top + foot) / 2;
      else y = scrollY + r.top - top;
    }
    y = Math.max(0, Math.min(Math.round(y), document.documentElement.scrollHeight - innerHeight));
    const y0 = scrollY, dist = Math.abs(y - y0);
    if (!smooth || App.reduced || dist < 2) { window.scrollTo(0, y); return 0; }
    const D = Math.round(Math.min(420, 200 + dist * .1)), t0 = performance.now(), evs = ['wheel', 'touchstart', 'keydown', 'pointerdown'];
    const stop = () => { cancelAnimationFrame(scrollRaf); if (scrollOff) scrollOff(); };
    scrollOff = () => { evs.forEach(e => removeEventListener(e, stop, true)); scrollOff = null; };
    evs.forEach(e => addEventListener(e, stop, { capture: true, passive: true }));
    const step = now => { const t = Math.min(1, (now - t0) / D), k = 1 - Math.pow(1 - t, 3); window.scrollTo(0, y0 + (y - y0) * k); if (t < 1) scrollRaf = requestAnimationFrame(step); else if (scrollOff) scrollOff(); };
    scrollRaf = requestAnimationFrame(step);
    return D;
  };
  let scrollT = 0;
  const saveScroll = () => { try { history.replaceState(Object.assign({}, history.state, { y: Math.round(scrollY) }), ''); } catch (e) { /* file: */ } };

  /* a view for an address nothing answers */
  const lost = { name: 'lost', def: { title: () => 'Nothing here', mount(st, p) {
    st.append(el(`<div class="page"><a class="crumb" href="#/">Provers</a><h1 class="h1" data-autofocus tabindex="-1">Nothing at this address</h1><p class="label">${esc('#/' + p.key)}</p></div>`));
  } } };

  /* ================= small pieces ================= */
  /* retired words, changed when drawn: the stored text stays the site's. glyph and petal are criteria and criterion,
     Level 1 is the ladder, a rung is a model, a system page is a prover's page. */
  const WORDS = [
    [/The glyph is a five-petal summary showing/g, 'The five criteria show'],
    [/The petals are never summed into a single score, and the glyph never changes/g, 'The criteria are never summed into a single score, and they never change'],
    [/Each petal's exact criteria live on the checks page/g, "Each criterion's exact rules are in Rules, under Criteria and grades"],
    [/\b([Tt])he glyph (shows|grades|records|never changes)\b/g, (m, t, v) => `${t}he criteria ${v === 'shows' ? 'show' : v === 'grades' ? 'grade' : v === 'records' ? 'record' : 'never change'}`],
    [/\bThe petals are\b/g, 'The criteria are'],
    [/\bGlyph grading rules\b/g, 'The grading rules of the criteria'],
    [/\ba glyph grade\b/g, "a criterion's grade"], [/\bA petal grade\b/g, 'A grade'],
    [/\b(?:glyph|Level 1) petal\b/g, 'criterion'],
    [/\bfive-petal\b/g, 'five-criterion'],
    [/\bpetals\b/g, 'criteria'], [/\bPetals\b/g, 'Criteria'], [/\bpetal\b/g, 'criterion'], [/\bPetal\b/g, 'Criterion'],
    [/\bglyph\b/g, 'criteria'], [/\bGlyph\b/g, 'Criteria'],
    [/\bmodel rung\b/g, 'model'], [/\brungs\b/g, 'models'], [/\brung\b/g, 'model'],
    [/\bLevel 1's\b/g, "the ladder's"],
    [/\b(every|any) Level 1 model\b/gi, (m, a) => `${a} model on the ladder`],
    [/\ba Level 1 model configuration\b/g, 'a configuration for a model on the ladder'],
    [/\bthe six Level 1 entry tests\b/g, 'the six entry tests of the ladder'],
    [/\bone Level 1 prompt\b/g, 'one prompt of the ladder'],
    [/\bAt Level 1\b/g, 'On the ladder'],
    [/\bFor Level 1 inference provers\b/g, 'For inference provers on the ladder'],
    [/\bEvery Level 1 (v[\d.]+) figure\b/g, 'Every $1 figure of the ladder'],
    [/(^|[.:] )Level 1\b/g, (m, a) => a + 'The ladder'],
    [/\bLevel 1\b/g, 'the ladder'],
    [/\bEach system page\b/g, "Each prover's page"], [/\b([Oo])n each system page\b/g, "$1n each prover's page"],
    [/\bSystem pages\b/g, 'Prover pages'], [/\b([Oo])n system pages\b/g, '$1n prover pages'],
    [/\b(a|the|A|The) system page\b/g, "$1 prover's page"],
    /* "the level" names nothing on this site, and a row is a prover's card here */
    [/\b([Tt])he level's\b/g, "$1he ladder's"], [/\b([Tt])he level file's\b/g, "$1he ladder file's"], [/\b([Tt])he level file\b/g, "$1he ladder's file"],
    [/\bwhich (the|each) row states\b/g, 'which $1 card states'],
    [/\b([Tt])his row's\b/g, "$1his prover's"], [/\b([Tt])his row\b/g, '$1his prover'], [/\bthe row's (files|weights|proved)\b/g, "this prover's $1"], [/\bthe row (states|runs)\b/g, 'this prover $1'],
  ];
  App.words = t => { t = String(t == null ? '' : t); for (const [re, to] of WORDS) t = t.replace(re, to); return t; };
  /* the same for text already in the page: every text node under root, but code and the names of links that leave the site */
  App.retire = root => {
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n;
    while ((n = tw.nextNode())) { const p = n.parentElement; if (!p || p.closest('code,pre,a[target="_blank"]')) continue; const t = App.words(n.nodeValue); if (t !== n.nodeValue) n.nodeValue = t; }
    return root;
  };
  /* a state ink on the night ground: the card's cell, and the word beside it (base.css .cell, .mark) */
  App.gradeInk = c => c.ink === 'green' ? 'is-green' : c.ink === 'amber' ? 'is-amber' + (c.step === 'amber_lower' ? ' is-lower' : '') : c.ink === 'red' ? 'is-red' + (c.grade === 'Not stated' ? ' is-open' : '') : 'is-hollow';
  App.checkInk = c => c.state === 'held' ? 'is-green' : c.state === 'failed' ? 'is-red' : 'is-hollow';
  App.cell = cls => `<i class="cell ${cls || 'is-hollow'}" aria-hidden="true"></i>`;
  App.mark = (word, cls, mod) => `<span class="mark${mod ? ' ' + mod : ''}">${App.cell(cls)}<b>${esc(word)}</b></span>`;
  App.grade = (c, mod) => App.mark(c.grade, App.gradeInk(c), mod);
  App.state = (c, mod) => App.mark(c.state === 'held' ? 'Passed' : c.state === 'failed' ? 'Failed' : 'Not decided', App.checkInk(c), mod);
  App.reading = (sys, cid) => Card.reading(sys, cid);
  /* a card to cite: the address of this state on the clipboard; the button says so for two seconds */
  App.copyLink = btn => {
    const r = parse(location.hash), url = location.origin + location.pathname + location.search + build(r.path, r.q);
    const said = btn && btn.textContent, done = ok => { if (!btn) return; clearTimeout(btn._copyT); btn.textContent = ok ? `Copied: ${IP.release.id}, runs to ${IP.release.date}` : 'Not copied'; btn._copyT = setTimeout(() => { btn.textContent = btn.dataset.said || said; }, 2000); };
    if (btn && !btn.dataset.said) btn.dataset.said = said;
    try { navigator.clipboard.writeText(url).then(() => done(true), () => done(false)); } catch (e) { done(false); }
    return url;
  };
  App.fig = (text, cls) => { const t = String(text), i = t.lastIndexOf(' '); return `<span class="fig${cls ? ' ' + cls : ''}"><b>${esc(i < 0 ? t.replace(/×$/, '') : t.slice(0, i))}</b>${i < 0 ? (/×$/.test(t) ? '<i class="x">×</i>' : '') : `<i>${esc(t.slice(i + 1))}</i>`}</span>`; };
  App.standing = s => `<span class="standing ${s.passed ? 'is-green' : 'is-hollow'}">${esc(s.standing)}</span>`;

  /* rolling numerals for any element: each column rolls the short way to its new character */
  App.roll = (node, text) => {
    text = String(text); const from = node.dataset.t != null ? node.dataset.t : node.textContent;
    node.dataset.t = text; node.setAttribute('aria-label', text);
    if (from === text) return;
    if (App.reduced || !node.isConnected) { node.textContent = text; return; }
    const token = node._roll = (node._roll || 0) + 1, lh = parseFloat(getComputedStyle(node).lineHeight) || parseFloat(getComputedStyle(node).fontSize) * 1.2;
    node.classList.add('roll'); node.innerHTML = [...text].map(c => `<span class="roll-c" aria-hidden="true">${c === ' ' ? '&nbsp;' : esc(c)}</span>`).join('');
    const cols = [...node.children], src = ' '.repeat(Math.max(0, text.length - from.length)) + from; let pending = 0;
    const done = () => { if (--pending <= 0 && node._roll === token) { node.classList.remove('roll'); node.textContent = text; } };
    cols.forEach((col, i) => {
      const a = src[src.length - text.length + i] || ' ', b = text[i]; if (a === b) return;
      const seq = [a];
      if (/\d/.test(a) && /\d/.test(b)) { const up = (+b - +a + 10) % 10, dn = (+a - +b + 10) % 10, step = up <= dn ? 1 : 9; let d = +a; while (d !== +b) { d = (d + step) % 10; seq.push(String(d)); } } else seq.push(b);
      col.innerHTML = `<span class="roll-z">${b === ' ' ? '&nbsp;' : esc(b)}</span><span class="roll-s">${seq.map(c => `<i style="height:${lh}px">${c === ' ' ? '&nbsp;' : esc(c)}</i>`).join('')}</span>`;
      pending++;
      const an = col.lastChild.animate([{ transform: 'translateY(0)' }, { transform: `translateY(-${(seq.length - 1) * lh}px)` }], { duration: 280 + seq.length * 22, delay: (cols.length - 1 - i) * 26, easing: 'cubic-bezier(.2,.85,.25,1.06)', fill: 'both' });
      an.onfinish = done; an.oncancel = done;
    });
    if (!pending) { node.classList.remove('roll'); node.textContent = text; }
  };
  App.reveal = (list, o) => {
    o = o || {}; list = list instanceof Element ? [list] : [...(list || [])]; if (App.reduced) return;
    const step = Math.min(o.stagger == null ? 28 : o.stagger, 260 / Math.max(1, list.length));
    list.forEach((n, i) => n.animate([{ opacity: 0, transform: `translateY(${o.y == null ? 10 : o.y}px)` }, { opacity: 1, transform: 'none' }], { duration: 260, delay: i * step, easing: 'cubic-bezier(.22,.82,.24,1)', fill: 'backwards' }));
  };

  /* ================= the bar ================= */
  const TS = cls => `<svg class="${cls}" viewBox="0 0 30 20" aria-hidden="true"><path fill="currentColor" d="M0 0h3.4v20H0zM7 6.4h6v7.2H7zM15 6.4h6v7.2h-6zM23 6.4h6v7.2h-6z"/></svg>`;
  const bar = {
    draw() {
      const b = $('#bar');
      /* what the build says about its own data (data/note.js): set for a preview on development sessions, null for a release */
      const note = window.NOTE && window.NOTE.tag ? `<span class="bar-note" title="${esc(window.NOTE.text || '')}">${esc(window.NOTE.tag)}</span>` : '';
      b.innerHTML = `<a class="lockup" href="#/" aria-label="Inference Proofs, the provers"><span>Inference</span>${TS('lockup-ts')}<span>Proofs</span></a>${note}
        <nav class="places" aria-label="Places"><a href="#/" data-place="provers">Provers</a><a href="#/learn" data-place="learn">Learn</a><a href="#/rules" data-place="rules">Rules</a><i class="places-on" aria-hidden="true"></i></nav>
        <a class="bar-who" href="#/about"><span>Who</span> <span>runs it</span></a>
        <div class="find"><svg class="find-i" viewBox="0 0 16 16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.6" d="M10.6 10.6 15 15M6.8 12.1a5.3 5.3 0 1 0 0-10.6 5.3 5.3 0 0 0 0 10.6Z"/></svg>
          <input id="find-in" type="text" role="combobox" aria-expanded="false" aria-controls="find-list" aria-autocomplete="list" autocomplete="off" spellcheck="false" placeholder="Find a prover, a rule, a word" aria-label="Find a prover, a model, a rule, a word"><kbd class="find-k" aria-hidden="true">/</kbd>
          <button class="find-x" type="button" aria-label="Close the finder"><kbd aria-hidden="true">esc</kbd><svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2 2 12" stroke="currentColor" stroke-width="1.6" fill="none"/></svg></button></div>`;
      addEventListener('resize', () => bar.place(bar.at, true));
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => bar.place(bar.at, true));
    },
    place(name, still, route) {
      bar.at = name; const on = $('.places-on'), who = $('.bar-who');
      if (route && who) { if (route.path[0] === 'about') who.setAttribute('aria-current', 'page'); else who.removeAttribute('aria-current'); }
      $$('.places a').forEach(a => { const is = a.dataset.place === name; a.classList.toggle('is-on', is); if (is) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
      const a = $('.places a.is-on');
      if (!a) { on.style.opacity = 0; return; }
      if (still || on.style.opacity === '0' || !on.style.opacity) { on.style.transition = 'none'; requestAnimationFrame(() => { on.style.transition = ''; }); }
      on.style.opacity = 1; on.style.transform = `translateX(${a.offsetLeft}px) scaleX(${a.offsetWidth / 100})`;
    },
  };

  /* ================= the finder ================= */
  const finder = App.finder = (function () {
    const extra = []; let index = null, isOpen = false, active = -1, items = [], lastFocus = null, entry = false;
    const GROUPS = [['prover', 'Provers'], ['model', 'Models'], ['check', 'Our checks'], ['criterion', 'Criteria'], ['rule', 'Rules'], ['learn', 'Learn'], ['term', 'Glossary'], ['not run', 'Systems not run'], ['place', 'Places']];
    function own() {
      const out = [];
      systems.forEach(s => out.push({ label: s.name, kind: 'prover', href: () => App.prover(s.id), sub: 'on ' + s.rungRef.model, keys: [s.rungRef.model, s.standing, s.repo || ''].join(' '), card: { kind: 'prover', data: s } }));
      rungs.forEach(r => out.push({ label: r.model, kind: 'model', href: () => App.model(r.id), sub: IP.params(r.parameters_total) + ' parameters', keys: r.publisher + ' ' + r.id, card: { kind: 'model', data: r } }));
      IP.not_run.forEach(n => out.push({ label: n.name, kind: 'not run', href: () => App.notRun(n.reason), sub: n.reason, keys: 'not run ' + n.reason }));
      [['Provers', ''], ['Learn', 'learn'], ['Rules', 'rules'], ['Who runs it', 'about', 'about who contact contest correction ties mandate'], ['Glossary', 'glossary'], ['Autoresearch', 'autoresearch'], ['Systems not run', 'not-run']].forEach(([label, path, keys]) => out.push({ label, kind: 'place', keys, href: () => App.href(path) }));
      return out;
    }
    function all() {
      if (index) return index;
      index = own();
      views.forEach(v => { if (v.def.finder) { try { (v.def.finder() || []).forEach(e => index.push(e)); } catch (e) { console.error(e); } } });
      extra.forEach(e => index.push(e));
      return index;
    }
    const hrefOf = e => typeof e.href === 'function' ? e.href() : App.href(e.href);
    /* a word of the query matches where a word begins (in the name, the keys, the kind); four letters or more also match inside a name */
    function score(e, words) {
      const label = e.label.toLowerCase(), hay = (e.label + ' ' + (e.keys || '') + ' ' + (e.sub || '') + ' ' + e.kind).toLowerCase(); let s = 0;
      for (const w of words) {
        const at = new RegExp('(^|[^a-z0-9])' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
        if (label.startsWith(w)) s += 0; else if (at.test(label)) s += 1; else if (w.length >= 4 && label.includes(w)) s += 2; else if (at.test(hay)) s += 4; else return -1;
      }
      return s;
    }
    function draw() {
      const box = $('#find-list'), q = $('#find-in').value.trim().toLowerCase(), words = q.split(/\s+/).filter(Boolean);
      const hits = all().map((e, i) => ({ e, i, s: words.length ? score(e, words) : 0 })).filter(h => h.s >= 0).sort((a, b) => a.s - b.s || a.i - b.i);
      let html = ''; items = [];
      const groups = GROUPS.map(g => g.slice()); hits.forEach(h => { if (!groups.some(g => g[0] === h.e.kind)) groups.push([h.e.kind, h.e.kind]); });
      for (const [kind, name] of groups) {
        let list = hits.filter(h => h.e.kind === kind); if (!list.length) continue;
        if (!words.length && (kind === 'not run' || kind === 'term' || kind === 'check' || kind === 'criterion')) continue;      /* at rest: where one can go */
        const cards = !!list[0].e.card, cap = cards ? (words.length ? 9 : 6) : words.length ? 6 : 8, more = list.length - cap; list = list.slice(0, cap);
        html += `<div class="find-g" role="group" aria-label="${esc(name)}"><div class="find-gh label"><span>${esc(name)}</span>${more > 0 ? `<span>${more} more</span>` : ''}</div><div class="${cards ? 'find-cards' : 'find-rows'}">`;
        for (const h of list) { const n = items.length; items.push(h.e); html += cards ? `<span class="find-card" role="option" id="find-o${n}" data-n="${n}"></span>` : `<a class="find-row" role="option" id="find-o${n}" data-n="${n}" tabindex="-1" href="${esc(hrefOf(h.e))}"><b>${esc(h.e.label)}</b><span class="label">${esc(h.e.sub || '')}</span></a>`; }
        html += '</div></div>';
      }
      box.innerHTML = html || `<div class="find-none label">Nothing found for “${esc($('#find-in').value.trim())}”</div>`;
      $$('.find-card', box).forEach(slot => { const e = items[+slot.dataset.n], c = Card.create(e.card.kind, e.card.data, { size: 'mini', live: false }); c.tabIndex = -1; slot.append(c); });
      setActive(words.length && items.length ? 0 : -1);
    }
    function setActive(n) {
      active = n; const inp = $('#find-in');
      $$('#find-list [role=option]').forEach(o => { const on = +o.dataset.n === n; o.classList.toggle('is-on', on); o.setAttribute('aria-selected', on ? 'true' : 'false'); if (on) o.scrollIntoView({ block: 'nearest' }); });
      if (n >= 0) inp.setAttribute('aria-activedescendant', 'find-o' + n); else inp.removeAttribute('aria-activedescendant');
    }
    const pick = n => { const e = items[n]; if (!e) return; const from = $(`#find-o${n} .ipc`); App.go(hrefOf(e), { from }); };
    /* open: on a key typed in the field, on the down arrow, on a click, on "/" or Cmd K; never on focus alone (a reader
       who tabs through the bar passes over the field). While open the finder holds one step of the history, so that
       Back, the way out on a phone, closes it and leads nowhere else. */
    function open(text) {
      const inp = $('#find-in'); if (text != null) inp.value = text;
      if (!isOpen) { lastFocus = document.activeElement !== inp ? document.activeElement : lastFocus; isOpen = true; $('#finder').hidden = false; document.documentElement.classList.add('is-finding'); inp.setAttribute('aria-expanded', 'true');
        try { saveScroll(); history.pushState({ d: depth, finder: 1 }, ''); entry = true; } catch (e) { entry = false; }
        if (!App.reduced) $('#find-list').animate([{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], { duration: 160, easing: 'cubic-bezier(.22,.82,.24,1)' }); }
      draw(); if (document.activeElement !== inp) inp.focus();
    }
    /* o.keepFocus: the focus stays where it is (Tab moves on from the field). o.popped: Back has already taken the
       finder's step. o.keep: the step is left for the caller (App.go makes it the new address). Returns true when a
       step of the history is still the finder's. */
    function close(silent, o) {
      if (!isOpen) return false; isOpen = false; o = o || {}; const inp = $('#find-in');
      $('#finder').hidden = true; document.documentElement.classList.remove('is-finding'); inp.setAttribute('aria-expanded', 'false'); inp.removeAttribute('aria-activedescendant'); inp.value = '';
      const at = document.activeElement;                              /* the field, or the way out beside it */
      if (at && at.closest && at.closest('.find') && !o.keepFocus) { at.blur(); if (!silent && lastFocus && lastFocus.isConnected) lastFocus.focus({ preventScroll: true }); }
      const had = entry;
      if (o.popped) entry = false; else if (!o.keep) drop();
      return had && !!o.keep;
    }
    function drop() { if (!entry) return; entry = false; skipPop++; try { history.back(); } catch (e) { skipPop--; } }
    function wire() {
      const inp = $('#find-in'), box = $('#find-list'), fd = $('#finder');
      inp.addEventListener('input', () => open());
      inp.addEventListener('keydown', e => {
        if (e.key === 'ArrowDown') { e.preventDefault(); if (!isOpen) return open(); if (items.length) setActive((active + 1) % items.length); }
        else if (!isOpen) return;
        else if (e.key === 'ArrowUp') { e.preventDefault(); if (items.length) setActive((active - 1 + items.length) % items.length); }
        else if (e.key === 'Enter') { e.preventDefault(); if (active >= 0) pick(active); else if (items.length && inp.value.trim()) pick(0); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
        else if (e.key === 'Tab') close(true, { keepFocus: true });                    /* the focus moves on to the next control */
      });
      box.addEventListener('mousedown', e => e.preventDefault());                      /* the field keeps the focus */
      box.addEventListener('click', e => { const o = e.target.closest('[role=option]'); if (o) { e.preventDefault(); pick(+o.dataset.n); } });
      box.addEventListener('pointermove', e => { const o = e.target.closest('[role=option]'); if (o && +o.dataset.n !== active) setActive(+o.dataset.n); });
      $('.find-scrim').addEventListener('click', () => close());
      $('.find-x').addEventListener('click', e => { e.stopPropagation(); close(); });
      $('.find').addEventListener('click', () => { if (!isOpen) open(); else if (document.activeElement !== inp) inp.focus(); });
      /* the page behind does not scroll: the scrim takes the wheel and the finger; the list keeps its own scroll to itself */
      fd.addEventListener('wheel', e => { const max = box.scrollHeight - box.clientHeight; if (!e.target.closest('#find-list') || max <= 0 || (e.deltaY < 0 && box.scrollTop <= 0) || (e.deltaY > 0 && box.scrollTop >= max - 1)) e.preventDefault(); }, { passive: false });
      $('.find-scrim').addEventListener('touchmove', e => e.preventDefault(), { passive: false });
    }
    return { add(list) { [].concat(list || []).forEach(e => { extra.push(e); if (index) index.push(e); }); }, open, close, drop, wire, get isOpen() { return isOpen; } };
  })();

  /* ================= the foot line ================= */
  function foot() {
    const f = $('#foot'), V = window.VIEW || {};
    const note = window.NOTE && window.NOTE.text ? `<span class="foot-note">${esc(window.NOTE.text)}</span>` : '';
    f.innerHTML = `${note}<span>Release ${esc(IP.release.id)}, runs to ${esc(IP.release.date)}</span><span>${esc(V.licence || '')}</span><a class="lnk" href="#/about">Who runs it</a><a class="lnk" href="#/autoresearch">Autoresearch</a>`;
  }

  /* ================= start ================= */
  App.start = () => {
    stage = $('#stage');
    try { history.scrollRestoration = 'manual'; } catch (e) { /* old */ }
    bar.draw(); finder.wire(); foot();
    /* the skip link moves the focus to the stage: its href is not an address of the router */
    const skip = $('.skip'); if (skip) skip.addEventListener('click', e => { e.preventDefault(); stage.focus(); });
    /* a click on any link into the page is a move inside it */
    document.addEventListener('click', e => {
      const k = e.target.closest && e.target.closest('[data-key]'); if (k) { acted = k; actedAt = Date.now(); }
      if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest && e.target.closest('a[href^="#/"]'); if (!a || a.target === '_blank') return;
      e.preventDefault(); App.go(a.getAttribute('href'), { from: a });
    });
    /* Back and Forward come with a state we stamped; a hash set from outside (location.hash = …, a typed address) has none */
    try { history.replaceState(Object.assign({ d: 0 }, history.state), ''); } catch (e) { /* file: */ }
    addEventListener('popstate', e => {
      if (skipPop > 0) { skipPop--; return; }                                           /* the finder gave its step back: nothing moved */
      if (finder.isOpen) { finder.close(true, { popped: true }); const r = parse(location.hash); if (r.key === App.route.key && r.q.toString() === App.route.q.toString()) return; }     /* Back closed the finder */
      if (e.state == null) { try { history.replaceState({ d: ++depth }, ''); } catch (x) { /* file: */ } render({ typed: true }); } else render({ pop: true });
    });
    addEventListener('scroll', () => { clearTimeout(scrollT); scrollT = setTimeout(saveScroll, 140); }, { passive: true });
    document.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { const k = e.target.closest && e.target.closest('[data-key]'); if (k) { acted = k; actedAt = Date.now(); } }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); finder.open(); return; }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const typing = e.target.matches && e.target.matches('input,textarea,select,[contenteditable="true"]');
      if (e.key === 'Escape') { if (finder.isOpen) { finder.close(); return; } if (typing) return; if (keymap && keymap.Escape) { keymap.Escape(e); return; } App.back(); return; }
      if (typing || finder.isOpen) return;
      if (e.key === '/') { e.preventDefault(); finder.open(); return; }
      if (keymap) { const fn = keymap[e.key] || keymap[e.key.toLowerCase()]; if (fn) { if (fn(e) !== false) e.preventDefault(); return; } }
      if (e.key === '1' || e.key === '2' || e.key === '3') { App.go(App.href(['', 'learn', 'rules'][+e.key - 1])); }
    });
    render({ first: true });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => bar.place(bar.at, true));
  };
})();
