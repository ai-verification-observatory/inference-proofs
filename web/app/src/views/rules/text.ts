/* Small pure helpers on the reference's strings: the markup taken off, the first sentence, the head of a formula's
   row, a model's short name, a value escaped for an attribute of the markup the reference writes. */
import { words } from '../../app/words';

const ENTITY: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };

/* a value for the text or an attribute of markup: & < > " written as entities */
export const esc = (t: string): string => t.replace(/[&<>"]/g, (c) => ENTITY[c] ?? c);

/* the text of markup: every tag taken off, entities left as they are */
export const plain = (h: string): string => h.replace(/<[^>]+>/g, '');

/* the first sentence: up to the first . ? or ! followed by a space or the end */
export const first = (t: string): string => {
  const m = /^([\s\S]*?[.?!])(?=\s|$)/.exec(t);
  return m?.[1] ?? t;
};

export const cap = (t: string): string => (t ? (t[0] ?? '').toUpperCase() + t.slice(1) : t);

/* "a formula in letters the next rows define: what it means" says, closed, what it means */
export const plainHalf = (t: string): string => {
  const m = /^[^:]*\b[bcm]\b[^:]*: (.+)$/.exec(t);
  return m?.[1] ? cap(m[1]) : t;
};

/* a model's first three words: 'Llama 3.1 8B Instruct' is 'Llama 3.1 8B' */
export const shortModel = (m: string): string => m.split(' ').slice(0, 3).join(' ');

/* a name of the site's text as a reader sees it: its retired words changed, no markup */
export const shown = (t: string): string => plain(words(t.replace(/&#x27;/g, "'")));
