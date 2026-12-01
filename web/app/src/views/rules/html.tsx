/* The rules' one boundary for raw markup. SafeHtml is what retireHtml gives: the data's markup with its retired words
   changed, which markup.ts is the only module of the rules to produce. Html draws it, and nothing else draws markup. */
import type { HTMLAttributes } from 'react';
import { retireHtml } from '../../app/words';

export type SafeHtml = ReturnType<typeof retireHtml>;
export const safe = (h: string): SafeHtml => retireHtml(h);

type Tag = 'p' | 'div' | 'span' | 'li' | 'figure';
type Props = Omit<HTMLAttributes<HTMLElement>, 'children' | 'dangerouslySetInnerHTML'> & {
  as: Tag;
  html: SafeHtml;
  'data-slot'?: string;
};

export function Html({ as: Tag, html, ...rest }: Props) {
  // biome-ignore lint/security/noDangerouslySetInnerHtml: stands in for the frame's <Html> until it is in
  return <Tag {...rest} dangerouslySetInnerHTML={{ __html: html }} />;
}
