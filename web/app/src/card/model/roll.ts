/* The roll of a numeral from one value to another: each character of the new value, with the strip it rolls through
   when it changes, a digit the short way round. A column is named by its place counted from the right (the units stay
   the units when a numeral grows). */
export type Step = { id: string; ch: string };
export type Column = { id: string; ch: string; strip: Step[] | null };

const NBSP = ' ';

function strip(id: string, a: string, b: string): Step[] {
  const seq = [a];
  if (/\d/.test(a) && /\d/.test(b)) {
    const up = (+b - +a + 10) % 10;
    const down = (+a - +b + 10) % 10;
    const step = up <= down ? 1 : 9;
    for (let d = (+a + step) % 10; ; d = (d + step) % 10) {
      seq.push(String(d));
      if (d === +b) break;
    }
  } else seq.push(b);
  return seq.map((x, j) => ({ id: `${id}.${j}`, ch: x === ' ' ? NBSP : x }));
}

export function rollPlan(from: string, to: string): Column[] {
  const src = ' '.repeat(Math.max(0, to.length - from.length)) + from;
  return [...to].map((b, i) => {
    const id = `${to.length - i}`;
    const a = src[src.length - to.length + i] || ' ';
    return { id, ch: b, strip: a === b ? null : strip(id, a, b) };
  });
}
/* a roll with something to roll: some column changes */
export const rolls = (plan: readonly Column[]): boolean => plan.some((c) => c.strip);
