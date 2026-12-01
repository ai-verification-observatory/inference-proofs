/* Rules, Who runs it and the glossary (the view `rules`): the band (the way back, the chapters, the provers heading
   the margin's columns), then the contents or a chapter. A term of the text opens in place, under the text that links
   it; the address says which (?term=). What follows each drawing is usePage.ts's. */
import { getRouteApi, useMatches } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { canonical, parse } from '../../app/addr';
import { useKeys } from '../../app/keys';
import { addressOf, back, go, here } from '../../app/nav';
import type { RulesWords } from '../../data/rules';
import { A } from '../../frame/link';
import { ProverCard } from '../../frame/ProverCard';
import { Crumb, Lost } from '../../frame/pieces';
import type { Params } from './address';
import { Before } from './Before';
import { Index } from './Index';
import { type Model, model } from './model';
import { DefContext, type Opened } from './Opened';
import { firstSpot, type Spot, secSpots } from './page';
import { focusTerm, linkAt, termAt, useOn, useRefs, walk } from './place';
import { Section } from './Section';
import { inked } from './Stand';
import { usePage } from './usePage';

export { Autoresearch } from './AutoresearchView';

const rootApi = getRouteApi('__root__');

/* the data of the leaf route: rules, about or glossary */
function useRulesData(): { p: Params | null; words: RulesWords; address: string } | null {
  return useMatches({
    select: (ms) => {
      const m = ms[ms.length - 1];
      if (!m) return null;
      if (m.routeId === '/rules/{-$a}/{-$b}/$' || m.routeId === '/about/{-$a}/$' || m.routeId === '/glossary/{-$a}/$') {
        const d = m.loaderData;
        return d ? { p: d.p, words: d.words, address: m.pathname } : null;
      }
      return null;
    },
  });
}

export function View() {
  const data = useRulesData();
  const { board, view } = rootApi.useLoaderData();
  const words = data?.words ?? null;
  const m = useMemo(() => (words ? model(board, view, words) : null), [board, view, words]);
  if (!data || !m) return null;
  if (!data.p) return <Lost address={data.address} />;
  return <Rules m={m} p={data.p} />;
}

function Rules({ m, p }: { m: Model; p: Params }) {
  const r = useRefs();
  const sec = p.sec ? m.ref.sec(p.sec) : null;
  const item = sec && sec.id !== 'glossary' ? m.ref.findItem(sec, p.item) : null;
  const termAtSec = sec?.id === 'glossary' ? m.ref.terms.find(p.item) : null;
  const letter = sec?.id === 'glossary' ? m.ref.letterOf(p.at) : null;
  const flat = sec?.form === 'flat';
  const page = useMemo(
    () => (sec ? m.sec(sec, flat ? null : item, flat ? item : null, termAtSec) : null),
    [m, sec, flat, item, termAtSec],
  );
  const index = useMemo(() => (sec ? null : m.index()), [m, sec]);
  const spots = useMemo(
    () =>
      page ? secSpots(page) : { all: index ? [{ slot: index.lead.slot, terms: index.lead.terms }] : [], open: [] },
    [page, index],
  );

  /* the term opened: the one the address names, under the text it was opened from, else the first that links it */
  const def = useMemo(() => m.def(p.term), [m, p.term]);
  const [pick, setPick] = useState<{ term: string; slot: string } | null>(null);
  const picked = pick && def && pick.term === def.id && spots.all.some((s: Spot) => s.slot === pick.slot);
  let slot: string | null = null;
  if (picked) slot = pick.slot;
  else if (def) slot = firstSpot(spots, def.id);
  /* the address shown, with a term opened or none */
  const termed = (term: string | null): string => m.addr.canon({ ...p, at: null, term });
  const close = (): void => {
    setPick(null);
    go(termed(null), { replace: true });
    if (def && slot) focusTerm(document, slot, def.id);
  };
  const opened: Opened | null = def && slot ? { def, slot, close } : null;
  /* the chapter the line stands under: the one shown, else the last one shown (it fades out under it) */
  const [lineAt, setLineAt] = useState(sec?.id ?? null);
  if (sec && sec.id !== lineAt) setLineAt(sec.id);

  const { take, give } = usePage(r, {
    sec: sec?.id ?? null,
    form: sec?.form ?? null,
    item: item?.id ?? null,
    term: termAtSec?.id ?? null,
    letter,
  });

  const onClick = (e: MouseEvent): void => {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    /* a term opens here, under its text, in place of a move to the glossary */
    const t = termAt(e.target, r.main.current);
    if (t) {
      e.preventDefault();
      e.stopPropagation();
      const same = def?.id === t.id;
      if (same && slot === t.slot) close();
      else {
        setPick({ term: t.id, slot: t.slot });
        /* the same term, named elsewhere: the address does not change */
        if (!same) go(termed(t.id), { replace: true });
      }
      return;
    }
    /* a move inside this chapter (a rule opened or closed, a part, a letter, a term of the glossary) is not a step of
       the history: the address is replaced. The address already shown, asked again, is told to the view (same) */
    const a = linkAt(e.target);
    const address = a ? addressOf(a.getAttribute('href')) : null;
    if (!a || address == null) return;
    const rt = parse(address);
    const q = m.addr.read(rt.path, { term: rt.q.get('term'), at: rt.q.get('at') });
    if (!q || q.sec !== (sec?.id ?? null)) return;
    e.preventDefault();
    go(address, canonical(address) === here() ? { from: a } : { replace: true, from: a });
  };
  /* the arrows walk the rules of a list */
  const onKeyDown = (e: KeyboardEvent): void => {
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && walk(r, e.target, e.key === 'ArrowDown')) e.preventDefault();
  };
  /* Esc closes the term opened, else goes up */
  const onEscape = (): undefined => {
    if (def) close();
    else back();
    return undefined;
  };
  useKeys([['Escape', onEscape]]);
  useOn(r.root, 'click', onClick);
  useOn(r.root, 'keydown', onKeyDown);

  const cols = sec?.stand ? m.cols : [];
  const at = `${sec?.id ?? ''}|${item?.id ?? ''}|${termAtSec?.id ?? ''}`;
  return (
    <div className="page rules" data-sec={sec ? sec.id : 'index'} ref={r.root}>
      <Before at={at} take={take} give={give}>
        <div className={cols.length ? 'rules-band has-cols' : 'rules-band'} ref={r.band}>
          <div className="rules-row" ref={r.row}>
            <Crumb to="/rules">Rules</Crumb>
            <nav className="rules-secs" aria-label="Chapters of the rules" ref={r.nav}>
              {m.ref.row.map((s) => (
                <A
                  key={s.id}
                  className="d rules-sec"
                  data-s={s.id}
                  href={m.ref.secHref(s)}
                  aria-current={sec && s.id === sec.id ? 'page' : undefined}
                  data-line={s.id === lineAt ? '' : undefined}
                >
                  {s.title}
                </A>
              ))}
              <i className="rules-secs-on" aria-hidden="true" ref={r.line} />
            </nav>
          </div>
          <section className="rules-heads" aria-label="Provers" hidden={!cols.length}>
            {cols.map((s, i) => (
              <span key={s.id} className={`rules-col ${inked(m.ink(s))}`} data-col={i}>
                <span className="rules-plate">
                  <ProverCard system={s} size="plate" />
                </span>
              </span>
            ))}
          </section>
        </div>
        <DefContext value={opened}>
          <div className="rules-main" ref={r.main}>
            {page ? <Section vm={page} /> : null}
            {index ? <Index vm={index} /> : null}
          </div>
        </DefContext>
      </Before>
    </div>
  );
}
