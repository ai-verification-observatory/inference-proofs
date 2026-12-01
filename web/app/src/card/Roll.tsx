/* A numeral of the card. At rest it is one run of text, so the face keeps its own spacing; when its value changes on a
   card already drawn it rolls to the new one, column by column (./motion/roll.ts). */
import { useRef } from 'react';
import { useRoll } from './motion/roll';

export function Roll({ t }: { t: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const plan = useRoll(ref, t);
  if (!plan)
    return (
      <span ref={ref} className="ipc-roll">
        {t}
      </span>
    );
  return (
    <span ref={ref} className="ipc-roll is-rolling">
      {plan.map((c) =>
        c.strip ? (
          <span key={c.id} className="ipc-c is-roll">
            <span className="ipc-cz">{c.ch}</span>
            <span className="ipc-cs">
              {c.strip.map((x) => (
                <i key={x.id}>{x.ch}</i>
              ))}
            </span>
          </span>
        ) : (
          <span key={c.id} className="ipc-c">
            {c.ch}
          </span>
        ),
      )}
    </span>
  );
}
