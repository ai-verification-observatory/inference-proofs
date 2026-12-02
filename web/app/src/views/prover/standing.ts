/* The head of a prover's page: the standing as the title, the card's own figure restated with what the card does not
   print (its n, its range, the replies a proof covers), the other multiple one size down, then the facts. */
import type { BoardSystem } from '../../app/board';
import { val } from '../../card/model';
import type { Figure, Rung } from '../../data/ip';
import { params as paramsWords } from '../../lib/format';
import type { Ctx, VRow } from './ctx';
import { num, plural, short, sig, span } from './figures';

/* one shape for every prover: how many of our checks passed, then how many did not and why */
export function standingWords(s: Pick<BoardSystem, 'checks'>): string {
  const n = s.checks.length;
  const held = s.checks.filter((c) => c.state === 'held').length;
  const failed = s.checks.filter((c) => c.state === 'failed').length;
  const open = s.checks.filter((c) => c.state !== 'held' && c.state !== 'failed');
  const why = open.every((c) => c.cause === 'not run') ? 'not run yet' : 'not decided';
  const rest = [failed ? `${failed} failed` : '', open.length ? `${open.length} ${why}` : ''].filter(Boolean);
  return `${held} of our ${n} checks passed${rest.length ? `, ${rest.join(', ')}` : ''}`;
}
export function modelWords(r: Pick<Rung, 'publisher' | 'parameters_total' | 'parameters_active'>): string {
  const t = r.parameters_total;
  const a = r.parameters_active;
  const kind =
    a && a !== t ? `Mixture of experts, ${paramsWords(t)} total, ${paramsWords(a)} active` : `Dense, ${paramsWords(t)}`;
  return `${r.publisher} · ${kind}`;
}

/* a position counts among the provers that have one; a prover that passed and is not ranked says so */
export type Rank = { kind: 'place'; position: number; of: string } | { kind: 'none'; words: string } | null;
export function rankOf(s: BoardSystem, row: VRow | null): Rank {
  const list = s.rungRef.systems;
  const placed = list.filter((x) => x.position != null).length;
  const all = list.filter((x) => x.passed).length;
  if (s.position != null && placed < 2) return null;
  if (s.position != null)
    return { kind: 'place', position: s.position, of: `of ${placed} ${placed === all ? 'passed' : 'ranked'}` };
  if (s.passed)
    return { kind: 'none', words: `Passed, not ranked${row?.unranked_reason ? `: ${row.unranked_reason}` : ''}` };
  return null;
}

/* a name with a hyphen stays whole on its line: the name in parts, each one whole or not, keyed by where it starts */
export type NamePart = { at: number; text: string; whole: boolean };
export function nameParts(name: string): NamePart[] {
  const out: NamePart[] = [];
  let at = 0;
  name.split(/(\S+-\S+)/).forEach((text, i) => {
    if (text) out.push({ at, text, whole: i % 2 === 1 });
    at += text.length;
  });
  return out;
}

/* a multiple of the head: its figure (null when the board holds none, with the record that says why) and its words */
export type Claim = { o: Figure | null; n: string | null; span: string };
const claimOf = (o: Figure | null): Claim => {
  const v = val(o);
  return { o, n: v == null ? null : sig(v), span: span(o, 'x') };
};

export type HeadView = {
  standing: string;
  rank: Rank;
  /* proving one reply against serving it, the card's own figure */
  lead: Claim;
  /* writing a reply this prover's way then proving it, against serving it */
  total: Claim;
  /* why serving has no figure, under each multiple */
  cause: string | null;
  per: string;
  /* the parts of the total, in GPU-s */
  sum: string | null;
  rate: string | null;
};
export function headView(c: Ctx): HeadView {
  const { s, gpu } = c;
  const r = s.rungRef;
  const served = val(r.serving.gpu_s);
  const gen = val(s.generation_gpu_s);
  const prov = val(s.proving_gpu_s);
  const tps = val(s.tokens_per_gpu_s);
  const parts =
    gen != null && prov != null && served != null
      ? `${num(gen, 'gpus')} GPU-s writing + ${num(prov, 'gpus')} GPU-s proving, over ${num(served, 'gpus')} GPU-s serving`
      : null;
  return {
    standing: standingWords(s),
    rank: rankOf(s, c.row),
    lead: claimOf(s.proving_x),
    total: claimOf(s.total_x),
    cause: served == null ? r.serving.cause : null,
    per: `${plural(s.replies_per_proof ?? 0, 'reply', 'replies')} per proof`,
    sum: val(s.total_x) == null ? null : parts,
    rate: tps == null ? null : `${sig(tps)} proved tokens/s per ${gpu}`,
  };
}

/* the facts under the head, each with the part of the card it is */
export type Pin = NonNullable<NonNullable<Ctx['sys']>['pin']>;
export type Fact =
  | { k: 'Model'; part: 'model'; rung: string; name: NamePart[]; words: string }
  | { k: 'Source'; part: 'imprint'; source: { href: string; text: string; at: string } | null }
  | { k: 'Paper'; href: string }
  | { k: 'Scope'; words: string }
  | { k: 'Version'; part: 'pin'; pin: Pin; upstream: string };
export function factsOf(c: Ctx): Fact[] {
  const { s, ip, sys } = c;
  const r = s.rungRef;
  const n = s.sessions.length;
  const pin = sys?.pin ?? null;
  const facts: Fact[] = [
    { k: 'Model', part: 'model', rung: r.id, name: nameParts(r.model), words: modelWords(r) },
    {
      k: 'Source',
      part: 'imprint',
      source: s.repo
        ? {
            href: pin ? String(pin.url) : `https://github.com/${s.repo}/tree/${s.commit}`,
            text: s.repo + (pin ? ` #${pin.pull}` : ''),
            at: `at commit ${short(s.commit)}`,
          }
        : null,
    },
  ];
  if (sys?.paper) facts.push({ k: 'Paper', href: sys.paper });
  facts.push({
    k: 'Scope',
    words: `${n ? `${plural(n, 'session')} · ` : ''}${ip.request.prompt_tokens} prompt tokens, ${ip.request.output_tokens} reply tokens, ${ip.request.decoding}`,
  });
  if (pin)
    facts.push({
      k: 'Version',
      part: 'pin',
      pin,
      upstream: `upstream ${short(pin.upstream_commit)}: ${pin.upstream_outcome} (`,
    });
  return facts;
}

/* the name strip that rides over the rail under 1180 px: the prover, its model in its first three words, its figure */
export function stripOf(c: Ctx): { model: string; x: string | null } {
  const px = val(c.s.proving_x);
  return { model: c.s.rungRef.model.split(' ').slice(0, 3).join(' '), x: px == null ? null : sig(px) };
}
