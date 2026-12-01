/* A model's page of figures, read from the board: serving one reply and its two sides to scale, the replies served at
   once, and the share of same tokens of its standard copies beside the provers run on it. */
import type { Board, BoardSystem } from '../../app/board';
import { copies } from '../../card';
import { val } from '../../card/model';
import type { Rung } from '../../data/ip';
import { params } from '../../lib/format';

/* 'a, b and c' */
const andList = (a: readonly (string | number)[]): string =>
  a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : String(a[0]);

export type Serving =
  /* no figure: the reason the board gives */
  | { kind: 'none'; cause: string }
  /* one reply's GPU time; its two sides when the board holds them (each null when missing), and their flex weights when
     both are there (to scale) */
  | { kind: 'one'; gpu: number; prompt: number | null; reply: number | null; scale: { a: string; b: string } | null };
export type FidRow = { key: string; name: string; pct: number; s: BoardSystem | null };
export type Tick = { v: number; at: 'start' | 'mid' | 'end'; left: string; text: string };
export type Figures = {
  meta: string;
  serving: Serving;
  ladder: { concurrency: number; rps: number; f: number; on: boolean }[];
  ladderOn: string;
  /* the share of same tokens: the scale starts at lo % (60 % or lower) */
  fid: { title: string; lo: number; rows: FidRow[]; ticks: Tick[]; none: string | null } | null;
};

export function figures(B: Board, r: Rung): Figures {
  const sv = r.serving;
  const g = val(sv.gpu_s);
  const pg = val(sv.prompt_gpu_s);
  const rg = val(sv.reply_gpu_s);
  const serving: Serving =
    g == null
      ? { kind: 'none', cause: sv.cause || 'not measured' }
      : {
          kind: 'one',
          gpu: g,
          prompt: pg,
          reply: rg,
          scale:
            pg != null && rg != null ? { a: `${(pg * 1e4).toFixed(0)} 1 0`, b: `${(rg * 1e4).toFixed(0)} 1 0` } : null,
        };
  const mx = sv.ladder.length ? Math.max(...sv.ladder.map((l) => l.replies_per_gpu_s)) : 1;
  const cps = copies(r);
  const provs = r.systems
    .map((s) => B.system(s.id))
    .filter((s): s is BoardSystem => s?.fidelity.percent != null)
    .map((s) => ({ key: `p-${s.id}`, name: s.name, pct: s.fidelity.percent ?? 0, s }));
  const rows = [...cps.map((c) => ({ key: `c-${c.name}`, name: c.name, pct: c.percent, s: null })), ...provs].sort(
    (a, b) => b.pct - a.pct,
  );
  const lo = rows.length ? Math.min(60, Math.floor(Math.min(...rows.map((x) => x.pct)) / 10) * 10) : 60;
  const ticks: Tick[] = [];
  for (let v = lo; v <= 100; v += 10) ticks.push({ v, at: 'mid', left: fidAt(lo, v), text: `${v} %` });
  const t0 = ticks[0];
  const tn = ticks[ticks.length - 1];
  if (t0) t0.at = 'start';
  if (tn && tn !== t0) tn.at = 'end';
  const nof = r.systems.filter((s) => s.fidelity.percent == null);
  let copiesSaid = '';
  if (cps.length)
    copiesSaid = `, beside ${cps.length > 1 ? 'copies' : 'a copy'} at ${andList(cps.map((c) => c.bits))} bits`;
  return {
    meta: `${r.publisher || ''}, ${params(r.parameters_total)} parameters${r.parameters_active && r.parameters_active !== r.parameters_total ? `, ${params(r.parameters_active)} active in a reply` : ''}`,
    serving,
    ladder: sv.ladder.map((l) => ({
      concurrency: l.concurrency,
      rps: l.replies_per_gpu_s,
      f: l.replies_per_gpu_s / mx,
      on: l.concurrency === sv.concurrency,
    })),
    ladderOn: `Replies per GPU-second${sv.gpus ? `, on ${sv.gpus} × ${sv.gpu_model}` : ''}`,
    fid: rows.length
      ? {
          title: `Same tokens as the original${copiesSaid}`,
          lo,
          rows,
          ticks,
          none: nof.length ? `Not measured: ${nof.map((s) => s.name).join(', ')}` : null,
        }
      : null,
  };
}
/* a share's place on the scale from lo % to 100 %, as a length across its track */
export const fidAt = (lo: number, v: number): string => `${(((v - lo) / (100 - lo)) * 100).toFixed(2)}%`;
