/* The frame: the bar, the note line, the stage, the foot and the finder, and what the frame does by itself for every
   view: one thing of the bar lit, the document's title, the way back (the crumb, Esc), the keys of the whole app, the
   first focus on a new screen, the scroll position put back on Back, Forward and a reload, and the second click of a
   double click dropped when the first one has just changed the screen (frame/listeners.ts, frame/arrival.ts). */
import { getRouteApi, useRouter } from '@tanstack/react-router';
import { useCallback, useMemo, useRef } from 'react';
import type { Board } from '../app/board';
import { useLayoutRelay } from '../app/layout';
import type { FinderEntry } from '../app/views';
import { words } from '../app/words';
import { Card, CardWorld, world } from '../card';
import type { Source } from '../data/load';
import type { Note } from '../data/note';
import type { View as ViewData } from '../data/view';
import { VIEWS } from '../views/registry';
import { useArrival } from './arrival';
import { Bar } from './Bar';
import { Finder } from './Finder';
import { Foot, NoteLine } from './Foot';
import { ownEntries } from './index';
import { useAppKeys, useDoubleClickGuard, useLinkClicks, useReadAhead } from './listeners';
import { useLeaf } from './meta';
import { useFinder } from './useFinder';

const root = getRouteApi('__root__');

type Shared = { board: Board; view: ViewData; note: Note };

/* what the views add to the finder (each def's finder(), in the order of the views), read when it first opens */
async function viewEntries(source: Source, d: Shared): Promise<FinderEntry[]> {
  const [rules, provers, proverD, learnD, rulesD] = await Promise.all([
    source.get('rules'),
    import('../views/provers/def'),
    import('../views/prover/def'),
    import('../views/learn/def'),
    import('../views/rules/def'),
  ]);
  return [...provers.finder(d), ...proverD.finder(d.board), ...learnD.finder(d), ...rulesD.finder(d, rules)];
}

/* a row of cards in the finder: the mini card its option holds */
function finderCard(board: Board, e: FinderEntry) {
  if (e.card?.kind === 'prover') {
    const s = board.system(e.card.id);
    return s ? <Card kind="prover" data={s} size="mini" live={false} tabIndex={-1} /> : null;
  }
  if (e.card?.kind === 'model') {
    const r = board.rung(e.card.id);
    return r ? <Card kind="model" data={r} size="mini" live={false} tabIndex={-1} /> : null;
  }
  return null;
}

export function Frame() {
  const { board, view, note } = root.useLoaderData();
  const router = useRouter();
  const leaf = useLeaf();
  /* the view is one element for as long as it is the view shown: what the frame alone redraws (the finder as it is
     typed in, the read ahead) never redraws the page */
  const page = useMemo(() => {
    const View = VIEWS[leaf.view];
    return <View key={leaf.view} />;
  }, [leaf.view]);
  const stage = useRef<HTMLElement>(null);
  /* the world every card is printed in: the board, the view, the note, the site's words */
  const cards = useMemo(() => world({ ip: board.ip, view, note, words }), [board, view, note]);
  const ready = useReadAhead(router);
  useDoubleClickGuard();
  useLinkClicks();
  useAppKeys();
  useLayoutRelay();
  useArrival(leaf, stage);
  const index = useCallback(
    () => viewEntries(router.options.context.source, { board, view, note }),
    [router, board, view, note],
  );
  const card = useCallback((e: FinderEntry) => finderCard(board, e), [board]);
  const own = useMemo(() => ownEntries(board), [board]);
  const finder = useFinder(own, index, ready);

  return (
    <CardWorld value={cards}>
      <button className="skip" type="button" onClick={() => stage.current?.focus()}>
        To the page
      </button>
      <Bar note={note} place={leaf.meta.place} finder={finder} />
      <NoteLine note={note} />
      <main className={`stage view-${leaf.view}`} id="stage" tabIndex={-1} ref={stage}>
        {page}
      </main>
      <Foot ip={board.ip} view={view} note={note} />
      <Finder view={finder} card={card} />
    </CardWorld>
  );
}
