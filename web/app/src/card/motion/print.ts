/* What the print of a card does when it changes: another record on the same card changes its ink through the old one
   and brings up the words that changed; a part printed again (the `show` prop) is wiped in. */
import { type RefObject, useLayoutEffect, useRef } from 'react';
import { arrive, FADE, release, spring, wipe } from '../../app/spring';
import { reduced } from '../../lib/media';

/* the words of the parts that change in words when the record changes (data-k), by side */
export type Words = ReadonlyMap<string, string>;
function wordsOf(el: HTMLElement): Words {
  const m = new Map<string, string>();
  for (const n of el.querySelectorAll<HTMLElement>('[data-k]'))
    m.set(`${n.closest('.ipc-back') ? 'b' : 'f'}:${n.getAttribute('data-k')}`, n.textContent);
  return m;
}
/* the ink changes through the old one (--m, mixed in sRGB) */
function inkFrom(el: HTMLElement, from: string, to: string): void {
  release(el, 'ink');
  spring(el, 'ink', {
    from: { p: 0 },
    to: { p: 1 },
    feel: FADE,
    write: ({ p = 1 }) => {
      el.style.setProperty('--m', `color-mix(in srgb, ${from}, ${to} ${(p * 100).toFixed(2)}%)`);
    },
    end: () => {
      el.style.removeProperty('--m');
      if (!el.getAttribute('style')) el.removeAttribute('style');
    },
  });
}

/* Another record on the same card (the same kind, a full card): its ink changes through the old one, and the words
   that change come up. `record` is the record printed, of `kind`; `ink` its model's ink, null for none. */
export function useRecordChange(
  ref: RefObject<HTMLElement | null>,
  kind: string,
  record: object,
  ink: string | null,
  full: boolean,
): void {
  const last = useRef<{ kind: string; record: object; ink: string | null; words: Words } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const was = last.current;
    last.current = { kind, record, ink, words: full ? wordsOf(el) : new Map() };
    if (!was || was.record === record || was.kind !== kind || !full || reduced()) return;
    if (was.ink && ink && was.ink !== ink) inkFrom(el, was.ink, ink);
    for (const n of el.querySelectorAll<HTMLElement>('[data-k]')) {
      const k = `${n.closest('.ipc-back') ? 'b' : 'f'}:${n.getAttribute('data-k')}`;
      if (was.words.get(k) !== n.textContent) arrive(n, { o: 0, y: 0.3 }, { feel: FADE, unit: 'em' });
    }
  }, [ref, kind, record, ink, full]);
}

/* a part that comes to be printed is wiped in, at full opacity */
export function useWipeIn(ref: RefObject<HTMLElement | null>, printed: boolean): void {
  const was = useRef(printed);
  useLayoutEffect(() => {
    const from = was.current;
    was.current = printed;
    const el = ref.current;
    if (!el || from || !printed) return;
    wipe(el, { opaque: true });
    /* unprinted again, or taken off the card: the wipe stops */
    return () => {
      release(el, 'wipe');
    };
  }, [ref, printed]);
}

/* the element of a part of the print on the side that is up, or on either side */
export function partEl(card: HTMLElement, name: string, up: 'front' | 'back', anySide: boolean): HTMLElement | null {
  const sel = `[data-part="${CSS.escape(name)}"]`;
  const face = card.querySelector(up === 'back' ? '.ipc-back' : '.ipc-front');
  return face?.querySelector<HTMLElement>(sel) ?? (anySide ? card.querySelector<HTMLElement>(sel) : null);
}
