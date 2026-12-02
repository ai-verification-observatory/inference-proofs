/* Who runs it and the glossary (the view `rules`): the band (the way back to the provers), then the page. A term of
   the text opens in place, under the text that links it; the address says which (?term=). What follows each drawing
   is usePage.ts's. */
import { getRouteApi, useMatches } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { canonical, parse } from '../../app/addr';
import { useKeys } from '../../app/keys';
import { addressOf, back, go, here } from '../../app/nav';
import type { RulesWords } from '../../data/rules';
import type { View as ViewData } from '../../data/view';
import { Crumb } from '../../frame/pieces';
import type { Params } from './address';
import { Before } from './Before';
import { type Model, model } from './model';
import { DefContext, type Opened } from './Opened';
import { PartnersContext } from './Partners';
import { firstSpot, type Spot } from './page';
import { focusTerm, linkAt, termAt, useOn, useRefs, walk } from './place';
import { Section } from './Section';
import { usePage } from './usePage';

export { Autoresearch } from './AutoresearchView';

const rootApi = getRouteApi('__root__');

/* the data of the leaf route: about or glossary */
function useRulesData(): { p: Params; words: RulesWords } | null {
  return useMatches({
    select: (ms) => {
      const m = ms[ms.length - 1];
      if (!m) return null;
      if (m.routeId === '/about/{-$a}/$' || m.routeId === '/glossary/{-$a}/$') {
        const d = m.loaderData;
        return d ? { p: d.p, words: d.words } : null;
      }
      return null;
    },
  });
}

export function View() {
  const data = useRulesData();
  const { board, view } = rootApi.useLoaderData();
  const words = data?.words ?? null;
  const m = useMemo(() => (words ? model(board, words) : null), [board, words]);
  if (!data || !m) return null;
  return <Rules m={m} p={data.p} members={view.credit.members} />;
}

function Rules({ m, p, members }: { m: Model; p: Params; members: ViewData['credit']['members'] }) {
  const r = useRefs();
  const screen = useMemo(() => m.screen(p.sec, p.item), [m, p.sec, p.item]);
  const { sec, item, spots } = screen;
  const termAtSec = screen.termAt;
  const letter = sec.id === 'glossary' ? m.ref.letterOf(p.at) : null;

  /* the term opened: the one the address names, under the text it was opened from, else the first that links it */
  const def = useMemo(() => m.def(p.term), [m, p.term]);
  const [pick, setPick] = useState<{ term: string; slot: string } | null>(null);
  const picked = pick && def && pick.term === def.id && spots.some((s: Spot) => s.slot === pick.slot);
  let slot: string | null = null;
  if (picked) slot = pick.slot;
  else if (def) slot = firstSpot(spots, def.id);
  /* the address shown, with a term opened or none (the glossary's letter stays) */
  const termed = (term: string | null): string => m.canon({ ...p, term });
  const close = (): void => {
    setPick(null);
    go(termed(null), { replace: true });
    if (def && slot) focusTerm(document, slot, def.id);
  };
  const opened: Opened | null = def && slot ? { def, slot, close } : null;

  const { take, give } = usePage(r, {
    sec: sec.id,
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
    /* a move inside this page (a part, a letter, a term of the glossary) is not a step of the history: the address is
       replaced. The address already shown, asked again, is told to the view (same) */
    const a = linkAt(e.target);
    const address = a ? addressOf(a.getAttribute('href')) : null;
    if (!a || address == null) return;
    const rt = parse(address);
    const q = m.addr.read(rt.path, { term: rt.q.get('term'), at: rt.q.get('at') });
    if (q.sec !== sec.id) return;
    e.preventDefault();
    go(address, canonical(address) === here() ? { from: a } : { replace: true, from: a });
  };
  /* the arrows walk the rules of a list */
  const onKeyDown = (e: KeyboardEvent): void => {
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && walk(r, e.target, e.key === 'ArrowDown')) e.preventDefault();
  };
  /* Esc closes the term opened, else does what the crumb does */
  const onEscape = (): undefined => {
    if (def) close();
    else back();
    return undefined;
  };
  useKeys([['Escape', onEscape]]);
  useOn(r.root, 'click', onClick);
  useOn(r.root, 'keydown', onKeyDown);

  const at = `${sec.id}|${item?.id ?? ''}|${termAtSec?.id ?? ''}`;
  return (
    <div className="page rules" data-sec={sec.id} ref={r.root}>
      <Before at={at} take={take} give={give}>
        <div className="rules-band" ref={r.band}>
          <div className="rules-row" ref={r.row}>
            <Crumb to="/" row>
              Provers
            </Crumb>
          </div>
        </div>
        <DefContext value={opened}>
          <PartnersContext value={members}>
            <div className="rules-main" ref={r.main}>
              <Section vm={screen.page} />
            </div>
          </PartnersContext>
        </DefContext>
      </Before>
    </div>
  );
}
