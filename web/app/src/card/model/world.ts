/* The world a card is printed in: the board, the site's view of it, the build's note, and what every small card of the
   board shares. */
import type { IP } from '../../data/ip';
import type { Note } from '../../data/note';
import type { View } from '../../data/view';
import { nb } from '../../lib/format';
import { miniWide } from './fit';
import type { World } from './types';

export function world(o: { ip: IP; view?: View | null; note?: Note; words?: (t: string) => string }): World {
  return { ip: o.ip, view: o.view ?? null, note: o.note ?? null, words: o.words ?? nb, miniWide: miniWide(o.ip) };
}
