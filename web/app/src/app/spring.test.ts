import { SpringValue } from '@react-spring/web';
import { describe, expect, it } from 'vitest';
import { DEAL, FADE, type Feel, MOVE, POINT, ROLL, SWAP, settles, TURN } from './spring';

/* the engine's own spring, stepped by hand a frame (16 ms) at a time: the ms it takes to come to rest */
async function engine(feel: Feel, d: number, precision: number): Promise<number> {
  const s = new SpringValue(d);
  void s.start({ to: 0, config: { ...feel, precision } });
  await Promise.resolve();
  let t = 0;
  while (!s.idle && t < 5000) {
    s.advance(16);
    t += 16;
  }
  return t;
}

describe('the springs', () => {
  it('settles() integrates as the engine does', async () => {
    for (const [feel, d, p] of [
      [MOVE, 800, 0.2],
      [TURN, 1, 0.001],
      [FADE, 1, 0.004],
    ] as const) {
      const ours = settles(feel, d, p);
      const theirs = await engine(feel, d, p);
      /* the engine steps whole frames: it comes to rest in the frame that holds our time */
      expect(theirs).toBeGreaterThanOrEqual(ours);
      expect(theirs - ours).toBeLessThan(16);
    }
  });

  /* every move is at rest within 500 ms of the gesture, at the farthest it is asked to go and the latest it leaves (a
     move leaves at the frame after the one it is asked in: 17 ms) */
  it.each([
    ['a flight across a 2560 px window', MOVE, Math.hypot(2560, 1440), 0.2, 0],
    ['a scroll across 20 000 px (a page scrolls by whole px)', MOVE, 20_000, 1, 0],
    ['the last card of a dealt hand', DEAL, 1500, 0.2, 120],
    ['what arrives, the last of a reveal', FADE, 10, 0.2, 200],
    ['an opacity, the last of a reveal', FADE, 1, 0.004, 200],
    ['a change-over, after a card has landed', SWAP, 1, 0.004, 240],
    ['a turn', TURN, 1, 0.001, 0],
    ['the last column of a numeral rolling 9 figures', ROLL, 9, 0.01, 140],
    ['a card answering the pointer', POINT, 6, 0.004, 0],
  ] as const)('%s', (_, feel, d, p, wait) => {
    expect(wait + 17 + settles(feel, d, p)).toBeLessThan(500);
  });

  it('a card turned, or answering the pointer, comes back by less than 4 %; the others do not pass their mark', () => {
    const past = (feel: Feel): number => {
      const k = ((2 * Math.PI) / feel.frequency) ** 2;
      const c = (4 * Math.PI * feel.damping) / feel.frequency;
      let x = 1;
      let v = 0;
      let most = 0;
      for (let t = 0; t < 1000; t++) {
        v += -k * 1e-6 * x - c * 1e-3 * v;
        x += v;
        most = Math.max(most, -x);
      }
      return most;
    };
    for (const f of [TURN, POINT]) {
      expect(past(f)).toBeGreaterThan(0.01);
      expect(past(f)).toBeLessThan(0.04);
    }
    for (const f of [MOVE, DEAL, FADE, SWAP]) expect(past(f)).toBeLessThan(1e-6);
  });

  it('a card answering the pointer is most of the way there within three frames', () => {
    const k = ((2 * Math.PI) / POINT.frequency) ** 2;
    const c = (4 * Math.PI * POINT.damping) / POINT.frequency;
    let x = 1;
    let v = 0;
    for (let t = 0; t < 50; t++) {
      v += -k * 1e-6 * x - c * 1e-3 * v;
      x += v;
    }
    /* after three frames (50 ms) a fifth of the way at most is left: the card keeps up with the pointer */
    expect(Math.abs(x)).toBeLessThan(0.2);
  });
});
