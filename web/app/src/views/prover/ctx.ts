/* What a prover's page reads, gathered once for a prover: its card's record on the board, its full row and its model's
   in the view, its page's own sentences, and the GPU it ran on. Every section's model takes this. */
import type { Board, BoardSystem } from '../../app/board';
import type { IP } from '../../data/ip';
import type { PageWords, ProverWords } from '../../data/prover';
import type { View } from '../../data/view';

export type VRung = View['rungs'][number];
export type VRow = VRung['rows'][number];
export type VGlyph = VRow['glyph'][number];
export type VSystem = View['systems'][string];

export type Ctx = {
  s: BoardSystem;
  b: Board;
  ip: IP;
  view: View;
  /* the page's own sentences, or null */
  d: PageWords | null;
  /* the prover's full row and its model's, or null when the view holds none */
  row: VRow | null;
  vr: VRung | null;
  sys: VSystem | null;
  /* the GPU it ran on, as the page names it: 'H200' */
  gpu: string;
};

export function gpuOf(s: BoardSystem): string {
  return s.machine.gpu_model?.[0] || (s.rungRef.serving.gpu_model || 'GPU').replace(/^NVIDIA /, '');
}

export function ctxOf(b: Board, view: View, words: ProverWords, s: BoardSystem): Ctx {
  const vr = view.rungs.find((r) => r.id === s.rung) ?? null;
  return {
    s,
    b,
    ip: b.ip,
    view,
    d: words[s.id] ?? null,
    row: vr?.rows.find((x) => x.system === s.id) ?? null,
    vr,
    sys: view.systems[s.id] ?? null,
    gpu: gpuOf(s),
  };
}

/* a figure of the prover's row in the view, by its key in the record, or null */
export const figureOf = (c: Ctx, key: string): NonNullable<VRow['figures']>[string] | null =>
  c.row?.figures?.[key] ?? null;

/* the provers a page steps through with the arrows: the others on the same model, in the board's order */
export function stepTo(b: Board, s: BoardSystem, d: number): BoardSystem {
  const list = s.rungRef.systems;
  const i = list.findIndex((x) => x.id === s.id);
  const n = list[(i + d + list.length) % list.length];
  return (n && b.system(n.id)) ?? s;
}
