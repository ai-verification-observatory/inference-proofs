// MADE OF WORDS: behaviour only. No value, label or quote is typed here: everything printed
// comes from the page, which iproofs site build wrote.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const live = $('#live');
  const say = (t) => { if (live) { live.textContent = ''; requestAnimationFrame(() => { live.textContent = t; }); } };
  const mouse = (ev) => ev.pointerType === 'mouse';
  const typing = (t) => t && t.closest && t.closest('input, textarea, select, [contenteditable]');
  // an address's fragment decoded; a malformed one ('#%') is kept as written rather than stopping the script
  const unhash = (s) => { try { return decodeURIComponent(s); } catch (_) { return s; } };
  // a figure carrying labels (the probe, below), and the press under way: what it was made with and on what figure,
  // and whether that figure's labels were already shown. A tap's focus and its click are left to the probe's click
  const FIG = '.fig[title], .fig[data-t], .rts[title], .rts[data-t], .na[title], .na[data-t], .part[title], .part[data-t]';
  // any other title in the page's main column: the probe shows it too, so every tooltip sits beside its element by
  // one rule (the browser's own appears wherever the pointer stops, over the words it explains). A tap leaves these
  // to their element (a link leads on); a pointer or the keyboard shows them
  const TIP = '[title], [data-t]';
  let press = null;

  // ------------------------------------------------------------ search: a combobox over search.json (written by build.py)
  // Matching is local and forgiving: the start of a name, a word inside it, then the other words; a
  // typo (one letter added, missing, wrong or two swapped) is tried only for a word no entry has, and
  // only from its first letter on. Order: systems not run after every other match; within
  // each part, a name that is the query, then one that starts with it, then a word of the name
  // that does, then a match in the other words only; then the kind of entry, the page in view, how
  // closely, then the name (models, petals, checks and figures in their own order, the ladder's
  // for models). It never orders by how good a system is. Each group is listed once, where its
  // best result falls, and the words that matched are marked.
  const sbox = $('.search');
  if (sbox) {
    const input = $('#q', sbox);
    const list = $('#q-list', sbox);
    const opener = $('.sopen', sbox);
    const top = sbox.closest('.top');
    let entries = null;
    let loading = null;
    let failed = false;
    let shown = [];
    let active = -1;
    // A press on a result or a search button keeps the field's focus: a mouse press is cancelled; a
    // touch press is not (WebKit then drops the tap's click), so the blur it causes is let pass once.
    let pressing = false;
    const hold = (ev) => { if (mouse(ev)) ev.preventDefault(); else pressing = true; };
    list.addEventListener('pointerdown', hold);  // a press in the list (a result, its scroll bar) keeps focus in the field
    addEventListener('click', () => { pressing = false; }, true);
    addEventListener('pointercancel', () => { pressing = false; }, true);
    // lower case, no accents, a number apart from the word it is glued to ("llama4" is "llama 4")
    const norm = (s) => s.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '')
      .replace(/([a-z])(\d)/g, '$1 $2').replace(/[^a-z0-9.]+/g, ' ').trim();
    const load = () => {
      loading = loading || fetch(list.dataset.index).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }).then((d) => {
        entries = d.entries.map((x, i) => ({ ...x, i, nw: norm(x.name).split(' '), tw: norm(x.terms).split(' '), n: norm(x.name) }));
      }).catch(() => { failed = true; });
      return loading;
    };
    // one letter added, missing or wrong, or two neighbours swapped
    const near = (a, b) => {
      if (a === b) return true;
      if (Math.abs(a.length - b.length) > 1) return false;
      let i = 0;
      while (i < a.length && a[i] === b[i]) i++;
      if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
      const [s, l] = a.length < b.length ? [a, b] : [b, a];
      return s.slice(i) === l.slice(i + 1);
    };
    // how one query word matches a list of words: 0 starts one, 1 sits inside one, 2 one typo away. A typo is
    // tried from 4 letters in a name ("sahs" finds SASH) and from 5 in the other words, where a short word
    // has too many neighbours ("time" is one letter from "tied")
    const wordScore = (q, ws, typo, least = 5) => {
      let best = 9;
      for (const w of ws) {
        if (w.startsWith(q)) return 0;
        if (q.length >= 3 && w.includes(q)) best = Math.min(best, 1);
        else if (typo && q.length >= least && w[0] === q[0] && [q.length - 1, q.length, q.length + 1].some((L) => near(q, w.slice(0, L)))) best = Math.min(best, 2);
      }
      return best;
    };
    const nameScore = (q, ws, typo) => wordScore(q, ws, typo, 4);
    const rank = (x, qs, whole, typo) => {
      if (x.n.startsWith(whole)) return [0, 0];
      const inName = qs.map((q, k) => nameScore(q, x.nw, typo[k]));
      if (inName.every((s) => s < 9)) return [1, inName.reduce((a, b) => a + b, 0)];
      if (whole.length < 2) return null;  // one letter: names only
      const inAll = qs.map((q, k) => Math.min(nameScore(q, x.nw, typo[k]), wordScore(q, x.tw, typo[k])));
      if (inAll.every((s) => s < 9)) return [2, inAll.reduce((a, b) => a + b, 0)];
      return null;
    };
    // kinds listed in their own order (the build writes them so: the models largest first), not A to Z
    const ordered = new Set(['model', 'petal', 'check', 'figure', 'learn']);
    // every match: not run last; a name that is the query first, then one that starts with it, then a match
    // inside the name, then one in the other words only; then by group (systems first, the page in view
    // first), then how closely, then its own order or the name; then each group once, where its best falls
    const results = (q) => {
      const whole = norm(q);
      if (!whole) return entries.filter((x) => x.kind === 'system');
      const qs = whole.split(' ');
      // a word some entry has is matched as typed; only a word no entry has gets typo matching
      const typo = qs.map((w) => !entries.some((x) => wordScore(w, x.nw, false) < 9 || wordScore(w, x.tw, false) < 9));
      const here = (m) => m.x.url.split('#')[0] === location.pathname;
      // how the name matched: 0 it is the query, 1 it starts with it, 2 a word of it does, 3 the other words only
      const how = (m) => (m.x.n === whole ? 0 : m.r[0] + 1);
      const sorted = entries.map((x) => ({ x, r: rank(x, qs, whole, typo) })).filter((m) => m.r)
        .sort((a, b) => (a.x.tier === 5) - (b.x.tier === 5) || how(a) - how(b)
          || a.x.tier - b.x.tier || here(b) - here(a) || a.x.group.localeCompare(b.x.group) || a.r[1] - b.r[1]
          || (ordered.has(a.x.kind) && a.x.kind === b.x.kind ? a.x.i - b.x.i : a.x.name.localeCompare(b.x.name)))
        .map((m) => m.x);
      const groups = [...new Set(sorted.map((x) => x.group))];
      return groups.flatMap((g) => sorted.filter((x) => x.group === g));
    };
    // a name with the words that matched marked: the start of a word (each part of a hyphened one), as long as
    // the query word
    const marked = (text) => {
      const qs = norm(input.value).split(' ').filter(Boolean);
      const out = [];
      text.split(/([\s\-\u2010\u2011]+)/).forEach((w) => {
        const k = norm(w);
        const q = k && qs.find((x) => k.startsWith(x));
        const at = w.search(/[\p{L}\p{N}]/u);
        if (q && at >= 0 && w.length - at >= q.length) {
          const m = document.createElement('mark'); m.textContent = w.slice(at, at + q.length);
          out.push(w.slice(0, at), m, w.slice(at + q.length));
        } else out.push(w);
      });
      return out;
    };
    const note = (text) => {
      const li = document.createElement('li'); li.className = 'snone'; li.setAttribute('role', 'presentation'); li.textContent = text;
      return li;
    };
    const option = (x, i) => {
      const li = document.createElement('li');
      li.id = `q-o${i}`; li.className = 'so'; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', 'false');
      // name, then the line of context: the order a screen reader reads; the group names the kind; a section has
      // no glyph and no room kept for one
      const b = document.createElement('b'); b.className = 'sn'; b.append(...marked(x.name));
      if (x.pie) {
        const pie = document.createElement('span'); pie.className = 'sp'; pie.innerHTML = x.pie;  // the build's own svg
        li.append(pie, b);
      } else { li.classList.add('np'); li.append(b); }
      if (x.meta) { const m = document.createElement('span'); m.className = 'sm'; m.textContent = x.meta; li.append(m); }
      li.addEventListener('pointermove', () => { if (active !== i) mark(i); });  // hover and the arrows mark one row
      li.addEventListener('click', () => go(x));
      return li;
    };
    // one quiet heading per group, its options in a group the heading names
    const grouped = (xs) => {
      const out = [];
      let ul = null;
      xs.forEach((x, i) => {
        if (!ul || ul.dataset.g !== x.group) {
          const li = document.createElement('li'); li.setAttribute('role', 'presentation'); li.className = 'sg';
          // the heading names its group (aria-labelledby reads a hidden element), so it is not read again as loose text
          const h = document.createElement('span'); h.className = 'sgh'; h.id = `q-g${i}`; h.textContent = x.group; h.setAttribute('aria-hidden', 'true');
          ul = document.createElement('ul'); ul.setAttribute('role', 'group'); ul.setAttribute('aria-labelledby', h.id); ul.dataset.g = x.group;
          li.append(h, ul); out.push(li);
        }
        ul.append(option(x, i));
      });
      return out;
    };
    const mark = (i) => {
      active = i;
      $$('.so', list).forEach((li, k) => { li.classList.toggle('on', k === i); li.setAttribute('aria-selected', String(k === i)); });
      if (i < 0) { input.removeAttribute('aria-activedescendant'); return; }
      input.setAttribute('aria-activedescendant', `q-o${i}`);
      // the marked option is brought into the list's view by scrolling the list only: the list sits in the sticky
      // bar, and scrollIntoView would scroll the page under it too
      const o = $(`#q-o${i}`);
      if (o) {
        const lb = list.getBoundingClientRect(); const ob = o.getBoundingClientRect();
        if (ob.top < lb.top) list.scrollTop += ob.top - lb.top; else if (ob.bottom > lb.bottom) list.scrollTop += ob.bottom - lb.bottom;
      }
    };
    const open = (yes) => {
      list.hidden = !yes;
      input.setAttribute('aria-expanded', String(yes));
      if (!yes) mark(-1);
    };
    const render = () => {
      if (document.activeElement !== input) return;  // the index may arrive after the field was left
      if (failed) { list.replaceChildren(note('Search could not load')); shown = []; open(true); return; }
      if (!entries) return;
      const typed = norm(input.value);
      shown = results(input.value);
      list.replaceChildren(...grouped(shown));
      if (!shown.length) list.append(note('No match'));
      open(true);
      mark(typed && shown.length ? 0 : -1);
      if (typed) say(!shown.length ? 'No match' : `${shown.length} result${shown.length > 1 ? 's' : ''}`);
    };
    const go = (x) => {
      open(false);
      const [path, frag] = x.url.split('#');
      const here = location.pathname === path;
      input.value = '';  // the next search starts afresh
      if (here) input.blur();  // the page's scroll padding is back before the jump (words.css drops it while the field has focus)
      if (here && frag) ahead(document.getElementById(unhash(frag)));
      location.href = x.url;
      if (here) {
        setPhone(false);
        // the page stays: focus moves to what the result names, not to the page's start
        const at = frag ? document.getElementById(unhash(frag)) : null;
        if (at) { if (!at.hasAttribute('tabindex')) at.setAttribute('tabindex', '-1'); at.focus({ preventScroll: true }); }
      }
    };
    const phone = () => opener && getComputedStyle(opener).display !== 'none';
    const sheet = () => top.classList.contains('s-on');
    // while the sheet is open, what it covers is out of reach (Tab, screen readers): only the search stays live
    const covered = () => [...document.body.children, ...top.children].filter((el) => el !== top && el !== sbox && !el.contains(sbox) && el.tagName !== 'SCRIPT' && el !== live);
    // the field the sheet holds is on screen: focusing it never scrolls the page
    const setPhone = (on) => {
      covered().forEach((el) => { el.inert = on; });
      top.classList.toggle('s-on', on);
      if (opener) opener.setAttribute('aria-expanded', String(on));
      if (on) input.focus({ preventScroll: true });
    };
    // the open field is a sheet on phones, and on wider screens when "/" opens it mid-page; closing it returns focus
    // to the button that opened it, or to what had it before the shortcut, the page where it was
    let back = null;
    const close = () => {
      open(false); setPhone(false);
      const to = phone() ? opener : back;
      back = null;
      if (to && to !== document.body && to.isConnected) to.focus({ preventScroll: true }); else input.blur();
    };
    // the list opens on typing, the arrow down, a press on the field or the shortcut; a Tab onto the field
    // only loads the index
    let wanted = false;
    const want = () => { wanted = true; };
    input.addEventListener('pointerdown', want);
    input.addEventListener('focus', () => { if (failed) { failed = false; loading = null; } load().then(() => { if (wanted) render(); wanted = false; }); });
    input.addEventListener('input', () => { load().then(render); });
    // on a phone, hiding the keyboard blurs the field: the sheet and its list stay until closed; elsewhere leaving
    // the field closes its list, and the sheet it opened in
    input.addEventListener('blur', () => {
      if (pressing) pressing = false;
      else if (!phone()) { open(false); if (sheet()) { setPhone(false); back = null; } }
    });
    input.addEventListener('keydown', (ev) => {
      const n = shown.length;
      if (ev.key === 'ArrowDown' && list.hidden) { ev.preventDefault(); load().then(render); } else if (ev.key === 'ArrowDown' && n) { ev.preventDefault(); mark((active + 1) % n); } else if (ev.key === 'ArrowUp' && n) { ev.preventDefault(); if (list.hidden) render(); mark(active <= 0 ? n - 1 : active - 1); } else if (ev.key === 'Enter') {
        // the chosen option, or the first result of a typed search; never a pick nobody made
        const x = active >= 0 ? shown[active] : (norm(input.value) ? shown[0] : null);
        if (x) { ev.preventDefault(); go(x); }
      } else if (ev.key === 'Escape') {
        // an open list closes first; a closed one clears the field; on a phone the sheet closes last (the
        // search field's own Escape, which clears it at once, is not let through); a sheet opened mid-page by "/"
        // closes at once, the page where it was
        ev.preventDefault();
        if (sheet() && !phone()) close();
        else if (!list.hidden) { open(false); say(''); } else if (input.value) { input.value = ''; say(''); } else if (phone()) close();
      }
    });
    if (opener) {
      opener.addEventListener('pointerdown', hold);  // the field keeps focus while it toggles
      opener.addEventListener('click', () => { want(); setPhone(!top.classList.contains('s-on')); input.select(); });
      const shut = $('.sclose', sbox);
      if (shut) {
        shut.addEventListener('pointerdown', hold);
        shut.addEventListener('click', close);
      }
      // a tap on the sheet around the field and its list closes it, and reaches nothing under it
      top.addEventListener('pointerdown', (ev) => { if (top.classList.contains('s-on') && ev.target === top) hold(ev); });
      top.addEventListener('click', (ev) => { if (top.classList.contains('s-on') && ev.target === top) { ev.preventDefault(); close(); } });
      // the list ends above the on-screen keyboard
      const vv = window.visualViewport;
      if (vv) {
        const fit = () => document.documentElement.style.setProperty('--vvh', `${vv.height}px`);
        vv.addEventListener('resize', fit); requestAnimationFrame(fit);
      }
    }
    // Ctrl/Cmd + K, or "/" from anywhere but a field: the field in the header, or, with the header scrolled away, the
    // sheet, so the page never jumps to its top
    addEventListener('keydown', (ev) => {
      const slash = ev.key === '/' && !typing(ev.target);
      if ((slash && !ev.metaKey && !ev.ctrlKey && !ev.altKey) || (ev.key.toLowerCase() === 'k' && (ev.metaKey || ev.ctrlKey))) {
        ev.preventDefault();
        want();
        document.body.classList.remove('tophide');
        if (phone()) setPhone(true);
        else if (top.getBoundingClientRect().bottom < 0) { back = document.activeElement; setPhone(true); } else input.focus({ preventScroll: true });
        input.select();
      }
    });
  }

  const smooth = () => document.documentElement.classList.contains('anim');

  // ------------------------------------------------------------ the ladder's rows: the whole row leads to its page, but
  // a tap on one of its figures shows that figure's labels
  const rows = $$('.lad .row, .ov .row');
  rows.forEach((tr) => {
    const a = $('.sname', tr);
    if (!a) return;
    tr.addEventListener('click', (ev) => {
      if (ev.defaultPrevented || ev.button !== 0 || ev.target.closest('a, button')) return;
      if (press && !press.mouse && ev.target.closest(FIG)) return;
      if (String(getSelection())) return;  // a selection made in the row is not a press
      if (ev.metaKey || ev.ctrlKey) { window.open(a.href, '_blank', 'noopener'); return; }
      // a mouse click on a figure's words waits one double-click's time: a second press selects them instead
      if (press && press.mouse && ev.target.closest(`${FIG}, .sub`)) {
        const t = setTimeout(() => { if (!String(getSelection())) a.click(); }, 250);
        tr.addEventListener('pointerdown', () => clearTimeout(t), { once: true });
        return;
      }
      a.click();
    });
  });
  // on the ladder by a link from a system's page, its row stays marked as the one in hand until another is taken.
  // A reload and the Back button keep the first load's referrer, so they mark nothing: the reader did not just come
  // from that page (an older browser with no navigation entry says which by `performance.navigation`: 0 is a link)
  let cur = null;
  try {
    const nav = performance.getEntriesByType('navigation')[0];
    const old = performance.navigation;
    const byLink = nav ? nav.type === 'navigate' : !old || old.type === 0;
    const from = byLink && document.referrer && new URL(document.referrer);
    if (from && from.origin === location.origin) cur = document.getElementById(`row-${from.pathname.slice(1)}`);
  } catch (_) { cur = null; }
  if (cur) cur.classList.add('cur');
  const dropCur = () => { if (cur) { cur.classList.remove('cur'); cur = null; } };
  rows.forEach((tr) => { tr.addEventListener('pointerenter', () => { if (tr !== cur) dropCur(); }); tr.addEventListener('focusin', () => { if (tr !== cur) dropCur(); }); });
  // the row in hand, with a mouse: one lifted block that glides from row to row (words.css holds the curve)
  const lad = $('.ladder');
  if (lad && smooth()) {
    const hand = document.createElement('div');
    hand.className = 'glider';
    hand.setAttribute('aria-hidden', 'true');
    lad.prepend(hand);
    const to = (tr) => {
      const a = lad.getBoundingClientRect(), b = tr.getBoundingClientRect();
      const fresh = !hand.classList.contains('on');
      hand.classList.toggle('now', fresh);
      hand.style.setProperty('transform', `translateY(${Math.round(b.top - a.top)}px)`);
      hand.style.setProperty('height', `${Math.round(b.height)}px`);
      if (fresh) hand.getBoundingClientRect();  // placed first, shown after: it never flies in from the board's top
      hand.classList.remove('now');
      hand.classList.add('on');
    };
    $$('.lad .row', lad).forEach((tr) => tr.addEventListener('pointerenter', (ev) => { if (mouse(ev)) { lad.classList.add('glide'); to(tr); } }));
    lad.addEventListener('pointerleave', () => hand.classList.remove('on'));
    $$('.lad .row', lad).forEach((tr) => tr.addEventListener('pointerleave', (ev) => { if (!ev.relatedTarget || !ev.relatedTarget.closest || !ev.relatedTarget.closest('.lad .row')) hand.classList.remove('on'); }));
  }

  // ------------------------------------------------------------ the keyboard: j and k step through the rows of the ladder,
  // the arrows from a row that has focus
  const pnav = $('.pnav');
  const links = pnav ? $$('.ps a', pnav) : [];
  const secs = links.map((a) => document.getElementById(unhash(a.hash.slice(1))));
  // The keys act once focus is in the ladder, never from the page as a whole; at the first or last row an arrow is
  // left to the browser, which scrolls
  addEventListener('keydown', (ev) => {
    if (!rows.length || ev.defaultPrevented || ev.metaKey || ev.ctrlKey || ev.altKey || $('.top.s-on') || !(ev.target.closest && ev.target.closest('.ladder'))) return;
    const k = ev.key;
    const inRow = ev.target.closest('.lad .row');
    const step = k === 'j' || (inRow && k === 'ArrowDown') ? 1 : k === 'k' || (inRow && k === 'ArrowUp') ? -1 : 0;
    if (!step) return;
    const i = rows.indexOf(inRow || cur);
    const n = i < 0 ? (step > 0 ? 0 : rows.length - 1) : Math.max(0, Math.min(rows.length - 1, i + step));
    if (inRow && n === i) return;
    ev.preventDefault();
    $('.sname', rows[n]).focus({ preventScroll: true });
    rows[n].scrollIntoView({ block: 'nearest' });
  });

  // ------------------------------------------------------------ what stays in view: the section in view marked in the strip,
  // the page's title in the strip once the band is gone, and on a phone the top bar stepping away on the way down.
  // The page's one scroll handler, run once a frame at most; it also puts away a pointer's figure labels (the probe,
  // below) and glossary peek, and keeps those focus showed beside their figure or term
  const body = document.body;
  const bar = $('.top');
  const mast = $('.mast');
  // a phone held either way (words.css keys its phone rules on the same two)
  const narrow = matchMedia('(max-width: 760px), (max-height: 500px) and (pointer: coarse)');
  let inView = -2;
  let lastY = scrollY;
  const spy = () => {
    const y = scrollY;
    // the bar stays while its search field has focus (a phone held sideways types in the bar itself)
    if (narrow.matches && bar && !bar.classList.contains('s-on') && !(document.activeElement && document.activeElement.id === 'q')) {
      if (y > lastY + 6 && y > bar.offsetHeight + 40) body.classList.add('tophide');
      else if (y < lastY - 6 || y < bar.offsetHeight) body.classList.remove('tophide');
    } else body.classList.remove('tophide');
    lastY = y;
    if (!pnav) return;
    const edge = pnav.getBoundingClientRect().bottom;
    const wasStuck = pnav.classList.contains('stuck');
    pnav.classList.toggle('stuck', !!mast && mast.getBoundingClientRect().bottom < pnav.getBoundingClientRect().top - 1);
    // the title slides into the strip or out of it: the marked label is made whole again once it has (below)
    if (wasStuck !== pnav.classList.contains('stuck')) requestAnimationFrame(rewhole);
    let k = -1;
    // a section is in view once its top has passed a third of the window under the strip (48 px at least); of two
    // that have, the earlier while its own top is still under the strip (a short section is not passed over)
    const line = edge + Math.max(48, (innerHeight - edge) / 3);
    const tops = secs.map((s) => (s ? s.getBoundingClientRect().top - edge : Infinity));
    tops.forEach((t, i) => { if (t <= line - edge) k = i; });
    while (k > 0 && tops[k - 1] >= -8) k -= 1;
    // a section whose top sits right under the strip (where its link or an anchor lands it) is the one in view
    const here = tops.findIndex((t) => t >= -8 && t <= 40);
    if (here >= 0) k = here;
    // the anchor the address names, inside a section (a paragraph, a rule): where it sits right under the strip,
    // its section is the one in view
    const aim = location.hash ? $(':target') : null;
    const ti = aim ? secs.findIndex((s) => s && s.contains(aim)) : -1;
    const tt = ti >= 0 ? aim.getBoundingClientRect().top - edge : Infinity;
    if (ti >= 0 && aim !== secs[ti] && tt >= -8 && tt <= 40) k = ti;
    // at the page's top, before any section has passed the line, the first
    if (k < 0) k = secs.findIndex(Boolean);
    // at the page's end, the last section, unless the one the address names (its link, an anchor in it) is in view
    if (innerHeight + y >= document.documentElement.scrollHeight - 4 && k >= 0) {
      k = ti >= 0 && tt >= -8 && tt < innerHeight - edge ? ti : secs.length - 1;
    }
    if (k !== inView) {
      inView = k;
      links.forEach((a, i) => { a.classList.toggle('on', i === k); if (i === k) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current'); snug(a); });
      if (links[k]) whole(links[k], smooth() ? 'smooth' : 'auto');
    }
    petalSpy();
  };
  // a strip's label brought into the strip a third of the way along, but always whole: its end in view, and its start
  // before that. The marked label is, and so is a label that takes keyboard focus (not a press: a label that moves
  // between a press and its release loses the click). The strip then starts on a label's edge, so no label shows
  // cut at its start (under the page's title, once that has slid in)
  const strip = pnav && $('.ps', pnav);
  // a Learn page's strip fades at an end where more labels wait (words.css, psends: 32 px), so a label brought to
  // its start stands that far in, clear of the fade, the fade falling on the end of the label before it
  const fade = strip && strip.closest('.lpn') && window.CSS && CSS.supports('animation-timeline', 'scroll()') ? 32 : 0;
  const whole = (a, behavior) => {
    if (!strip) return;
    strip.style.removeProperty('padding-right');  // the room past the end given below, taken back first
    if (strip.scrollWidth <= strip.clientWidth) return;
    const s = strip.getBoundingClientRect();
    // the page's title, once it has slid into the strip, holds the strip's start: a label is whole after it
    const t = $('.ps-t', strip);
    const lead = t ? Math.max(0, t.getBoundingClientRect().right - s.left) : 0;
    const at = (el) => el.getBoundingClientRect().left - s.left + strip.scrollLeft - lead;
    const x = at(a);
    // (a label too wide to clear both fades, a phone's two-line one, stands midway between them)
    const aw = a.offsetWidth; const avail = strip.clientWidth - lead;
    const pad = aw + 2 * fade <= avail ? fade : Math.max(0, (avail - aw) / 2);
    const room = avail - 2 * pad;
    const left = aw >= room ? x : Math.min(x, Math.max(x + aw - room, x - room / 3));
    // the first label edge at or after that: the label marked keeps its end in view, as it starts no later than x.
    // Past the strip's end (where the browser would stop short of it) the last edge before the end that still
    // shows the marked label whole; where no edge does, the strip takes the room it lacks past its end, so it still
    // starts on a label's edge and no label shows cut under the title
    const edges = links.map(at);
    const max = strip.scrollWidth - strip.clientWidth;
    const after = edges.filter((v) => v >= left - 0.5);
    let to = after.length ? Math.min(...after) : left;
    if (to - pad > max) {
      const fit = edges.filter((v) => v - pad <= max + 0.5 && v <= x + 0.5 && x + aw - v <= room + pad + 1);
      if (fit.length) to = Math.max(...fit);
      else strip.style.setProperty('padding-right', `${to - pad - max + parseFloat(getComputedStyle(strip).paddingRight)}px`);
    }
    strip.scrollTo({ left: to > 0.5 ? Math.max(0, to - pad) : 0, behavior });
  };
  // a label in view that takes two lines (a phone's strip, words.css) is as wide as its longer line, so its bar ends
  // with its words
  const snug = (a) => {
    a.style.removeProperty('width');
    if (!a.classList.contains('on')) return;
    const r = document.createRange(); r.selectNodeContents(a);
    const rs = [...r.getClientRects()];
    if (rs.length < 2) return;
    const cs = getComputedStyle(a);
    const w = Math.max(...rs.map((x) => x.right)) - Math.min(...rs.map((x) => x.left));
    a.style.setProperty('width', `${Math.ceil(w + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight))}px`);
  };
  addEventListener('resize', () => links.forEach(snug), { passive: true });
  const rewhole = () => { const on = strip && $('a.on', strip); if (on) whole(on, 'auto'); };
  const stripTitle = strip && $('.ps-t', strip);
  if (stripTitle) stripTitle.addEventListener('transitionend', (ev) => { if (ev.propertyName === 'max-width') rewhole(); });

  // ------------------------------------------------------------ the overview page: two pickers set the plot's axes (the
  // page's own rules move every system), the address keeps the pair (no history entry); the same figure is never on
  // both axes: the other axis takes the figure this one left. A system in hand, on the plot or in the list, is
  // marked in both: under a mouse while it points there, by keyboard focus, and on a touch screen by a first tap on
  // its dot (a second opens its page, a tap on empty ground lets it go)
  const ovw = $('.ovw');
  if (ovw) {
    const val = (n) => { const r = $(`input[name="${n}"]:checked`, ovw); return r ? r.value : null; };
    const set = (n, v) => { const r = $(`input[name="${n}"][value="${CSS.escape(v)}"]`, ovw); if (r) r.checked = true; return !!r; };
    const asked = new URLSearchParams(location.hash.slice(1));
    const ax = asked.get('x'), ay = asked.get('y');
    const has = (n, v) => !!$(`input[name="${n}"][value="${CSS.escape(v)}"]`, ovw);
    if (ax && ay && ax !== ay && has('ox', ax) && has('oy', ay)) { set('ox', ax); set('oy', ay); }
    let last = { ox: val('ox'), oy: val('oy') };
    $$('input[name="ox"], input[name="oy"]', ovw).forEach((r) => r.addEventListener('change', () => {
      const other = r.name === 'ox' ? 'oy' : 'ox';
      if (val(other) === r.value) set(other, last[r.name]);
      last = { ox: val('ox'), oy: val('oy') };
      history.replaceState(null, '', `#x=${last.ox}&y=${last.oy}`);
    }));
    let hand = null;
    const mark = (s) => {
      if (s === hand) return;
      $$('.hand', ovw).forEach((el) => el.classList.remove('hand'));
      hand = s;
      if (s) $$(`[data-s="${CSS.escape(s)}"]`, ovw).forEach((el) => el.classList.add('hand'));
      ovw.classList.toggle('handed', !!s);
    };
    const held = (ev) => { const el = ev.target.closest && ev.target.closest('[data-s]'); return el ? el.dataset.s : null; };
    let touch = false;
    ovw.addEventListener('pointerdown', (ev) => { touch = ev.pointerType !== 'mouse'; }, true);
    ovw.addEventListener('pointerover', (ev) => { if (ev.pointerType === 'mouse') mark(held(ev)); });
    ovw.addEventListener('pointerleave', (ev) => { if (ev.pointerType === 'mouse') mark(null); });
    ovw.addEventListener('focusin', (ev) => { if (ev.target.matches(':focus-visible')) mark(held(ev)); });
    ovw.addEventListener('focusout', (ev) => { if (!ovw.contains(ev.relatedTarget)) mark(null); });
    ovw.addEventListener('click', (ev) => {
      if (!touch) return;
      const mk = ev.target.closest && ev.target.closest('.mk');
      if (mk) {
        const s = mk.closest('[data-s]').dataset.s;
        if (hand !== s) { ev.preventDefault(); mark(s); }
      } else if (ev.target.closest && ev.target.closest('.ovb')) mark(null);
    });
  }
  if (strip) strip.addEventListener('focusin', (ev) => { const a = ev.target.closest('a'); if (a && a.matches(':focus-visible')) whole(a, 'auto'); });
  // on a phone, a jump within the page first sets the bar as the scroll will leave it (away on the way down, back on
  // the way up), so the scroll padding the browser reads is the one in force when the section lands (words.css)
  function ahead(t) {
    if (t && narrow.matches) body.classList.toggle('tophide', t.getBoundingClientRect().top > (pnav ? pnav.offsetHeight : 0) + 24);
  }
  document.addEventListener('click', (ev) => {
    const a = !ev.defaultPrevented && ev.target.closest && ev.target.closest('a[href^="#"]');
    if (a) ahead(document.getElementById(unhash((a.getAttribute('href') || '').slice(1))));
  });
  // and a page opened at an anchor lands it the same way (not on a return, which keeps the reader's place)
  const nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
  if (location.hash && narrow.matches && bar && (!nav || nav.type === 'navigate')) {
    const t = document.getElementById(unhash(location.hash.slice(1)));
    if (t) {
      body.classList.add('tophide');
      t.scrollIntoView({ block: 'start' });
      if (scrollY < bar.offsetHeight + 40) { body.classList.remove('tophide'); t.scrollIntoView({ block: 'start' }); }
      lastY = scrollY;
    }
  }
  let ticking = false;
  let moved = false;
  // what a scroll puts away (the figure probe, a glossary term's peek), run once a frame from the one handler
  const away = [];
  const onScroll = (ev) => {
    if (ev && ev.type === 'scroll') moved = true;
    if (!ticking) { ticking = true; requestAnimationFrame(() => { ticking = false; if (moved) { moved = false; away.forEach((f) => f()); } spy(); }); }
  };

  // ------------------------------------------------------------ the checks page: the key's petals and the petals'
  // sections light each other, and the section read lights its petal
  const gb = $('.cwrap .gbig');
  const petals = gb ? $$('.sl', gb) : [];
  const names = gb ? $$('.t', gb) : [];
  const lines = $$('.cwrap .chk');
  let hand = null;  // the petal in hand
  let read = -1;
  const light = () => {
    const ps = hand !== null ? [hand] : (read >= 0 ? [read] : []);
    if (gb) gb.classList.toggle('lit-on', ps.length > 0);
    petals.forEach((p, k) => p.classList.toggle('lit', ps.includes(k)));
    names.forEach((p, k) => p.classList.toggle('lit', ps.includes(k)));
    lines.forEach((l, k) => l.classList.toggle('lit', ps.includes(k)));
  };
  // the petal read is the last whose heading has passed a line a sixth of the way down the view under the
  // strip, so a petal arrived at by its link is the one read
  const petalSpy = () => {
    if (!gb || !lines.length) return;
    const wrap = gb.closest('.cwrap').getBoundingClientRect();
    const edge = pnav ? pnav.getBoundingClientRect().bottom : 0;
    const mid = edge + (innerHeight - edge) * 0.15;
    let k = -1;
    // only while the key stays beside the rules (a narrow window sets it above them, out of sight once read past)
    const beside = getComputedStyle(gb).position === 'sticky';
    if (beside && wrap.top < mid && wrap.bottom > mid) lines.forEach((l, i) => { if (l.getBoundingClientRect().top < mid) k = i; });
    if (k !== read) { read = k; light(); }
  };
  if (gb && lines.length === petals.length) {
    const petalIn = (i) => () => { hand = i; light(); };
    const drop = () => { hand = null; light(); };
    // ground parts the key's arms, and the pointer crossing it keeps the arm it last pointed at (dropped there, the
    // petal read would light between two arms and the key would blink); leaving the glyph drops it
    const key = $('svg', gb);
    if (key) key.addEventListener('pointerleave', drop);
    [petals, names].forEach((set) => set.forEach((p, i) => {
      p.addEventListener('pointerenter', petalIn(i));
      // a petal that is a link goes there itself
      if (!p.closest('a')) p.addEventListener('click', () => lines[i].scrollIntoView({ block: 'nearest', behavior: smooth() ? 'smooth' : 'auto' }));
    }));
    gb.classList.add('linked');
    lines.forEach((l, i) => {
      l.addEventListener('pointerenter', petalIn(i));
      l.addEventListener('pointerleave', drop);
      l.addEventListener('focusin', petalIn(i));
      l.addEventListener('focusout', drop);
    });
  }
  // a system page's criteria: a link to one (#petal-<id>) lands on its row, opened, as the page opens or the address
  // changes; without script it lands on the row closed
  const crit = () => {
    let t = null;
    try { t = location.hash && document.getElementById(unhash(location.hash.slice(1))); } catch (_) { t = null; }
    const d = t && t.matches('.crr') ? $(':scope > details.crd', t) : null;
    if (d && !d.open) d.open = true;
  };
  crit();
  addEventListener('hashchange', crit);
  // a link to the criterion the address already names changes no hash: it opens the row again all the same
  document.addEventListener('click', (ev) => {
    const a = ev.target instanceof Element ? ev.target.closest('a[href^="#petal-"]') : null;
    if (a && a.getAttribute('href') === location.hash) crit();
  });
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll, { passive: true });
  // the strip moves up or down with the top bar after the scroll that moved the bar has ended (a page opened
  // at an anchor on a phone): the section in view is read again once it has settled
  if (pnav) pnav.addEventListener('transitionend', (ev) => { if (ev.target === pnav && ev.propertyName === 'transform') onScroll(); });
  // a link to a section already in view scrolls nothing, but marks it
  addEventListener('hashchange', onScroll);
  // after the first frame, so a view transition into this page is not held up by layout read here
  requestAnimationFrame(() => requestAnimationFrame(spy));

  // ------------------------------------------------------------ the probe: pointing at a figure shows its labels where
  // it is, one per line; a petal of a row's glyph shows its name and state; any other title in main shows as it is
  // The labels are the figure's description for a screen reader while they are shown.
  const probe = document.createElement('div');
  probe.className = 'probe';
  probe.id = 'probe';
  probe.setAttribute('role', 'tooltip');
  probe.hidden = true;
  requestAnimationFrame(() => body.append(probe));
  let at = null;
  let size = [0, 0];  // the probe's width and height, measured once when it is filled
  let byKey = false;  // shown by keyboard focus: the labels follow their figure on a scroll; a pointer's or a tap's are put away
  // the bottom of what is pinned at the top of the window: the top bar, the strip once it is stuck under it, and over
  // a figure of the ladder the heads and its model's divider once they are stuck (they name the column and the model)
  const pinned = (el) => {
    const t = bar ? Math.max(0, bar.getBoundingClientRect().bottom) : 0;
    const s = pnav && pnav.getBoundingClientRect();
    let p = s && s.top <= t + 1 ? Math.max(t, s.bottom) : t;
    const lad = el && el.closest ? el.closest('.lad') : null;
    if (lad) {
      [$('.lhd'), $('.dv > :first-child', lad)].filter(Boolean).map((x) => x.getBoundingClientRect())
        .filter((r) => r.height).forEach((r) => { if (r.top <= p + 1) p = Math.max(p, r.bottom); });
    }
    return p;
  };
  // the page's column: a box over a figure keeps to the gutters, as everything else does (the window's edge when the
  // column is narrower than the box)
  const gutters = (el, w) => {
    const c = (el.closest('.wrap, .mast-in') || $('main .wrap') || body).getBoundingClientRect();
    const lo = Math.max(12, c.left); const hi = Math.min(innerWidth - 12, c.right);
    return hi - lo >= w ? [lo, hi] : [12, innerWidth - 12];
  };
  // the top of what names a figure: its cell's label (a fact's term, a cell, a block), so labels put over the figure
  // cover neither the figure nor its name
  const named = (el, r) => {
    const cell = el.closest('td, .sb, .parts > div, dd');
    if (!cell) return r.top;
    // a table cell's name is its label where one shows (the ladder on a phone), not the cell's padding
    const lbl = cell.matches('td') ? $$('.lbl', cell).find((l) => l.getBoundingClientRect().width) : null;
    if (cell.matches('td') && !lbl) return r.top;
    const t = (lbl || (cell.matches('dd') && cell.previousElementSibling ? cell.previousElementSibling : cell)).getBoundingClientRect().top;
    return t <= r.top && r.top - t < 120 ? t : r.top;
  };
  let col = [12, 12];  // the column's sides, read once when the probe is filled
  let near = [];  // the page's other labelled things, read once when the probe is filled
  let titles = [];  // the models' names and size tabs (the ladder, the Overview page), read with them
  // Next to the figure, inside the window, never over it: under the figure and the line under it, over its name,
  // over the figure, beside it on the right, then on the left. The first of these places that covers no other figure
  // and no model's name; else the first that covers no model's name; else the first that covers only neighbours (a
  // label is never sent across the window to find empty ground). A name is measured by its words, not its block,
  // which spans the column. A petal's labels go by its whole glyph, so they cover none of its petals. With room on
  // neither side (a short window, a large zoom) it takes the larger side and scrolls inside, and focus from the
  // keyboard first brings the figure up under what is pinned (`bring`, on focus only: a scroll is never undone). A
  // figure scrolled out of the window takes its labels with it
  const place = (el, bring) => {
    const box = el.matches('.glyph .sl') ? el.closest('svg') : el;
    const next = box.nextElementSibling;
    let r = box.getBoundingClientRect();
    const top = pinned(box);
    const [w, h] = size;
    if (bring && innerHeight - top < h + r.height + 24 && Math.abs(r.top - top - 8) > 2) { scrollBy(0, r.top - top - 8); r = box.getBoundingClientRect(); }
    // a ladder name's standing counts as the line under it: the labels never cover a row's own "Not passed" words
    const under = next && (next.classList.contains('sub') || (box.matches('.lad .sname') && next.classList.contains('st')));
    const sub = under && next.getBoundingClientRect().height ? next.getBoundingClientRect() : null;
    const low = sub ? sub.bottom : r.bottom;
    const head = named(box, r);
    const below = innerHeight - low - 16; const above = r.top - top - 16;
    const x = Math.max(col[0], Math.min(r.left, col[1] - w));
    const shown = (o) => o.width && o.bottom > top && o.top < innerHeight;
    const others = near.map((e) => e.getBoundingClientRect()).filter(shown);
    const names = titles.map((e) => {
      if (!e.matches('.rm, .ln')) return e.getBoundingClientRect();
      const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect();
    }).filter(shown);
    const own = sub ? [r, sub] : [r];
    const side = Math.max(top + 8, Math.min(r.top - 11, innerHeight - 8 - h));
    const spots = [[x, low + 8], [x, head - h - 8], [x, r.top - h - 8], [r.right + 12, side], [r.left - 12 - w, side]];
    const fits = ([cx, cy]) => cx >= col[0] && cx + w <= col[1] && cy >= top + 8 && cy + h <= innerHeight - 8;
    const clear = (os) => ([cx, cy]) => !os.some((o) => cx < o.right && cx + w > o.left && cy < o.bottom && cy + h > o.top);
    const free = [[...own, ...others, ...names], [...own, ...names], own].reduce((f, os) => f || spots.find((q) => fits(q) && clear(os)(q)), null);
    let [px, y] = free || [x, h <= below || below >= above ? low + 8 : top + 8];
    if (!free && h > below && h <= above) y = r.top - h - 8;
    probe.style.setProperty('max-height', !free && h > Math.max(below, above) ? `${Math.max(0, below, above)}px` : 'none');
    probe.style.setProperty('transform', `translate(${Math.round(px)}px, ${Math.round(y)}px)`);
    probe.hidden = r.bottom <= top || r.top >= innerHeight;
  };
  const hide = () => {
    if (!at) return;
    if (at.dataset.t !== undefined) { at.setAttribute('title', at.dataset.t); delete at.dataset.t; }
    if (at.getAttribute('aria-describedby') === 'probe') at.removeAttribute('aria-describedby');
    at.classList.remove('probed');
    at = null;
    byKey = false;
    probe.hidden = true;
  };
  const show = (el, fill) => {
    stay();
    if (at === el) return;
    hide();
    at = el;
    probe.replaceChildren();
    fill();
    probe.style.setProperty('max-height', 'none');
    probe.hidden = false;
    probe.scrollTop = 0;
    size = [probe.offsetWidth, probe.offsetHeight];
    col = gutters(el, size[0]);
    // a model's divider (its name) on the ladder and its head on the Overview page are never covered either
    near = $$(`${FIG}, .dvh, .lh`, main).filter((e) => e !== el && !e.contains(el) && !el.contains(e));
    titles = $$('.rm, .ln, .rk', main);
    // nor the name and petals of the figure's own row
    const own = el.closest('.row');
    if (own) titles.push(...$$('.sname, .cg .glyph, .ofl > .glyph', own));
    place(el);
  };
  const labelled = (el) => show(el, () => {
    const t = el.getAttribute('title');
    el.dataset.t = t;  // the reader's own tooltip would cover the probe
    el.removeAttribute('title');
    if (!el.hasAttribute('aria-describedby')) el.setAttribute('aria-describedby', 'probe');
    if (!el.matches('a')) el.classList.add('probed');
    const dl = document.createElement('dl');
    t.split('; ').forEach((part) => {
      const m = /^([a-z][a-z ]*?)(:| =) (.+)$/i.exec(part);
      const d = document.createElement('div');
      if (!m) d.className = 'one';  // a line with no label of its own spans the box
      const dt = document.createElement('dt'); const dd = document.createElement('dd');
      dt.textContent = m ? m[1] : '';
      // a record's path breaks after a slash or a hash, never inside a word
      if (m && m[1].toLowerCase() === 'record') m[3].match(/[^/#]+[/#]?|[/#]/g).forEach((p, j) => { if (j) dd.append(document.createElement('wbr')); dd.append(p); });
      else dd.textContent = m ? m[3] : part;
      d.append(dt, dd); dl.append(d);
    });
    probe.append(dl);
  });
  // one arm's line: its step on a chip in its ink and form (cut: Partly met; open: Not stated), its name, and for a
  // Not decided arm what it waits on. The words are the row's ("Name: step, cause")
  const armLine = (p, w) => {
    const d = document.createElement('div'); d.className = 'prk';
    const state = ['green', 'amber', 'red', 'hollow'].find((s) => p.classList.contains(s));
    const form = ['cut', 'open'].find((f) => p.classList.contains(f));
    const chip = document.createElement('span'); chip.className = form ? `schip ${state} ${form}` : `schip ${state}`;
    const [step, ...cause] = w.textContent.slice(w.firstChild.textContent.length).replace(/^:\s*/, '').split(', ');
    chip.textContent = step;
    d.append(chip, w.firstChild.textContent);
    if (cause.length) { const c = document.createElement('span'); c.className = 'prc'; c.textContent = cause.join(', '); d.append(c); }
    return d;
  };
  const petal = (p) => {
    const g = p.closest('.glyph');
    const row = p.closest('.row');
    const words = row && $$('.pw > span', row);
    const svg = p.closest('svg');
    const i = $$('.sl', svg).indexOf(p);
    if (!words || !words[i]) return;
    show(p, () => {
      // the arm's line, then under it the petal's plain sentence
      probe.append(armLine(p, words[i]));
      if (words[i].dataset.plain) { const q = document.createElement('p'); q.className = 'prp'; q.textContent = words[i].dataset.plain; probe.append(q); }
      g.classList.add('lit-on'); p.classList.add('lit');
    });
  };
  // a ladder row's name given focus from the keyboard: its glyph's five arms, a line each, as a pointer shows them
  // one by one (the glyph itself takes no focus: the name leads to the same page)
  const arms = (a) => {
    const row = a.closest('.lad .row');
    const ps = row ? $$('.cg .sl', row) : [];
    const words = row ? $$('.pw > span', row) : [];
    if (!ps.length || ps.length !== words.length) return false;
    show(a, () => ps.forEach((p, i) => probe.append(armLine(p, words[i]))));
    return true;
  };
  const clearPetal = () => { $$('.glyph.lit-on').forEach((g) => { g.classList.remove('lit-on'); $$('.lit', g).forEach((p) => p.classList.remove('lit')); }); };
  // a mouse leaving a figure puts its labels away a moment later, so the pointer can move onto them (to read or
  // select them) without losing them
  let leaving = 0;
  function stay() { clearTimeout(leaving); }
  const later = () => { stay(); leaving = setTimeout(() => { clearPetal(); hide(); }, 250); };
  probe.addEventListener('pointerenter', stay);
  probe.addEventListener('pointerleave', (ev) => { if (mouse(ev)) later(); });
  const main = $('main');
  // what a pointer over this element shows: a figure's labels first, else the nearest title (none inside the probe)
  const tipOf = (t) => (t && t.closest ? t.closest(FIG) || t.closest(TIP) : null);
  if (main) {
    // labels that could find no free place give way to a figure or petal under them when the pointer moves there:
    // the pointer on the labels over empty ground keeps them
    probe.addEventListener('pointermove', (ev) => {
      if (!mouse(ev)) return;
      const els = document.elementsFromPoint(ev.clientX, ev.clientY).filter((e) => !probe.contains(e));
      const pt = els.map((e) => e.closest('.glyph .sl')).find((e) => e && main.contains(e) && e !== at);
      if (pt) { stay(); clearPetal(); petal(pt); return; }
      const f = els.map((e) => tipOf(e)).find((e) => e && main.contains(e) && e !== at);
      if (f) { stay(); clearPetal(); labelled(f); }
    });
    main.addEventListener('pointerover', (ev) => {
      if (ev.pointerType !== 'mouse') return;
      const p = ev.target.closest('.glyph .sl');
      if (p) { stay(); clearPetal(); petal(p); return; }
      // on the ground between two petals of a glyph the one last pointed at stays
      if (at && at.matches('.glyph .sl') && ev.target.closest('.glyph') === at.closest('.glyph')) { stay(); return; }
      const el = tipOf(ev.target);
      // a figure taken from a petal: the petal's edge goes with its labels
      if (el && main.contains(el)) { stay(); if (el !== at) { clearPetal(); labelled(el); } } else later();
    });
    main.addEventListener('pointerleave', (ev) => { if (mouse(ev)) later(); });
    // A tap on a figure shows its labels, a second tap or a tap elsewhere puts them away. A mouse has pointed at the
    // figure before its click, so the click keeps the labels. The focus a press gives a figure is left to its click;
    // focus from the keyboard shows the labels
    addEventListener('pointerdown', (ev) => {
      const el = ev.target.closest ? ev.target.closest(FIG) : null;
      press = { mouse: mouse(ev), el, open: !!el && el === at };
    }, true);
    addEventListener('pointercancel', () => { press = null; }, true);
    addEventListener('keydown', () => { press = null; }, true);
    addEventListener('click', (ev) => {
      const p = press;
      press = null;
      if (probe.contains(ev.target)) return;  // a press inside the labels (selecting them) keeps them
      const el = ev.target.closest ? ev.target.closest(FIG) : null;
      // a figure inside a link shows its labels only when the link let the tap pass
      if (el && main.contains(el) && (!el.closest('a') || ev.defaultPrevented)) {
        if (p && p.mouse) { if (el !== at) labelled(el); } else if (p && p.open && p.el === el) hide(); else labelled(el);
      } else if (!(ev.target.closest && ev.target.closest('.glyph'))) { clearPetal(); hide(); }
    });
    main.addEventListener('focusin', (ev) => {
      if (press) return;
      if (ev.target.matches('.lad .sname:focus-visible') && arms(ev.target)) { byKey = true; place(ev.target, true); return; }
      // a ladder figure linked to its section: the link takes focus, its figure's labels show
      const el = ev.target.closest('.fig[title], .na[title], .part[title]') || (ev.target.matches('a.flk') ? $('.fig[title]', ev.target) : null)
        || (ev.target.matches(TIP) ? ev.target : null);
      if (el) { labelled(el); byKey = true; place(el, true); }
    });
    main.addEventListener('focusout', (ev) => { if (at && ev.target.contains(at)) hide(); });
    // the figure whose labels show has focus, itself or through the ladder's link around it
    const focused = () => !!at && (at === document.activeElement || at.closest('a.flk') === document.activeElement);
    away.push(() => { if (!at) return; if (byKey && focused()) place(at); else { clearPetal(); hide(); } });
    // a figure's labels reach the keyboard too: outside links, a figure takes focus and shows them, on the ladder's
    // and the Overview page's rows as everywhere
    $$('.fig[title], .na[title], .part[title]', main).forEach((el) => { if (!el.closest('a')) el.tabIndex = 0; });
    // Escape puts the labels away. Labels shown by the keyboard and cut by a short window scroll with the arrows while
    // their figure has focus; at either end the arrow is left to the browser, which scrolls the page. It listens in
    // the capture phase, so it acts before the ladder's arrows step to another row
    addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') { clearPetal(); hide(); return; }
      if (!at || !byKey || !focused() || probe.scrollHeight <= probe.clientHeight + 1) return;
      const d = ev.key === 'ArrowDown' ? 1 : ev.key === 'ArrowUp' ? -1 : 0;
      if (!d) return;
      const before = probe.scrollTop;
      probe.scrollBy(0, d * 24);
      if (probe.scrollTop !== before) ev.preventDefault();
    }, true);
  }

  // ------------------------------------------------------------ on paper every disclosure is open, so what its summary
  // counts prints with it; after printing each is as it was
  let shut = [];
  addEventListener('beforeprint', () => { shut = $$('details.more:not([open])'); shut.forEach((d) => { d.open = true; }); });
  addEventListener('afterprint', () => { shut.forEach((d) => { d.open = false; }); shut = []; });

  // ------------------------------------------------------------ a system page's share group: Copy link writes the page's
  // canonical address to the clipboard and says the page's word for done, on the button for a moment and to a screen
  // reader. Without script, or with no clipboard, the button stays hidden
  {
    const canon = $('link[rel="canonical"]');
    if (canon && navigator.clipboard) {
      $$('.cplink').forEach((b) => {
        const word = b.textContent;
        let back = 0;
        b.hidden = false;
        b.addEventListener('click', () => {
          navigator.clipboard.writeText(canon.href).then(() => {
            b.textContent = b.dataset.done;
            say(b.dataset.done);
            clearTimeout(back);
            back = setTimeout(() => { b.textContent = word; }, 2000);
          }, () => {});
        });
      });
    }
  }

  // ------------------------------------------------------------ one page into the next: leaving the ladder for a system's
  // page, that row's name takes the name the page gives its title, so it morphs into it (the page draws no glyph of
  // its own to morph into: it grades the criteria in words). A system's page morphs back into the ladder only: leaving for
  // any other page, its name gives up its name
  addEventListener('pageswap', (ev) => {
    hide();
    if (!ev.viewTransition) return;
    // where the browser does not say where it goes, a system's page gives up its names (no morph is lost: the
    // ladder cannot name its row there either)
    const entry = ev.activation && ev.activation.entry;
    const to = entry ? new URL(entry.url).pathname : null;
    if (body.classList.contains('syspage') && to !== '/') {
      $$('.syspage .sysname').forEach((el) => el.style.setProperty('view-transition-name', 'none'));
      return;
    }
    if (!to) return;
    const row = document.getElementById(`row-${to.slice(1)}`);
    if (!row) return;
    const el = $('.sname', row); if (el) el.style.setProperty('view-transition-name', 'sysname');
  });
  addEventListener('pageshow', (ev) => {
    if (ev.persisted) $$('.row .sname, .syspage .sysname').forEach((el) => el.style.removeProperty('view-transition-name'));
  });

  // the Learn pages' explorers keep their own names (a block of their own)
  {
    // ------------------------------------------------------------ the Learn pages' explorers (draw/figures.py)
    // The build draws each one in full: every case, the worked examples and every sentence. Here one
    // state is shown at a time and the controls are added. The arithmetic is the build's own (figures.py), on the
    // numbers the page holds; a sentence is a template of the page ({name} filled in).
    const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
    const button = (label, on, cls = 'xb') => { const b = el('button', cls, label); b.type = 'button'; b.addEventListener('click', on); return b; };
    const check = (label, checked, on) => {
      const l = el('label', 'xc'); const c = el('input'); c.type = 'checkbox'; c.checked = checked;
      c.addEventListener('change', () => on(c.checked)); l.append(c, label);
      return l;
    };
    const fill = (t, v) => t.replace(/\{(\w+)\}/g, (_, k) => v[k]);
    const num = (x, d = 2) => x.toLocaleString('en-US', { maximumFractionDigits: d });
    const rows = (s) => s.split(',').map((r) => r.trim().split(' ').map(Number));
    const mod = (x, p) => ((x % p) + p) % p;
    // a matrix as the build draws one (figures.grid): a table of its entries
    const grid = (m) => {
      const t = el('table', 'mx'); const body = el('tbody');
      m.forEach((r) => { const tr = el('tr'); r.forEach((v) => tr.append(el('td', '', String(v)))); body.append(tr); });
      t.append(body);
      return t;
    };
    const column = (v) => grid(v.map((x) => [x]));

    const explorers = {
      // a claimed matrix product checked with one random vector: A·(B·r) against C·r
      'random-check'(root) {
        const d = root.dataset; const p = Number(d.p);
        const A = rows(d.a); const B = rows(d.b); const wrong = rows(d.c); const right = rows(d.ok);
        const mv = (m, v) => m.map((r) => mod(r.reduce((s, x, i) => s + x * v[i], 0), p));
        const out = $('.xo', root); const shownC = $('.xcl', root); const marked = shownC.innerHTML;
        let honest = false; let counts = {};  // one tally per set r is drawn from: the two miss at different rates
        const tally = el('p', 'xf'); const many = Number(d.runs);
        const set = (top) => top === 1 ? d.wSetbits : fill(d.wSetfield, { top });
        const one = (top) => {
          const r = A[0].map(() => Math.floor(Math.random() * (top + 1)));
          const left = mv(A, mv(B, r)); const got = mv(honest ? right : wrong, r);
          const c = counts[top] || (counts[top] = { n: 0, k: 0 });
          const equal = left.every((x, i) => x === got[i]);
          c.n += 1; if (!equal) c.k += 1;
          return { r, left, got, equal, c };
        };
        const draw = (top) => {
          const { r, left, got, equal, c } = one(top);
          // each matrix with its name as one group (figures.named)
          const eq = el('div', 'eq'); const named = (t, m) => { const g = el('div', 'mxg'); g.append(el('span', 'lb', t), m); return g; };
          eq.append(named('r', column(r)), named('A·(B·r)', column(left)), named('C·r', column(got)));
          const box = el('div', 'dr'); box.append(eq, el('p', 'vd', equal ? (honest ? d.wTrue : d.wMiss) : d.wDiff));
          out.replaceChildren(box);
          tally.textContent = fill(d.wTally, { n: num(c.n), draws: c.n === 1 ? d.wDraw : d.wDraws, k: num(c.k), set: set(top) });
          say(`${$('.vd', box).textContent} ${tally.textContent}`);
        };
        const batch = (top) => {
          let c; for (let i = 0; i < many; i++) c = one(top).c;
          out.replaceChildren();
          tally.textContent = fill(d.wTally, { n: num(c.n), draws: c.n === 1 ? d.wDraw : d.wDraws, k: num(c.k), set: set(top) });
          say(tally.textContent);
        };
        const claim = check(d.wWrong, true, (on) => {
          honest = !on; counts = {}; tally.textContent = '';
          if (honest) shownC.replaceChildren(grid(right)); else shownC.innerHTML = marked;  // the build's own table
          out.replaceChildren();
        });
        const bar = el('div', 'xbar');
        // one draw from each set, then many from each, so the two counts can be set side by side
        bar.append(button(d.wBits, () => draw(1)), button(fill(d.wField, { top: p - 1 }), () => draw(p - 1)),
          button(fill(d.wManybits, { n: num(many) }), () => batch(1)),
          button(fill(d.wMany, { n: num(many), top: p - 1 }), () => batch(p - 1)), claim);
        out.before(bar); out.after(tally);
      },

      // the sumcheck of an inner product over the field of p elements, as figures.sumcheck runs it
      sumcheck(root) {
        const d = root.dataset; const p = Number(d.p); const lie = Number(d.lie); const many = Number(d.runs);
        const a0 = rows(d.a)[0]; const b0 = rows(d.b)[0];
        const fold = (v, r) => v.slice(0, v.length / 2).map((x, i) => mod((1 - r) * x + r * v[v.length / 2 + i], p));
        const dot = (a, b) => mod(a.reduce((s, x, i) => s + x * b[i], 0), p);
        const inv2 = (p + 1) / 2;
        const at = (s, r) => mod(s[0] * mod((r - 1) * (r - 2) * inv2, p) + s[1] * mod(-r * (r - 2), p) + s[2] * mod(r * (r - 1) * inv2, p), p);
        const run = (challenges, off) => {
          let a = a0; let b = b0; const claim = mod(dot(a, b) + off, p);
          let running = claim; const rounds = [];
          challenges.forEach((r) => {
            const s = [0, 1, 2].map((t) => dot(fold(a, t), fold(b, t)));
            s[0] = mod(running - s[1], p);
            const next = at(s, r);
            rounds.push({ s, claim: running, r, next });
            running = next; a = fold(a, r); b = fold(b, r);
          });
          const final = mod(a[0] * b[0], p);
          return { claim, rounds, a: a[0], b: b[0], final, accepted: final === running };
        };
        // the build's worked example, run again here: the two must agree. The build draws the lying run first, and
        // the explorer opens on it
        const first = $('.tr', root);
        const draws = () => $$('tbody tr', first).map(() => Math.floor(Math.random() * p));
        const built = $$('tbody tr', first).map((tr) => Number(tr.lastElementChild.textContent));
        const again = run($$('tbody tr', first).map((tr) => Number(tr.children[4].textContent)), lie);
        console.assert(!again.accepted && again.rounds.every((rd, i) => rd.next === built[i]), 'sumcheck: the page and the script differ');
        const out = $('.xo', root); const shown = first.cloneNode(true);
        let lying = true; let challenges = $$('tbody tr', first).map((tr) => Number(tr.children[4].textContent));
        const result = el('p', 'xf');
        const show = () => {
          const t = run(challenges, lying ? lie : 0);
          $('.vd', shown).textContent = fill(lying ? d.wLying : d.wHonest, { claim: t.claim });
          $$('tbody tr', shown).forEach((tr, i) => {
            const rd = t.rounds[i]; const [s0, s1, s2] = rd.s; const c = tr.children;
            c[1].textContent = rd.claim; c[2].textContent = fill(d.wSent, { s0, s1, s2 });
            c[3].textContent = fill(d.wCheck, { s0, s1, sum: mod(s0 + s1, p) });
            c[4].textContent = rd.r; c[5].textContent = rd.next;
          });
          const last = fill(d.wLast, { a: t.a, b: t.b, final: t.final, last: t.rounds[t.rounds.length - 1].next, verdict: t.accepted ? d.wAccepted : d.wRefused });
          $('.vl', shown).textContent = last;
          return last;
        };
        const who = check(d.wLies, true, (on) => { lying = on; result.textContent = ''; say(show()); });
        const redraw = button(d.wRedraw, () => { challenges = draws(); result.textContent = ''; say(show()); });
        const batch = button(fill(d.wMany, { n: num(many) }), () => {
          let k = 0;
          for (let i = 0; i < many; i++) if (run(draws(), lying ? lie : 0).accepted) k += 1;
          result.textContent = `${$('.vd', shown).textContent}. ${fill(d.wRuns, { n: num(many), k: num(k) })}`;
          say(result.textContent);
        });
        const bar = el('div', 'xbar'); bar.append(who, redraw, batch);
        out.replaceChildren(shown); out.before(bar); out.after(result);
        show();
      },
    };
    $$('.xpl[data-x]').forEach((root) => {
      const start = explorers[root.dataset.x];
      if (start) { start(root); root.classList.add('on'); }
    });

    // ------------------------------------------------------------ who holds what (figures.parties): a thing pointed at lights
    // wherever it is held or passed, the rest dims
    $$('.pt3').forEach((fig) => {
      const keyed = $$('[data-k]', fig);
      const lit = (k) => { fig.classList.toggle('k-on', !!k); keyed.forEach((x) => x.classList.toggle('k-lit', !!k && x.dataset.k === k)); };
      keyed.forEach((x) => { x.addEventListener('pointerenter', () => lit(x.dataset.k)); x.addEventListener('pointerleave', () => lit(null)); });
    });

    // ------------------------------------------------------------ a glossary term, pointed at or given focus: its name and first
    // sentence beside it (the build put them on the link); the link still leads to the glossary
    const terms = $$('a[data-d]');
    if (terms.length) {
      const peek = el('p', 'gpk'); peek.id = 'gpk'; peek.setAttribute('role', 'tooltip'); peek.hidden = true;
      requestAnimationFrame(() => body.append(peek));
      let on = null;
      let byKey = false;  // shown by keyboard focus: the peek follows its term on a scroll; a pointer's is put away
      const off = () => { if (!on) return; on.removeAttribute('aria-describedby'); on = null; byKey = false; peek.hidden = true; };
      // under the link's last line, or over it when the window ends first; inside the page's gutters
      const place = (a) => {
        const rs = a.getClientRects(); const r = rs[rs.length - 1] || a.getBoundingClientRect(); const top = (rs[0] || r).top;
        const w = peek.offsetWidth; const h = peek.offsetHeight;
        const [lo, hi] = gutters(a, w);
        const x = Math.max(lo, Math.min(r.left, hi - w));
        const y = r.bottom + 8 + h > innerHeight ? top - h - 8 : r.bottom + 8;
        peek.style.setProperty('transform', `translate(${Math.round(x)}px, ${Math.round(y)}px)`);
      };
      const show = (a) => {
        if (on === a) return;
        off(); on = a;
        peek.replaceChildren(el('b', '', a.dataset.g), el('span', '', a.dataset.d));
        peek.hidden = false;
        a.setAttribute('aria-describedby', 'gpk');
        place(a);
      };
      // a mouse leaving the link or the peek puts the peek away a moment later, so the pointer can move onto it
      let going = 0;
      const later = () => { clearTimeout(going); going = setTimeout(off, 250); };
      peek.addEventListener('pointerenter', () => clearTimeout(going));
      peek.addEventListener('pointerleave', (ev) => { if (mouse(ev)) later(); });
      terms.forEach((a) => {
        a.addEventListener('pointerenter', (ev) => { if (mouse(ev)) { clearTimeout(going); show(a); } });
        a.addEventListener('pointerleave', (ev) => { if (mouse(ev)) later(); else off(); });
        a.addEventListener('focus', () => { if (a.matches(':focus-visible')) { show(a); byKey = true; } });
        a.addEventListener('blur', off);
      });
      // a scroll puts a pointer's peek away; one shown by focus follows its term (the scroll focus itself causes too)
      away.push(() => { if (on && byKey && on === document.activeElement) place(on); else off(); });
      addEventListener('keydown', (ev) => { if (ev.key === 'Escape') off(); });
    }
  }
})();
