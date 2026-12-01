/* A pile: the unprinted side of its top card, the count and what its cards have in common. */
import { type Pile, pileFront } from '../model';
import { Tex } from './Tex';
import { Ts } from './Ts';

export function PileFront({ pile }: { pile: Pile }) {
  const f = pileFront(pile);
  return (
    <>
      <Tex texture={f.texture} />
      <Ts className="ipc-mark" />
      <span className="ipc-count">{f.count}</span>
      <span className="ipc-plab">{f.label}</span>
    </>
  );
}
