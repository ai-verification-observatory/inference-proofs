/* The turn of a card. It is one number, t (0 the front, 1 the back), on a spring (TURN, at rest within 400 ms): the card
   turns by it, each face dims as it turns from the lamp (the most when the card is edge on), and the card comes off
   the table by it (11 % of its width, leaning 5 degrees, edge on), all from the same number. A second gesture during a
   turn sends it back from where it is, at the speed it has: it comes back the way it went, as dimmed and as high as it
   got. At rest the card is drawn by card.css from its data-side and nothing of the turn is left on it. */
import { release, spring, TURN } from '../../app/spring';
import { reduced } from '../../lib/media';
import type { Side } from '../model';
import { heave } from './heave';
import { paint } from './pose';
import type { Motion, Turn } from './registry';

const bare = (n: HTMLElement): void => {
  if (!n.getAttribute('style')) n.removeAttribute('style');
};
function settle(m: Motion, turn: Turn): void {
  m.turn = turn;
  m.flags.set({ turning: turn.at === 'turning' });
}

/* the card shows `side` now (its data-side has changed); quiet: a screen put back as it was, where nothing moves */
export function turned(m: Motion, side: Side, quiet: boolean): void {
  const el = m.el;
  m.side = side;
  const turn = el.querySelector<HTMLElement>('.ipc-turn');
  if (!turn || !el.querySelector('.ipc-back')) return;
  paint(m);
  const to = side === 'back' ? 1 : 0;
  const was = release(el, 'turn');
  /* a screen put back, reduced motion, or a card not drawn (out of the page, display:none): on its side at once */
  if (reduced() || quiet || !el.getClientRects().length) {
    settle(m, { at: 'rest' });
    return;
  }
  /* the lean of the lift is the first turn's: a turn sent back comes down the way it went up */
  const first: 1 | -1 = to === 1 ? 1 : -1;
  const lean = was && m.turn.at === 'turning' ? m.turn.lean : first;
  settle(m, { at: 'turning', lean });
  const u = el.offsetWidth / 100;
  const dims = [...el.querySelectorAll<HTMLElement>('.ipc-dim')];
  const { t: from = 1 - to } = was?.vals ?? {};
  spring(el, 'turn', {
    from: { t: from },
    to: { t: to },
    feel: TURN,
    velocity: was?.vel,
    write: ({ t = to }) => {
      const a = Math.sin(Math.PI * t);
      turn.style.transform = `rotateY(${(-180 * t).toFixed(3)}deg)`;
      const dim = Math.min(0.64, Math.max(0, 0.64 * (1 - Math.abs(Math.cos(Math.PI * t)))));
      for (const d of dims) d.style.opacity = dim.toFixed(4);
      heave(m, 'turn', 11 * u * a, lean * 5 * a);
    },
    end: (rest) => {
      turn.style.removeProperty('transform');
      bare(turn);
      for (const d of dims) {
        d.style.removeProperty('opacity');
        bare(d);
      }
      heave(m, 'turn', 0, 0);
      if (rest) settle(m, { at: 'rest' });
    },
  });
}
