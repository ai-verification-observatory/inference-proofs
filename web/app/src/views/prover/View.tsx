/* A prover's page as the router draws it (/p/<id>[/<section>[/<item>]]): the page of its prover (Page.tsx), or the page
   of nothing for an id the board does not hold. The flight of a card from the table to this page is the frame's: the
   card's landing place is the held card, <button data-key="card:<id>"> in aside.prover-held, in place from the page's
   first drawing. */
import { getRouteApi } from '@tanstack/react-router';
import { useMemo } from 'react';
import { Lost } from '../../frame/pieces';
import { ctxOf } from './ctx';
import { NO_PROVER } from './def';
import { Page } from './Page';

const route = getRouteApi('/p/{-$id}/{-$section}/{-$item}');
const root = getRouteApi('__root__');

export function View() {
  const { p, words } = route.useLoaderData();
  const { board, view } = root.useLoaderData();
  const s = board.system(p.id);
  const c = useMemo(() => (s ? ctxOf(board, view, words, s) : null), [board, view, words, s]);
  if (!c) return p.id ? <Lost title={NO_PROVER} address={`/p/${p.id}`} /> : <Lost address="/p" />;
  return <Page p={p} c={c} />;
}
