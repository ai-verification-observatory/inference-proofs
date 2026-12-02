/* The card's lab: draws one card alone, as the server draws it (renderToString), then hydrates it, as a page of the site
   is. e2e/card.spec.ts drives it through window.lab; by hand: index.html?kind=prover&id=flashprove&size=hand&side=back
   (&w=256 sets --card-w, as a view does). */
import '../styles/app.css';
import { type ReactElement, StrictMode, useLayoutEffect } from 'react';
import { flushSync } from 'react-dom';
import { hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { board } from '../app/board';
import { warm } from '../app/spring';
import { words } from '../app/words';
import { Card, type CardProps, CardWorld, type Item, type Side, type Size, world } from '../card';
import { isSmall } from '../card/model';
import { IP } from '../data/ip';
import { Note } from '../data/note';
import { View } from '../data/view';
import { fonts } from '../lib/fonts';

export type LabCard = {
  kind: Item['kind'];
  id?: string;
  size: Size;
  side: Side;
  w?: number;
  mark?: string | null;
  show?: string[] | null;
};
export type Lab = {
  /* draws the card into host; resolves once hydrated, with the style attributes of the server's markup and the
     errors hydration reported */
  render(host: HTMLElement, c: LabCard): Promise<{ styles: number; errors: string[] }>;
  /* the card drawn last, turned to a side (the view changes its side prop) */
  turn(side: Side): void;
  /* the card drawn last, with other props, as a view gives them: another record (id), a mark, the parts shown */
  set(c: Partial<Pick<LabCard, 'id' | 'side' | 'size' | 'mark' | 'show'>>): void;
  /* the parts the card drawn last told, in order (onPart) */
  told: (string | null)[];
};
declare global {
  interface Window {
    lab?: Lab;
  }
}

async function json(name: string): Promise<unknown> {
  const r = await fetch(`data/${name}.json`);
  if (!r.ok) throw new Error(`data/${name}.json: ${r.status}`);
  return r.json();
}

const [ip, view, note] = await Promise.all([json('ip'), json('view'), json('note')]);
const B = board(IP.parse(ip));
const W = world({ ip: B.ip, view: View.parse(view), note: Note.parse(note), words });

function item(c: LabCard): Item {
  switch (c.kind) {
    case 'prover': {
      const s = B.system(c.id ?? '');
      if (!s) throw new Error(`no prover ${c.id}`);
      return { kind: 'prover', data: s };
    }
    case 'model': {
      const r = B.rung(c.id ?? '');
      if (!r) throw new Error(`no model ${c.id}`);
      return { kind: 'model', data: r };
    }
    case 'notrun': {
      const n = B.notRun.find((x) => x.id === c.id);
      if (!n) throw new Error(`no system not run ${c.id}`);
      return { kind: 'notrun', data: n };
    }
    default:
      return { kind: 'pile', data: { count: B.notRun.length, label: 'systems not run' } };
  }
}

let root: Root | null = null;
let last: { it: Item; c: LabCard } | null = null;
/* renders nothing: tells when the tree above it has been hydrated */
let onReady = (): void => {};
function Ready() {
  useLayoutEffect(() => onReady(), []);
  return null;
}
const told: (string | null)[] = [];
/* the card a description names: a small card and a pile have one face, and nothing shown or marked on it */
function propsOf(it: Item, c: LabCard): CardProps {
  if (isSmall(c.size)) return { ...it, size: c.size };
  if (it.kind === 'pile') return { ...it, size: c.size };
  const onPart = (p: string | null): void => {
    told.push(p);
  };
  return { ...it, size: c.size, side: c.side, mark: c.mark ?? null, show: c.show ?? null, onPart };
}
const el = (it: Item, c: LabCard): ReactElement => (
  <StrictMode>
    <CardWorld value={W}>
      <Card {...propsOf(it, c)} />
    </CardWorld>
    <Ready />
  </StrictMode>
);

const lab: Lab = {
  async render(host, c) {
    root?.unmount();
    root = null;
    host.replaceChildren();
    if (c.w) host.style.setProperty('--card-w', `${c.w}px`);
    else host.style.removeProperty('--card-w');
    const it = item(c);
    last = { it, c };
    told.length = 0;
    host.innerHTML = renderToString(el(it, c));
    const styles = host.querySelectorAll('[style]').length;
    const errors: string[] = [];
    const ready = new Promise<void>((resolve) => {
      onReady = resolve;
    });
    root = hydrateRoot(host, el(it, c), { onRecoverableError: (e) => errors.push(String(e)) });
    /* the engine of the moves is in before a test moves the card, as it is on a page once loaded */
    await Promise.all([ready, fonts(), warm()]);
    return { styles, errors };
  },
  turn(side) {
    lab.set({ side });
  },
  set(o) {
    if (!root || !last) return;
    const c = { ...last.c, ...o };
    const it = o.id === undefined ? last.it : item(c);
    last = { it, c };
    const r = root;
    flushSync(() => r.render(el(it, c)));
  },
  told,
};
window.lab = lab;

/* by hand: the card of the address */
const q = new URLSearchParams(location.search);
const kind = q.get('kind');
if (kind === 'prover' || kind === 'model' || kind === 'notrun' || kind === 'pile') {
  const host = document.createElement('div');
  host.className = 'lab-host';
  document.body.append(host);
  const size = q.get('size');
  const w = Number(q.get('w'));
  void lab.render(host, {
    kind,
    id: q.get('id') ?? '',
    size: size === 'hand' || size === 'mini' || size === 'plate' ? size : 'table',
    side: q.get('side') === 'back' ? 'back' : 'front',
    ...(w ? { w } : {}),
  });
}
