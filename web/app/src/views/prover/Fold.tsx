/* A fold of a prover's page: one gesture down (base.css .disclosure). Its state rides in the address
   (/p/<id>/<section>/<item>) and the page keeps it while the address moves on (state.ts FoldState); the reader's
   toggle goes to the page, which writes the address. A fold the page opened itself is drawn open and still. */
import { createContext, type ReactNode, useContext } from 'react';
import { cx } from '../../lib/cx';
import type { FoldState } from './state';

export type Folds = { state: FoldState; toggle: (at: string, open: boolean) => void };
const FoldContext = createContext<Folds>({ state: {}, toggle: () => undefined });
export const FoldsData = FoldContext.Provider;

export function Fold({ at, summary, children }: { at: string; summary: ReactNode; children: ReactNode }) {
  const { state, toggle } = useContext(FoldContext);
  const f = state[at];
  return (
    <details
      className={cx('disclosure prover-fold', f?.still && 'is-still')}
      data-item={at}
      open={!!f?.open}
      onToggle={(e) => toggle(at, e.currentTarget.open)}
    >
      <summary>
        <span className="prover-fold-s">{summary}</span>
      </summary>
      <div className="prover-fold-b">{children}</div>
    </details>
  );
}
