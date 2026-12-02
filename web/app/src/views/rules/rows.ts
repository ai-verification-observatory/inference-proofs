/* The rows of a rule's body, of a part of Who runs it, of an article (How we compare, Autoresearch): its keyed rows of
   text, its table, its paragraphs, lists, notes and steps, the figures it draws from the board; and beside a row, the
   small cards of what it names. */
import { slug } from '../../app/addr';
import type { IP } from '../../data/ip';
import type { Block, RuleRow } from '../../data/rules';
import type { BoardFigVM, ServingFigVM } from './figs';
import type { CardRef, Ctx, Markup, Target, Text } from './markup';
import type { Item, SecId } from './sections';
import { shown } from './text';

/* a text of the page, with the place a term it links opens under */
export type Para = Text & { slot: string };

/* a prover at the grade a row names: a tick of its model's ink */
export type Tick = { id: string; ink: string };

export type RowHead =
  | { t: 'sys'; name: string }
  | {
      t: 'kl';
      label: { t: 'grade'; name: string } | { t: 'k'; text: string; link: Target | null } | null;
      src: Array<{ href: string; label: string }>;
    };

export type Row =
  | {
      t: 'text';
      key: string;
      grade: boolean;
      sys: boolean;
      /* the inks of the provers that stand at the grade the row names */
      ticks: Tick[];
      head: RowHead | null;
      p: Para | null;
      list: { names: boolean; items: Para[]; slot: string } | null;
    }
  | { t: 'table'; key: string; head: string[]; rows: Array<{ key: string; cells: Para[] }> }
  | { t: 'p'; key: string; p: Para }
  | { t: 'ul'; key: string; slot: string; items: Para[] }
  | { t: 'note'; key: string; title: string; ps: Para[] }
  | { t: 'step'; key: string; n: string; name: string; p: Para }
  | { t: 'board'; key: string; vm: BoardFigVM }
  | { t: 'serving'; key: string; vm: ServingFigVM };

/* a row and the small cards beside it */
export type Laid = { row: Row; on: CardRef[] };

export type Source = Pick<Item, 'id' | 'rows' | 'blocks' | 'table' | 'ruled' | 'also' | 'bare'> & {
  where: SecId | 'autoresearch';
  stand: boolean;
};

/* the small cards already beside a row of the item: a card is shown once an item */
export type Shown = Set<string>;

const KEY_NAME: Readonly<Record<string, string>> = {
  further: 'further reply',
  question: 'What is graded',
  Question: 'What is graded',
};
const dated = (t: string): boolean => /^\s*\d{4}-\d{2}-\d{2}\b/.test(t.replace(/<[^>]+>/g, ''));

export type RowsDeps = {
  IP: IP;
  M: Markup;
  /* the inks of the provers that stand at a grade of the rule */
  ticks(grade: string): Tick[];
  board(): BoardFigVM;
  serving(): ServingFigVM;
};

export function rowsOf(src: Source, ctx: Ctx, cards: Shown, d: RowsDeps): Laid[] {
  const { M } = d;
  const own = [src.id, ...src.also];
  const at = `${src.id}/`;
  const para = (slot: string, h: string, c: Ctx): Para => ({ ...M.rich(h, c), slot: at + slot });
  const cardsOn = (list: CardRef[]): CardRef[] => {
    const l = list.filter((x) => !cards.has(x.kind + x.id));
    for (const x of l) cards.add(x.kind + x.id);
    return l;
  };
  const out: Laid[] = [];
  src.rows.forEach((r: RuleRow, n) => {
    const key = `r${n}`;
    const sys = src.ruled.t === 'reason' && r.k ? d.IP.not_run.find((x) => x.name === r.k) : undefined;
    const names = r.id === 'partners';
    const c2: Ctx = sys || names ? { ...ctx, auto: false } : ctx;
    const k = KEY_NAME[r.k ?? ''] || r.k || '';
    let label: Extract<RowHead, { t: 'kl' }>['label'] = null;
    if (r.grade) label = { t: 'grade', name: r.grade };
    else if (r.k && !(n === 0 && own.includes(slug(r.k))))
      label = { t: 'k', text: shown(k), link: r.klink ? M.target(r.klink.t, r.klink.to ?? '') : null };
    const srcs = (r.src ?? []).map((x) => ({ href: x.href, label: x.label }));
    let head: RowHead | null = null;
    if (sys) head = { t: 'sys', name: r.k ?? '' };
    else if (label || srcs.length) head = { t: 'kl', label, src: srcs };
    const ticks = r.grade && src.ruled.t === 'criterion' ? d.ticks(r.grade) : [];
    let on: CardRef[] = [];
    if (sys) on = cardsOn([{ kind: 'notrun', id: sys.id }]);
    else if (!src.stand && !names && !src.bare)
      on = cardsOn(M.namedIn([r.h ?? '', ...(r.list ?? [])].filter((t) => !dated(t)).join(' ')));
    out.push({
      row: {
        t: 'text',
        key,
        grade: !!r.grade,
        sys: !!sys,
        ticks,
        head,
        p: r.h ? para(`${key}/p`, r.h, c2) : null,
        list: r.list
          ? { names, slot: `${at}${key}/ul`, items: r.list.map((li, j) => para(`${key}/li${j}`, li, c2)) }
          : null,
      },
      on,
    });
  });
  if (src.table)
    out.push({
      row: {
        t: 'table',
        key: 'table',
        head: src.table.head,
        rows: src.table.rows.map((tr, i) => ({
          key: `tr${i}`,
          cells: tr.map((td, j) => para(`table/${i}/${j}`, td, ctx)),
        })),
      },
      on: [],
    });
  src.blocks.forEach((b: Block, n) => {
    const key = `b${n}`;
    const items = b.items ?? [];
    switch (b.t) {
      case 'p': {
        const h = typeof b.h === 'string' ? b.h : '';
        const p = para(`${key}/p`, h, ctx);
        out.push({ row: { t: 'p', key, p }, on: src.where === 'autoresearch' ? [] : cardsOn(M.namedIn(h)) });
        break;
      }
      case 'ul':
        out.push({
          row: {
            t: 'ul',
            key,
            slot: `${at}${key}/ul`,
            items: items.map((li, j) => para(`${key}/li${j}`, typeof li === 'string' ? li : '', ctx)),
          },
          on: [],
        });
        break;
      case 'note':
        out.push({
          row: {
            t: 'note',
            key,
            title: b.title ?? '',
            ps: (Array.isArray(b.h) ? b.h : []).map((p, j) => para(`${key}/p${j}`, p, ctx)),
          },
          on: [],
        });
        break;
      case 'cells':
        items.forEach((c, j) => {
          if (typeof c !== 'string')
            out.push({
              row: { t: 'step', key: `${key}/s${j}`, n: c.n, name: c.name, p: para(`${key}/s${j}`, c.h, ctx) },
              on: [],
            });
        });
        break;
      case 'fig':
        if (b.id === 'mea-rows') out.push({ row: { t: 'board', key, vm: d.board() }, on: [] });
        else if (b.id === 'mea-baselines') out.push({ row: { t: 'serving', key, vm: d.serving() }, on: [] });
        break;
      default:
        break;
    }
  });
  return out;
}
