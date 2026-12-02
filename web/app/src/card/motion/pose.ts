/* A card's answer to the pointer: a spring of its pose (app/spring.ts, POINT) that follows the pointer. A card on the
   table leans 8 degrees at most and comes up 12 px; a card in hand leans 5 degrees (it is being read) and comes up 8 px.
   No shadow: the hard cut edge of the stock grounds the card, and shows more of itself the more the card leans.
   Everything settles in under 400 ms. The light is most of what the lamp gives on a turn, and it falls on stock and
   ink only: black type stays black (card.css).

   The part under the pointer is told (Motion.tell) only once the pointer has really moved over the card: a card that
   lands under a resting pointer, or is drawn under it, tells nothing. */
import { POINT, release, spring } from '../../app/spring';
import { reduced } from '../../lib/media';
import { controlOf, partUnder } from '../control';
import { isSmall, type Size } from '../model';
import { type Answer, FLAT, type Motion, type Pose, pointerAt } from './registry';

const LEAN: Readonly<Record<Size, number>> = { hand: 5, table: 8, mini: 0, plate: 0 };
const LIFT: Readonly<Record<Size, number>> = { hand: 8, table: 12, mini: 4, plate: 4 };
const GLOSS = 0.8;
/* how far the cut edge of the stock slides out, in the card's unit per degree of lean */
const EDGE = 0.13;
/* how near its mark each number of the pose is at rest */
const AT = { rx: 0.004, ry: 0.004, z: 0.004, gx: 0.004, gy: 0.004, gl: 0.004 };
const KEYS = ['rx', 'ry', 'z', 'gx', 'gy', 'gl'] as const satisfies readonly (keyof Pose)[];

const fixed = (x: number, n: number): string => x.toFixed(n);

/* the pose written on the card's layers: the tilt, the cut edge of the stock, the lights of the face up */
export function paint(m: Motion): void {
  const a = m.answer;
  const el = m.el;
  const tilt = el.querySelector<HTMLElement>('.ipc-tilt');
  if (!a || !tilt) return;
  const c = a.c;
  const lift = `translate3d(0,${fixed(-c.z * 0.5, 2)}px`;
  if (isSmall(m.size)) {
    tilt.style.transform = `${lift},0)`;
    return;
  }
  tilt.style.transform = `${lift},${fixed(c.z, 2)}px) rotateX(${fixed(c.rx, 3)}deg) rotateY(${fixed(c.ry, 3)}deg)`;
  const u = el.offsetWidth / 100;
  /* the cut edge of the stock shows on the side that is nearer the reader */
  const base = Math.max(1.5, u * 0.62);
  el.style.setProperty('--lx', `${fixed(-c.ry * EDGE * u, 2)}px`);
  el.style.setProperty('--ly', `${fixed(base + c.rx * EDGE * u, 2)}px`);
  const back = m.side === 'back';
  const lit = c.gl > 0.004;
  /* off the table (lifted or leaning) the card is seen in perspective; at rest it is flat on the page, so its rules and
     type fall on whole pixels (card.css) */
  m.flags.set({ lit: a.hot || lit, raised: c.z > 0.01 || Math.abs(c.rx) > 0.001 || Math.abs(c.ry) > 0.001 });
  /* the band's own light, under its type (card.css .ipc-field:before) */
  if (lit) {
    el.style.setProperty('--gl', fixed(c.gl, 3));
    el.style.setProperty('--gx', fixed(c.gx * (back ? -1 : 1), 3));
    el.style.setProperty('--gy', fixed(c.gy, 3));
  } else if (el.style.getPropertyValue('--gl')) {
    for (const p of ['--gl', '--gx', '--gy']) el.style.removeProperty(p);
  }
  for (const face of el.querySelectorAll<HTMLElement>('.ipc-face')) {
    const isBack = face.classList.contains('ipc-back');
    const mir = isBack ? -1 : 1;
    const on = isBack === back ? c.gl : 0;
    const shade = face.querySelector<HTMLElement>('.ipc-shade');
    const glint = face.querySelector<HTMLElement>('.ipc-glint');
    /* at rest the lights carry no transform: they are paint on the face, not layers */
    if (shade) {
      const up = on > 0.004;
      shade.style.opacity = up ? fixed(0.14 + on * 0.7, 3) : '';
      shade.style.transform = up
        ? `translate3d(${fixed((c.gx * mir * 15 + 13) * on, 2)}%,${fixed((c.gy * 15 + 15) * on, 2)}%,0)`
        : '';
    }
    if (glint) {
      glint.style.opacity = fixed(on, 3);
      glint.style.transform = lit ? `translate3d(${fixed((c.gx * mir * 0.8 + c.gy * 0.34) * 10.5, 2)}%,0,0)` : '';
    }
  }
}

/* the pose goes to its target from where it is, at the speed it has: the spring of the card's answer */
function aim(m: Motion, a: Answer, to: Partial<Pose>): void {
  Object.assign(a.t, to);
  if (a.aim) {
    a.aim({ ...a.t });
    return;
  }
  const run = spring(m.el, 'point', {
    from: { ...a.c },
    to: { ...a.t },
    feel: POINT,
    precision: AT,
    prompt: true,
    write: (v) => {
      for (const k of KEYS) a.c[k] = v[k] ?? a.c[k];
      paint(m);
    },
    end: () => {
      a.aim = null;
    },
  });
  a.aim = run ? (t) => run.aim({ ...t }) : null;
}
const answerOf = (m: Motion): Answer => {
  m.answer ??= { hot: false, c: { ...FLAT }, t: { ...FLAT }, aim: null };
  return m.answer;
};
function rest(m: Motion): void {
  const a = m.answer;
  if (!a) return;
  a.hot = false;
  aim(m, a, { rx: 0, ry: 0, z: 0, gl: 0 });
}
/* keyboard focus: the card comes up, square, and no light crosses it: the ring says where the keys are */
function focusPose(m: Motion): void {
  if (reduced()) return;
  const a = answerOf(m);
  a.hot = false;
  aim(m, a, { rx: 0, ry: 0, z: LIFT[m.size], gl: 0 });
}
/* the same card at another size (picked up from the table): the cut edge as card.css draws it */
export function resized(m: Motion, size: Size): void {
  m.size = size;
  m.el.style.removeProperty('--lx');
  m.el.style.removeProperty('--ly');
  paint(m);
}

/* the part under the pointer, told when it changes */
function tell(m: Motion, part: string | null): void {
  if (part === m.told.part) return;
  m.told.part = part;
  m.tell?.(part, m.side);
}
/* the pointer has not moved over the card since now (it was drawn, landed or left): nothing is under it */
export function unmoved(m: Motion): void {
  m.told.moved = false;
  m.told.from = pointerAt();
  tell(m, null);
}
const partAt = (m: Motion, e: PointerEvent): string | null =>
  partUnder(m.el, e.clientX, e.clientY)?.dataset['part'] ?? null;
/* the card's control holds the keyboard's focus */
const keyed = (m: Motion): boolean => !!controlOf(m.el)?.matches(':focus-visible');

/* a live card answers the pointer and tells the part under it; the returned function stops it */
export function listen(m: Motion): () => void {
  const el = m.el;
  const ac = new AbortController();
  const on = { signal: ac.signal };
  el.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType === 'touch' || reduced()) return;
      const a = answerOf(m);
      const b = el.getBoundingClientRect();
      const px = (e.clientX - b.left) / b.width - 0.5;
      const py = (e.clientY - b.top) / b.height - 0.5;
      const lean = LEAN[m.size];
      a.hot = true;
      aim(m, a, {
        ry: px * 2 * lean,
        rx: -py * 2 * lean * 0.8,
        z: e.buttons ? 1 : LIFT[m.size],
        gx: px * 2,
        gy: py * 2,
        gl: GLOSS,
      });
    },
    on,
  );
  el.addEventListener('pointerleave', () => (keyed(m) ? focusPose(m) : rest(m)), on);
  el.addEventListener(
    'pointermove',
    (e) => {
      const t = m.told;
      if (!t.moved) {
        if (m.flags.get().flying) return;
        if (!t.from) {
          t.from = { x: e.clientX, y: e.clientY };
          return;
        }
        if (e.clientX === t.from.x && e.clientY === t.from.y) return;
        t.moved = true;
      }
      tell(m, partAt(m, e));
    },
    on,
  );
  el.addEventListener('pointerover', (e) => m.told.moved && tell(m, partAt(m, e)), on);
  el.addEventListener('pointerleave', () => unmoved(m), on);
  el.addEventListener(
    'pointerdown',
    () => {
      if (m.answer && !reduced()) aim(m, m.answer, { z: 1 });
    },
    on,
  );
  el.addEventListener(
    'pointerup',
    () => {
      if (m.answer?.hot) aim(m, m.answer, { z: LIFT[m.size] });
    },
    on,
  );
  el.addEventListener('focusin', () => keyed(m) && focusPose(m), on);
  el.addEventListener('focusout', () => rest(m), on);
  return () => {
    ac.abort();
    release(el, 'point');
  };
}
