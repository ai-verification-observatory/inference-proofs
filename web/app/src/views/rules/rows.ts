/* The rows of a part of Who runs it or of Autoresearch: its keyed rows of text, its paragraphs, lists and steps; and
   beside a row, the small cards of what it names. */
import { slug } from '../../app/addr';
import { assertNever } from '../../lib/assert';
import type { CardRef, Ctx, Markup, Text } from './markup';
import type { Item } from './sections';
import type { AboutRow, Block } from './source';
import { shown } from './text';

/* a text of the page, with the place a term it links opens under */
export type Para = Text & { slot: string };

/* a keyed row's head: its key (none on the first row of a part named as the part is) and the sources it cites */
export type RowHead = { label: string | null; src: ReadonlyArray<{ href: string; label: string }> };

export type Row =
  | {
      t: 'text';
      key: string;
      head: RowHead | null;
      p: Para | null;
      list: { names: boolean; items: Para[]; slot: string } | null;
      /* the dated corrections: a long list of them folds */
      log: boolean;
    }
  | { t: 'p'; key: string; p: Para }
  | { t: 'ul'; key: string; slot: string; items: Para[] }
  | { t: 'step'; key: string; n: string; name: string; p: Para };

/* a row and the small cards beside it */
export type Laid = { row: Row; on: CardRef[] };

export type Source = Pick<Item, 'id' | 'rows' | 'blocks' | 'bare'> & { where: 'about' | 'autoresearch' };

/* the small cards already beside a row of the item: a card is shown once an item */
export type Shown = Set<string>;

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
  src.rows.forEach((r: AboutRow, n) => {
    const key = `r${n}`;
    const names = r.id === 'partners';
    const c2: Ctx = names ? { ...ctx, auto: false } : ctx;
    const label = r.k && !(n === 0 && own.includes(slug(r.k))) ? shown(r.k) : null;
    const head: RowHead | null = label || r.src.length ? { label, src: r.src } : null;
    const on =
      names || src.bare ? [] : cardsOn(M.namedIn([r.h ?? '', ...(r.list ?? [])].filter((t) => !dated(t)).join(' ')));
    out.push({
      row: {
        t: 'text',
        key,
        head,
        p: r.h ? para(`${key}/p`, r.h, c2) : null,
        list: r.list
          ? { names, slot: `${at}${key}/ul`, items: r.list.map((li, j) => para(`${key}/li${j}`, li, c2)) }
          : null,
        log: r.id === 'corrections',
      },
      on,
    });
  });
  src.blocks.forEach((b: Block, n) => {
    const key = `b${n}`;
    switch (b.t) {
      case 'p': {
        const p = para(`${key}/p`, b.h, ctx);
        out.push({ row: { t: 'p', key, p }, on: src.where === 'autoresearch' ? [] : cardsOn(M.namedIn(b.h)) });
        break;
      }
      case 'ul':
        out.push({
          row: { t: 'ul', key, slot: `${at}${key}/ul`, items: b.items.map((li, j) => para(`${key}/li${j}`, li, ctx)) },
          on: [],
        });
        break;
      case 'cells':
        b.items.forEach((c, j) => {
          out.push({
            row: { t: 'step', key: `${key}/s${j}`, n: c.n, name: c.name, p: para(`${key}/s${j}`, c.h, ctx) },
            on: [],
          });
        });
        break;
      default:
        assertNever(b);
    }
  });
  return out;
}
