/* The board as every view reads it (App.board of the old app): the models, largest first as stored, each system
   knowing its model. Read from data/ip.json once; never typed. */
import type { IP, NotRun, Rung, System } from '../data/ip';

export type BoardSystem = System & { rungRef: Rung };
export type Board = {
  ip: IP;
  rungs: Rung[];
  systems: BoardSystem[];
  notRun: NotRun[];
  system(id: string): BoardSystem | null;
  rung(id: string): Rung | null;
};

export function board(ip: IP): Board {
  const systems = ip.rungs.flatMap((r) => r.systems.map((s) => ({ ...s, rungRef: r })));
  return {
    ip,
    rungs: ip.rungs,
    systems,
    notRun: ip.not_run,
    system: (id) => systems.find((s) => s.id === id) ?? null,
    rung: (id) => ip.rungs.find((r) => r.id === id) ?? null,
  };
}
