/* What was where on the page before React draws a change: React's getSnapshotBeforeUpdate, the one moment the old page
   is still laid out after the change is decided. `take` measures when `at` changes; `give` receives the measure once
   the change is drawn, before the effects of the components around this one run. */
import { Component, type ReactNode } from 'react';

type Props<T> = { at: string; take: () => T | null; give: (t: T | null) => void; children: ReactNode };

export class Before<T> extends Component<Props<T>> {
  override getSnapshotBeforeUpdate(prev: Readonly<Props<T>>): { t: T | null } | null {
    return prev.at === this.props.at ? null : { t: this.props.take() };
  }
  override componentDidUpdate(_p: Readonly<Props<T>>, _s: unknown, snap: { t: T | null } | null): void {
    if (snap) this.props.give(snap.t);
  }
  override render(): ReactNode {
    return this.props.children;
  }
}
