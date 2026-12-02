/* How far a card is off the table: its flight and its turn lift it at once, each by its own amount, and the turn leans
   it. Written on the card's .ipc-heave layer; at rest nothing is written there. */
import type { Heave, Motion } from './registry';

export function heave(m: Motion, part: 'fly' | 'turn', z: number, rx = 0): void {
  const h = m.el.querySelector<HTMLElement>('.ipc-heave');
  if (!h) return;
  const l: Heave = { ...m.heave, [part]: z, rx: part === 'turn' ? rx : m.heave.rx };
  m.heave = l;
  if (Math.abs(l.fly) < 0.005 && Math.abs(l.turn) < 0.005 && Math.abs(l.rx) < 0.0005) {
    m.heave = { fly: 0, turn: 0, rx: 0 };
    h.style.removeProperty('transform');
    if (!h.getAttribute('style')) h.removeAttribute('style');
    return;
  }
  h.style.transform = `translateZ(${(l.fly + l.turn).toFixed(2)}px) rotateX(${l.rx.toFixed(3)}deg)`;
}
