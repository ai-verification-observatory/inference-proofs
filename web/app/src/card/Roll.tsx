/* A numeral of the card. At rest it is one run of text, so the face keeps its own spacing; when its value changes on a
   card already drawn (Card.update) it rolls to the new one, column by column, the short way round (a spring of the
   app's engine, ROLL), then is one run of text again. Quiet under reduced motion. */
import { useLayoutEffect, useRef, useState } from 'react';
import { arrive, ROLL } from '../app/spring';
import { reduced } from '../lib/media';

/* the columns of a roll from `from` to `to`: each character of `to`, with the strip it rolls through when it changes */
export type Column = { ch: string; seq: string[] | null };
export function rollPlan(from: string, to: string): Column[] {
  const pad = Math.max(0, to.length - from.length);
  const src = ' '.repeat(pad) + from;
  return [...to].map((b, i) => {
    const a = src[src.length - to.length + i] || ' ';
    if (a === b) return { ch: b, seq: null };
    const seq = [a];
    if (/\d/.test(a) && /\d/.test(b)) {
      const up = (+b - +a + 10) % 10;
      const dn = (+a - +b + 10) % 10;
      const step = up <= dn ? 1 : 9;
      let d = +a;
      while (d !== +b) {
        d = (d + step) % 10;
        seq.push(String(d));
      }
    } else seq.push(b);
    return { ch: b, seq };
  });
}

type Rolling = { from: string; to: string; plan: Column[] };

export function Roll({ k, t }: { k: string; t: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const was = useRef(t);
  const [roll, setRoll] = useState<Rolling | null>(null);
  /* a new value on a card already drawn: the columns are laid before the frame is painted */
  useLayoutEffect(() => {
    const from = was.current;
    was.current = t;
    if (from === t) return;
    if (reduced()) {
      setRoll(null);
      return;
    }
    const plan = rollPlan(from, t);
    setRoll(plan.some((c) => c.seq) ? { from, to: t, plan } : null);
  }, [t]);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!roll || !node) return;
    const strips = [...node.querySelectorAll<HTMLElement>(':scope > .ipc-c.is-roll > .ipc-cs')];
    const n = roll.plan.length;
    /* the columns leave from the right, 20 ms apart: the last is at rest within 500 ms */
    const gap = Math.min(20, 140 / Math.max(1, n - 1));
    let pending = 0;
    let i = 0;
    const done = (): void => {
      if (--pending <= 0) setRoll((cur) => (cur === roll ? null : cur));
    };
    roll.plan.forEach((c, col) => {
      if (!c.seq) return;
      const strip = strips[i++];
      if (!strip) return;
      pending++;
      /* a strip keeps the place it rolled to: the numeral is drawn again as text once every column is at rest */
      const r = arrive(
        strip,
        { y: 0 },
        { to: { y: -(c.seq.length - 1) }, unit: 'em', feel: ROLL, delay: (n - 1 - col) * gap, keep: true, end: done },
      );
      if (!r) pending--;
    });
    if (!pending) setRoll(null);
  }, [roll]);
  /* the old card names a numeral by its whole text (aria-label on a span): the markup is kept */
  if (!roll || roll.to !== t)
    return (
      // biome-ignore lint/a11y/useAriaPropsSupportedByRole: the old card's markup, kept
      <span ref={ref} className="ipc-roll" data-roll={k} data-t={t} aria-label={t}>
        {t}
      </span>
    );
  return (
    // biome-ignore lint/a11y/useAriaPropsSupportedByRole: the old card's markup, kept
    <span ref={ref} className="ipc-roll is-rolling" data-roll={k} data-t={t} aria-label={t}>
      {roll.plan.map((c, i) =>
        c.seq ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: a column is its place in the numeral
          <span key={i} className="ipc-c is-roll">
            <span className="ipc-cz">{c.ch}</span>
            <span className="ipc-cs">
              {c.seq.map((x, j) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: a step of the strip is its place in it
                <i key={j}>{x === ' ' ? ' ' : x}</i>
              ))}
            </span>
          </span>
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: a column is its place in the numeral
          <span key={i} className="ipc-c">
            {c.ch}
          </span>
        ),
      )}
    </span>
  );
}
