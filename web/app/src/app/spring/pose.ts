/* A pose: an element drawn off where it is laid out, on the engine's moves (app/spring.ts states the engine's
   contract): arrive (FLIP), hold, and wipe. */
import { reduced } from '../../lib/media';
import { FADE, type Feel, MOVE, type Vals } from './feel';
import { nums, type Run, register, release, spring } from './run';

/* ---------------- a pose: an element drawn off where it is laid out ---------------- */
/* x, y: an offset (px, or em); s: a scale, or sx and sy; o: an opacity. Rest: no offset, scale 1, opacity 1. */
type PoseKey = 'x' | 'y' | 's' | 'sx' | 'sy' | 'o';
export type Pose = Vals<PoseKey>;
const REST: Readonly<Record<PoseKey, number>> = { x: 0, y: 0, s: 1, sx: 1, sy: 1, o: 1 };
const KEYS: readonly PoseKey[] = ['x', 'y', 's', 'sx', 'sy', 'o'];

type Styled = Element & ElementCSSInlineStyle;
/* writes a pose on an element, and gives the element back its own inline style for what it wrote when the move ends
   (a move in another slot may be writing the rest). A transition the style sheet sets on what the move writes
   (transform, opacity) is held off while it moves. */
function poser(el: Styled, o: { origin?: string | undefined; unit?: 'px' | 'em' | undefined }) {
  const st = el.style;
  const was = { transform: st.transform, opacity: st.opacity, origin: st.transformOrigin, transition: st.transition };
  let moved = false;
  let faded = false;
  let held = false;
  const u = o.unit ?? 'px';
  return {
    write({ x, y, s, sx, sy, o: op }: Pose): void {
      const t: string[] = [];
      if (x != null || y != null) t.push(`translate(${(x ?? 0).toFixed(3)}${u},${(y ?? 0).toFixed(3)}${u})`);
      if (s != null) t.push(`scale(${s.toFixed(5)})`);
      else if (sx != null || sy != null) t.push(`scale(${(sx ?? 1).toFixed(5)},${(sy ?? 1).toFixed(5)})`);
      if (!moved && !faded) {
        /* first frame: a transition of the style sheet on what moves is held off */
        held = /\b(all|transform|opacity)\b/.test(getComputedStyle(el).transitionProperty);
        if (held) st.transition = 'none';
        if (t.length && o.origin) st.transformOrigin = o.origin;
      }
      if (t.length) {
        moved = true;
        st.transform = t.join(' ');
      }
      if (op != null) {
        faded = true;
        st.opacity = op.toFixed(4);
      }
    },
    restore(): void {
      if (moved) {
        st.transform = was.transform;
        if (o.origin) st.transformOrigin = was.origin;
      }
      if (faded) st.opacity = was.opacity;
      if (held) st.transition = was.transition;
      if (!el.getAttribute('style')) el.removeAttribute('style');
    },
  };
}

export type ArriveOptions = {
  slot?: string;
  feel?: Feel;
  delay?: number;
  /* the pose it goes to (rest by default) */
  to?: Pose;
  origin?: string;
  unit?: 'px' | 'em';
  /* at its end the element keeps the pose written last (it is drawn anew by React, or removed) */
  keep?: boolean;
  end?(rest: boolean): void;
};

/* an element arrives where it is laid out, from a pose: `from`, or what from(el) measures once the move it may be in
   has been stopped and taken off (the element is measured where it is laid out). FLIP: it is laid out at its new
   place already; it is drawn from where it was, and goes. */
export function arrive(el: Styled, from: Pose | ((el: Styled) => Pose | null), o: ArriveOptions = {}): Run | null {
  const slot = o.slot ?? 'pose';
  const was = release(el, slot);
  if (reduced()) return null;
  const f = typeof from === 'function' ? from(el) : from;
  if (!f) return null;
  const fv: Record<PoseKey, number | undefined> = { ...REST_NONE };
  const tv: Record<PoseKey, number | undefined> = { ...REST_NONE };
  for (const k of KEYS) {
    const a = f[k];
    const b = o.to?.[k];
    /* asked for: from where it is said to be, to where it is said to go (rest by default) */
    if (a != null || b != null) {
      fv[k] = a ?? REST[k];
      tv[k] = b ?? REST[k];
    } else if (was?.vals[k] != null) {
      /* what the move taken over was drawing and this one does not ask for goes on to rest from where it is */
      fv[k] = was.vals[k];
      tv[k] = REST[k];
    }
  }
  const p = poser(el, o);
  return spring(el, slot, {
    from: fv,
    to: tv,
    feel: o.feel ?? MOVE,
    delay: o.delay ?? 0,
    /* an offset in em is at rest within a hundredth of one (0.2 px of a 20 px type) */
    precision: o.unit === 'em' ? { x: 0.01, y: 0.01 } : undefined,
    velocity: was?.vel,
    write: p.write,
    end(rest) {
      if (!o.keep) p.restore();
      o.end?.(rest);
    },
  });
}
const REST_NONE: Record<PoseKey, number | undefined> = {
  x: undefined,
  y: undefined,
  s: undefined,
  sx: undefined,
  sy: undefined,
  o: undefined,
};

/* a pose held where it is (an element kept unseen until another move takes it over): stopped by release() or by the
   next move in its slot, which gives the element back its own style */
export function hold(el: Styled, pose: Pose, slot = 'pose'): void {
  release(el, slot);
  if (reduced()) return;
  const p = poser(el, {});
  const v = nums(pose);
  p.write(v);
  register({
    spec: { from: v, to: v, feel: FADE, write: p.write, end: () => p.restore() },
    key: el,
    slot,
    vals: v,
    to: v,
    vel: undefined,
    asked: performance.now(),
    ctrl: null,
    over: false,
  });
}

/* an element printed again from its left edge (a clip that opens, as a band or a part of a card is printed): nothing of
   it moves. opaque: at full opacity while it is wiped in (a part of a card whose opacity the style sheet brings up). */
export function wipe(el: Styled, o: { opaque?: boolean; feel?: Feel; slot?: string } = {}): Run | null {
  const slot = o.slot ?? 'wipe';
  release(el, slot);
  if (reduced()) return null;
  const st = el.style;
  const was = { clip: st.clipPath, opacity: st.opacity, transition: st.transition };
  st.transition = 'none';
  if (o.opaque) st.opacity = '1';
  return spring(el, slot, {
    from: { w: 100 },
    to: { w: 0 },
    feel: o.feel ?? FADE,
    precision: { w: 0.1 },
    write: ({ w }) => {
      st.clipPath = `inset(0 ${(w ?? 0).toFixed(2)}% 0 0)`;
    },
    end: () => {
      st.clipPath = was.clip;
      st.opacity = was.opacity;
      st.transition = was.transition;
      if (!el.getAttribute('style')) el.removeAttribute('style');
    },
  });
}
