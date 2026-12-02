/* Cost, the words and figures around its drawings: what the section covers, one-time work and one more proved reply,
   the notes under the parts of a reply, time to check, proof size, in USD, and the lines one fold down that say from
   which reply the one-time work is a set share of the total and why the two sides have no figure. */

import { val } from '../../card/model';
import type { Figure } from '../../data/ip';
import { type Ctx, figureOf } from './ctx';
import { count, type Kind, nilWord, num, plain, plural, sig, span } from './figures';
import { fill } from './grading';

/* a line of In USD: its figure, or why there is none */
export type Usd = { name: string; n: string | null; nil: string };
const usd = (name: string, o: Figure | null | undefined, kind: Kind): Usd => {
  const v = val(o);
  return { name, n: v == null ? null : num(v, kind), nil: nilWord(o) };
};

/* a setup run every session loads, with its GPU time */
export type Setup = { key: string; record: string; h: string };

export type CostView = {
  /* what the section covers, between its two words of the glossary (the second only with a row) */
  covers: string;
  ours: boolean;
  setups: { words: string; list: Setup[] } | null;
  /* under served: why serving has no figure, else the page's note */
  servedSub: string;
  routes: string | null;
  partsNote: string | null;
  sidesNil: boolean;
  verifyNote: string | null;
  sizeNote: string | null;
  usd: Usd[];
  gpuHour: { name: string; n: string };
  summary: string;
};
export function costView(c: Ctx): CostView {
  const { s, row, d, ip, gpu } = c;
  const r = s.rungRef;
  const dc = d?.cost;
  const n = s.sessions.length;
  const bound = s.machine.gpus_bound?.[0];
  const tile = (k: string): string | null => dc?.tiles.find((x) => x.k === k)?.note || null;
  const setups = s.once.setups;
  const sp = row?.further_split;
  const sd = s.sides;
  return {
    covers: `${n ? ` · ${plural(n, 'session')}` : ''}${bound ? ` · ${bound} × ${gpu}` : ''}${row ? ' · ' : ''}`,
    ours: !!row,
    setups: setups.length
      ? {
          words: `including ${setups.length === 1 ? '1 reused setup run' : `${count(setups.length)} reused setup runs`} `,
          list: setups.map((u) => ({ key: u.setup_id, record: u.record, h: num(u.gpu_seconds, 'gpuh') })),
        }
      : null,
    servedSub: val(r.serving.gpu_s) == null ? r.serving.cause || '' : dc?.served_note || '',
    routes: dc?.routes
      ? 'Generating and proving inside this system costs the total multiple; serving elsewhere and proving afterwards costs only the proving share (not benchmarked here).'
      : null,
    partsNote:
      dc && sp && sp.source === 'adapter_phases' && sp.tolerance != null
        ? fill(dc.parts_note, { tolerance: plain(sp.tolerance * 100) })
        : null,
    sidesNil: !(sd && val(sd.prompt.proving_x) != null),
    verifyNote: tile('Verify time'),
    sizeNote: tile('Proof size'),
    usd: [
      usd('further reply', s.usd_per_reply, 'usd'),
      usd('baseline serving', r.serving.usd_per_reply, 'usd'),
      usd('one-time work', s.once.usd, 'usd1'),
    ],
    gpuHour: { name: `${gpu}, per GPU-h`, n: sig(ip.usd_per_gpu_hour) },
    summary: dc?.summary || 'Measurement details and hardware',
  };
}

/* one fold down, beside the records they rest on: from which reply the one-time work is a set share of the total, and
   why the two sides have no figure */
export type Plateau = { share: string; marks: string; record: string | null };
export type FoldLines = { plateau: Plateau | null; sidesWhy: string | null };
function sidesWhy(c: Ctx): string | null {
  const { s } = c;
  const sd = s.sides;
  if (sd && val(sd.prompt.proving_x) != null) return null;
  if (sd?.cause) return `not measured: ${sd.cause}`;
  if (val(s.proving_x) == null) {
    const cause = s.rungRef.serving.cause;
    return nilWord(s.proving_x) + (cause ? `: ${cause}` : '');
  }
  return 'not measured: the board holds neither figure for this prover';
}
export function foldLines(c: Ctx): FoldLines {
  const { s, view } = c;
  const marks = val(s.once.mark_replies);
  const plateau = view.constants?.plateau;
  return {
    plateau:
      marks != null && plateau != null
        ? {
            share: `at most ${plain(plateau * 100)} % of the total from `,
            marks: count(marks),
            record: figureOf(c, 'one_time_mark_replies')?.source ?? null,
          }
        : null,
    sidesWhy: sidesWhy(c),
  };
}

/* the fold of a prover the view holds no row for: what the card's record says of its runs */
export type Bare = { util: string | null; utilWords: string; mem: string | null; memWords: string; ran: string };
export function bareView(c: Ctx): Bare {
  const { s, gpu } = c;
  const gu = val(s.gpu_util_pct);
  const gm = val(s.gpu_memory_mib);
  const m = s.machine;
  return {
    util: gu == null ? null : num(gu, 'pct'),
    utilWords: `% · ${span(s.gpu_util_pct, 'pct')}`,
    mem: gm == null ? null : num(gm, 'gb'),
    memWords: `GB · ${span(s.gpu_memory_mib, 'gb')}`,
    ran: `${(m.provider ?? []).join(', ')}, ${m.gpus_bound?.[0]} × ${gpu}; verifier on ${(m.verifier_cpus ?? [])[0]} CPUs of an ${(m.cpu_model ?? [])[0]}`,
  };
}
