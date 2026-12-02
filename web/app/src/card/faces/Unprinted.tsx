/* The unprinted side of a card (a system not run, the top card of a pile), as the back of a playing card: flat dark
   stock, a frame of fine hatching one step lighter, and the turnstile in cobalt at its heart. It is seen, not read. */
import { Ts } from './Ts';

export function Unprinted() {
  return (
    <span className="ipc-unp" aria-hidden="true">
      <span className="ipc-unp-heart">
        <Ts className="ipc-unp-ts" />
      </span>
    </span>
  );
}
