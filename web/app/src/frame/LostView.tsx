/* An address nothing answers (core.js `lost`), or one a view does not know: the address as it is shown */
import { useRouterState } from '@tanstack/react-router';
import { Lost } from './pieces';

export function LostView() {
  const address = useRouterState({ select: (s) => s.location.pathname + s.location.searchStr });
  return <Lost address={address} />;
}
