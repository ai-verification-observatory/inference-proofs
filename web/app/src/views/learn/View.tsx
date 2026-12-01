/* Learn: the hub and the steps of one request (Walk), or an article (Read). */
import { getRouteApi } from '@tanstack/react-router';
import { Read } from './Read';
import { Walk } from './Walk';

const learnApi = getRouteApi('/learn/{-$a}/{-$b}/$');

export function View() {
  const { p } = learnApi.useLoaderData();
  return p.at === 'read' ? <Read /> : <Walk />;
}
