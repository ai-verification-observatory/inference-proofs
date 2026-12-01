/* A small card beside a text that names it: a prover's (the frame's), a model's or a system not run's, each opening
   its page. */
import { getRouteApi } from '@tanstack/react-router';
import type { MouseEvent } from 'react';
import { model as modelAddr, notRun as notRunAddr } from '../../app/addr';
import { go } from '../../app/nav';
import { Card } from '../../card';
import { ProverCard } from '../../frame/ProverCard';
import { assertNever } from '../../lib/assert';
import type { CardRef } from './markup';

const rootApi = getRouteApi('__root__');
const opens = (to: string) => ({
  onClick: (e: MouseEvent<HTMLButtonElement>) => go(to, { from: e.currentTarget }),
});

export function SmallCard({ x }: { x: CardRef }) {
  const { board } = rootApi.useLoaderData();
  switch (x.kind) {
    case 'prover': {
      const s = board.system(x.id);
      return s ? <ProverCard system={s} size="plate" /> : null;
    }
    case 'model': {
      const r = board.rung(x.id);
      return r ? <Card kind="model" data={r} size="plate" {...opens(modelAddr(r.id))} /> : null;
    }
    case 'notrun': {
      const n = board.notRun.find((y) => y.id === x.id);
      return n ? <Card kind="notrun" data={n} size="plate" {...opens(notRunAddr(n.reason))} /> : null;
    }
    default:
      return assertNever(x.kind);
  }
}

export function SmallCards({ cards, className }: { cards: CardRef[]; className: string }) {
  return (
    <div className={className}>
      {cards.map((c) => (
        <SmallCard key={c.kind + c.id} x={c} />
      ))}
    </div>
  );
}
