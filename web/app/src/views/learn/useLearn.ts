/* What every screen of Learn reads: the board and the view, the route's data, the card's world, the steps, the texts
   and the model of the steps' bodies. */
import { getRouteApi } from '@tanstack/react-router';
import { useMemo } from 'react';
import { useCardWorld } from '../../card';
import { learnModel } from './model';
import { steps } from './steps';
import { texts } from './text';

const learnApi = getRouteApi('/learn/{-$a}/{-$b}/$');
const rootApi = getRouteApi('__root__');

export function useLearn() {
  const { board, view } = rootApi.useLoaderData();
  const d = learnApi.useLoaderData();
  const w = useCardWorld();
  const S = steps(board.ip);
  const T = texts(board, view);
  const M = useMemo(
    () => learnModel(board, T, S, { D: d.words, PW: d.proverWords, rules: d.rules }, w),
    [board, T, S, d.words, d.proverWords, d.rules, w],
  );
  return { board, view, d, w, S, T, M };
}
