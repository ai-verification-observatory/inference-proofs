/* The parts of a full card's print, by side, in the order of the print. A prover's front: name standing model position
   proving replies-per-proof proof-size verify-time fidelity criteria criterion:<id> imprint; its back: name model
   standing total replies-per-proof one-time checks check:<id> pin imprint. A model prints its name, the two sides of
   serving when the board holds one (ps, rs) and its imprint; a system not run its imprint, and its name on the back. A
   small card and a pile have no parts. */
import { assertNever } from '../../lib/assert';
import { leadOf, perProof, pinLine, val } from './read';
import { standing } from './standing';
import {
  type Item,
  isSmall,
  type Keep,
  type Mark,
  type MarkLook,
  NO_MARK,
  type PartName,
  type Parts,
  type Side,
  type Size,
  type World,
} from './types';

const NONE: Parts = { front: [], back: [] };
const hasPerProof = (it: Item): boolean =>
  it.kind === 'prover' && val(leadOf(it.data).figure) != null && !!perProof(it.data);

export function parts(w: World, it: Item, size: Size = 'table'): Parts {
  if (isSmall(size)) return NONE;
  switch (it.kind) {
    case 'prover': {
      const s = it.data;
      const front: PartName[] = ['name', 'standing', 'model'];
      if (standing(w, s).rank) front.push('position');
      front.push('proving');
      if (hasPerProof(it)) front.push('replies-per-proof');
      front.push('proof-size', 'verify-time', 'fidelity', 'criteria', ...s.criteria.map(criterion), 'imprint');
      const back: PartName[] = ['name', 'model', 'standing', 'total', 'replies-per-proof', 'one-time', 'checks'];
      back.push(...s.checks.map(check));
      if (pinLine(w, s)) back.push('pin');
      back.push('imprint');
      return { front, back };
    }
    case 'model': {
      const sv = it.data.serving;
      const sides = val(sv.prompt_gpu_s) != null || val(sv.reply_gpu_s) != null;
      return { front: sides ? ['name', 'ps', 'rs', 'imprint'] : ['name', 'imprint'], back: ['name', 'imprint'] };
    }
    case 'notrun':
      return { front: ['imprint'], back: ['name', 'imprint'] };
    case 'pile':
      return NONE;
    default:
      return assertNever(it);
  }
}
export const criterion = (c: { id: string }): PartName => `criterion:${c.id}`;
export const check = (c: { id: string }): PartName => `check:${c.id}`;

/* the parts printed inside a part (a kept part keeps the part around it printed) */
export function nested(it: Item, part: string): PartName[] {
  if (it.kind !== 'prover') return [];
  if (part === 'criteria') return it.data.criteria.map(criterion);
  if (part === 'checks') return it.data.checks.map(check);
  if (part === 'proving' && hasPerProof(it)) return ['replies-per-proof'];
  return [];
}
/* the side a part is on: the side up when it is printed there, else the other one, else null */
export function partSide(w: World, it: Item, part: string, up: Side, size: Size = 'table'): Side | null {
  const p = parts(w, it, size);
  const other: Side = up === 'back' ? 'front' : 'back';
  if (p[up].some((x) => x === part)) return up;
  return p[other].some((x) => x === part) ? other : null;
}
/* printed while `keep` is the list of parts shown (null: all) */
export function printed(it: Item, part: string, keep: Keep): boolean {
  return !keep || keep.has(part) || nested(it, part).some((k) => keep.has(k));
}
/* the part a view points at, when it is printed on the side that is up */
export function markOf(w: World, it: Item, size: Size, side: Side, mark: string | null, look: MarkLook): Mark {
  const part = mark == null ? undefined : parts(w, it, size)[side].find((x) => x === mark);
  return part === undefined ? NO_MARK : { at: 'part', part, side, look };
}
