/* An address nothing answers (core.js `lost`) */
import { getRouteApi } from '@tanstack/react-router';
import { Lost } from './pieces';

const route = getRouteApi('/$');
export function LostView() {
  const { address } = route.useLoaderData();
  return <Lost address={address} />;
}
