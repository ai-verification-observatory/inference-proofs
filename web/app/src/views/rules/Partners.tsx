/* Who runs it's partners: the row of them (About's `partners`) draws each partner's own mark (app/public/members/,
   from its kit, served at /members/) linked to its site, in a ruled grid as the old home page drew them, in place of their
   names. One ink sets every mark (rules.css: the mark in the paper's colour whatever its own). The partners come from
   the view (data/view.json `credit.members`), given by the page (View.tsx). */
import { createContext, type ReactNode, use } from 'react';
import type { View } from '../../data/view';

type Member = View['credit']['members'][number];

export const PartnersContext = createContext<readonly Member[]>([]);

/* the grid, or the fallback (their names) while no partner has a mark */
export function PartnerGrid({ fallback }: { fallback: ReactNode }) {
  const marked = use(PartnersContext).filter((m): m is Member & { mark: string } => !!m.mark);
  if (!marked.length) return fallback;
  return (
    <ul className="rules-ptn-g" aria-label="Partners">
      {marked.map((m) => (
        <li key={m.name} className="rules-ptn-i">
          <a className="rules-ptn-c" href={m.url} target="_blank" rel="noopener noreferrer">
            <img className="rules-ptn-m" src={`/${m.mark}`} alt={m.name} />
          </a>
        </li>
      ))}
    </ul>
  );
}
