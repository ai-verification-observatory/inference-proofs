/* A prover's card that opens its page (App.card of js/core.js): the card with the key that lets it travel
   (data-key="card:<id>"), and a click that opens the prover's page, the card flying from where it is. A drag across the
   card is not a click (the pointer came up more than 6 px from where it went down); with Cmd, Ctrl, Shift or the
   middle button the page opens in another tab, as a link would. open={false} leaves the click to the caller. */
import { type Ref, useRef } from 'react';
import { key, prover } from '../app/addr';
import type { BoardSystem } from '../app/board';
import { go, url } from '../app/nav';
import { Card, type CardHandle, type CardProps } from '../card';

type Props = Omit<CardProps, 'kind' | 'data'> & { system: BoardSystem; open?: boolean; ref?: Ref<CardHandle> };

export function ProverCard({ system, open = true, onClick, onPointerDown, onAuxClick, ...rest }: Props) {
  const down = useRef<{ x: number; y: number } | null>(null);
  const tab = (): void => {
    window.open(url(prover(system.id)), '_blank', 'noopener');
  };
  return (
    <Card
      kind="prover"
      data={system}
      data-key={key('card', system.id)}
      {...rest}
      onPointerDown={(e) => {
        down.current = { x: e.clientX, y: e.clientY };
        onPointerDown?.(e);
      }}
      onClick={(e) => {
        onClick?.(e);
        if (!open || e.defaultPrevented) return;
        const d = down.current;
        down.current = null;
        if (e.detail > 0 && d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) return;
        if (e.metaKey || e.ctrlKey || e.shiftKey) {
          tab();
          return;
        }
        go(prover(system.id), { from: e.currentTarget });
      }}
      onAuxClick={(e) => {
        onAuxClick?.(e);
        if (open && e.button === 1) {
          e.preventDefault();
          tab();
        }
      }}
    />
  );
}
