/* The figures an article of the rules draws from the board: each model's provers with their two multiples (at most
   four a model, then how many more), and each model's serving baseline. */
import { href } from '../../app/addr';
import type { Board } from '../../app/board';
import { shortModel } from '../../card/model';
import type { Figure } from '../../data/ip';
import { fmt as F } from '../../lib/format';

export type BoardRow =
  | {
      t: 'prover';
      id: string;
      name: string;
      href: string;
      passed: boolean;
      standing: string;
      total: string | null;
      proving: string | null;
    }
  | { t: 'none' }
  | { t: 'more'; n: number };
export type BoardFigVM = {
  release: string;
  heads: Array<{ name: string; href: string }>;
  rungs: Array<{ id: string; ink: string; model: string; href: string; rows: BoardRow[] }>;
};
export type ServingFigVM = {
  release: string;
  rungs: Array<{ id: string; ink: string; model: string; href: string; what: string; fig: string | null }>;
};

/* the provers a model shows in the figure */
const CAP = 4;
const text = (o: Figure | number | null, f: (v: number) => string): string | null => {
  const v = o == null || typeof o === 'number' ? o : o.v;
  return v == null ? null : f(v);
};

export function boardFig(B: Board, ink: (rungId: string) => string, tag?: string | null): BoardFigVM {
  return {
    release: tag ? tag : `release ${B.ip.release.id}`,
    heads: [
      { name: 'Cost vs serving', href: href(['rules', 'figures', 'multiple']) },
      { name: 'Proving vs serving', href: href(['rules', 'figures', 'proving']) },
    ],
    rungs: B.rungs.map((r) => {
      const list = r.systems.slice(0, CAP);
      const more = r.systems.length - list.length;
      const rows: BoardRow[] = list.map((s) => ({
        t: 'prover',
        id: s.id,
        name: s.name,
        href: href(['p', s.id]),
        passed: s.passed,
        standing: s.standing,
        total: text(s.total_x, F.x),
        proving: text(s.proving_x, F.x),
      }));
      if (!list.length) rows.push({ t: 'none' });
      if (more > 0) rows.push({ t: 'more', n: more });
      return { id: r.id, ink: ink(r.id), model: shortModel(r.model), href: href(['m', r.id]), rows };
    }),
  };
}

export function servingFig(B: Board, ink: (rungId: string) => string, tag?: string | null): ServingFigVM {
  return {
    release: tag ? tag : `release ${B.ip.release.id}`,
    rungs: B.rungs.map((r) => {
      const sv = r.serving;
      const fig = text(sv.gpu_s, F.gpus);
      return {
        id: r.id,
        ink: ink(r.id),
        model: shortModel(r.model),
        href: href(['m', r.id]),
        what: fig ? `${sv.gpus} × ${sv.gpu_model}, ${sv.concurrency} concurrent requests` : sv.cause || 'not measured',
        fig,
      };
    }),
  };
}
