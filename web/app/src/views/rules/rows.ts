/* The rows of a part of Who runs it or of Autoresearch: its keyed rows of text, its paragraphs, lists, notes and
   steps; and beside a row, the small cards of what it names. */
import { slug } from '../../app/addr';
import type { Block, RuleRow } from '../../data/rules';
import type { CardRef, Ctx, Markup, Target, Text } from './markup';
import type { Item } from './sections';
import { shown } from './text';

/* a text of the page, with the place a term it links opens under */
export type Para = Text & { slot: string };

export type RowHead = {
  label: { t: 'grade'; name: string } | { t: 'k'; text: string; link: Exclude<Target, { t: 'none' }> | null } | null;
  src: Array<{ href: string; label: string }>;
};

export type Row =
  | {
      t: 'text';
      key: string;
      grade: boolean;
      head: RowHead | null;
      p: Para | null;
      list: { names: boolean; items: Para[]; slot: string } | null;
    }
  | { t: 'p'; key: string; p: Para }
  | { t: 'ul'; key: string; slot: string; items: Para[] }
  | { t: 'note'; key: string; title: string; ps: Para[] }
  | { t: 'step'; key: string; n: string; name: string; p: Para };

/* a row and the small cards beside it */
export type Laid = { row: Row; on: CardRef[] };

export type Source = Pick<Item, 'id' | 'rows' | 'blocks' | 'bare'> & { where: 'about' | 'autoresearch' };

/* the small cards already beside a row of the item: a card is shown once an item */
export type Shown = Set<string>;

const KEY_NAME: Readonly<Record<string, string>> = {
  further: 'further reply',
  question: 'What is graded',
  Question: 'What is graded',
};
const dated = (t: string): boolean => /^\s*\d{4}-\d{2}-\d{2}\b/.test(t.replace(/<[^>]+>/g, ''));

export type RowsDeps = { M: Markup };

export function rowsOf(src: Source, ctx: Ctx, cards: Shown, d: RowsDeps): Laid[] {
  const { M } = d;
  const own = [src.id];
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
    const names = r.id === 'partners';
    const c2: Ctx = names ? { ...ctx, auto: false } : ctx;
    const k = KEY_NAME[r.k ?? ''] || r.k || '';
    let label: RowHead['label'] = null;
    if (r.grade) label = { t: 'grade', name: r.grade };
    else if (r.k && !(n === 0 && own.includes(slug(r.k)))) {
      const to = r.klink ? M.target(r.klink.t, r.klink.to ?? '') : null;
      label = { t: 'k', text: shown(k), link: to && to.t !== 'none' ? to : null };
    }
    const srcs = (r.src ?? []).map((x) => ({ href: x.href, label: x.label }));
    const head: RowHead | null = label || srcs.length ? { label, src: srcs } : null;
    const on =
      names || src.bare ? [] : cardsOn(M.namedIn([r.h ?? '', ...(r.list ?? [])].filter((t) => !dated(t)).join(' ')));
    out.push({
      row: {
        t: 'text',
        key,
        grade: !!r.grade,
        head,
        p: r.h ? para(`${key}/p`, r.h, c2) : null,
        list: r.list
          ? { names, slot: `${at}${key}/ul`, items: r.list.map((li, j) => para(`${key}/li${j}`, li, c2)) }
          : null,
      },
      on,
    });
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
      default:
        break;
    }
  });
  return out;
}
