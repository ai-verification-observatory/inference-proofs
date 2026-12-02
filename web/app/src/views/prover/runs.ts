/* Sessions: one row a counted session (its slot, its run and the run's files, its one-time work and its GPU time per
   reply), why a figure is missing said once under the table, and the runs not counted. */
import type { Ctx } from './ctx';
import { count, num, plural, sig } from './figures';
import { runName } from './names';

/* a column of GPU time per reply: its name, its word of the glossary */
export type Col = { name: string; term: string };
export type Cell = { col: string; n: string | null };
export type SessionRow = {
  key: string;
  slot: number | null;
  run: string;
  /* the run's record, manifest and log, when the board holds the release's results */
  files: { record: string; manifest: string; log: string } | null;
  once: string;
  cells: Cell[];
};
export type SessionsView =
  | { kind: 'none' }
  | {
      kind: 'list';
      counted: string;
      setups: { words: string; list: { key: string; record: string; h: string }[] } | null;
      cols: Col[];
      rows: SessionRow[];
      groups: string | null;
      why: string | null;
      kept: { words: string; runs: { key: string; what: string; run: string; cause: string }[] } | null;
    };

const KEPT = ['incomplete', 'replaced', 'ineligible'] as const;
const slots = (sl: readonly (number | null | undefined)[]): string =>
  sl.length > 1 ? `${sl.slice(0, -1).join(', ')} and ${sl[sl.length - 1]}` : String(sl[0]);

export function sessionsView(c: Ctx): SessionsView {
  const { s, row, view } = c;
  const list = s.sessions;
  if (!list.length) return { kind: 'none' };
  const vs = row?.sessions ?? [];
  type Get = (x: (typeof list)[number], i: number) => string | null;
  const cols: (Col & { get: Get })[] = [
    {
      name: 'Further reply',
      term: 'further reply',
      get: (x) => (x.further_reply_gpu_s == null ? '' : sig(x.further_reply_gpu_s)),
    },
    { name: 'Generation', term: 'generation', get: (x) => (x.generation_gpu_s == null ? '' : sig(x.generation_gpu_s)) },
  ];
  if (list.some((x) => x.session_gpu_s_per_reply != null))
    cols.push({
      name: 'Whole session',
      term: 'whole session',
      get: (x) => (x.session_gpu_s_per_reply == null ? null : sig(x.session_gpu_s_per_reply)),
    });
  if (vs.length)
    cols.push({
      name: 'Steady state',
      term: 'steady state',
      get: (_x, i) => {
        const v = vs[i];
        return v?.steady && v.m != null ? sig(v.m) : null;
      },
    });
  const base = row ? `results/${view.release?.id}/${s.id}/` : null;
  /* a figure the board does not hold for a slot is "none" in its cell; why is said once, under the table */
  const why = new Map<string, (number | null | undefined)[]>();
  for (const v of vs)
    if (!(v.steady && v.m != null)) {
      const k = v.cause || 'not recorded';
      why.set(k, [...(why.get(k) ?? []), v.slot]);
    }
  const whyLine = [...why]
    .map(([k, sl]) => `Steady state: none for ${sl.length === 1 ? 'slot' : 'slots'} ${slots(sl)}, ${k}`)
    .join(' · ');
  const setups = s.once.setups;
  const first = list[0];
  return {
    kind: 'list',
    counted: `${count(list.length)} counted`,
    setups: setups.length
      ? {
          words: ` · ${setups.length === 1 ? '1 reused setup run' : `${count(setups.length)} reused setup runs`} `,
          list: setups.map((u) => ({ key: u.setup_id, record: u.record, h: num(u.gpu_seconds, 'gpuh') })),
        }
      : null,
    cols: cols.map(({ name, term }) => ({ name, term })),
    rows: list.map((x, i) => {
      const run = runName(String(x.run_id));
      return {
        key: `${x.slot}:${x.run_id}`,
        slot: x.slot,
        run,
        files: base
          ? {
              record: `${base}${x.run_id}/run.json`,
              manifest: `${base}${x.run_id}/manifest.json`,
              log: `${base}${x.run_id}/logs/harness.jsonl`,
            }
          : null,
        once: x.one_time_gpu_s == null ? '' : num(x.one_time_gpu_s, 'gpuh'),
        cells: cols.map((col) => ({ col: col.name, n: col.get(x, i) })),
      };
    }),
    groups: first?.proof_groups ? `${plural(first.proof_groups.length, 'release group')} in each session` : null,
    why: whyLine || null,
    kept: (() => {
      if (!row) return null;
      const runs = KEPT.flatMap((k) =>
        (row[k] ?? []).map((x) => ({
          key: `${k}:${x.run_id || x.id || ''}`,
          what: k,
          run: ` ${x.run_id || x.id || ''} `,
          cause: x.cause || x.reason || '',
        })),
      );
      if (!runs.length) return null;
      return {
        words: `not counted: ${KEPT.filter((k) => (row[k] ?? []).length > 0)
          .map((k) => `${(row[k] ?? []).length} ${k}`)
          .join(' · ')}`,
        runs,
      };
    })(),
  };
}
