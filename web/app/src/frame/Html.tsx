/* The one boundary for raw markup: <Html as="p" html={retireHtml(...)} className="prose" />. The only element of the
   app written with dangerouslySetInnerHTML, and it takes only SafeHtml (lib/safe-html.ts), which the data boundary
   alone produces. Import it from 'frame/Html' and the type from 'lib/safe-html': both paths are stable. */
import { type ComponentPropsWithRef, createElement } from 'react';
import type { SafeHtml } from '../lib/safe-html';

/* the elements the views write markup into */
type Tag = 'article' | 'dd' | 'div' | 'figure' | 'li' | 'p' | 'span' | 'td';

export type HtmlProps<T extends Tag> = Omit<ComponentPropsWithRef<T>, 'children' | 'dangerouslySetInnerHTML'> & {
  as: T;
  html: SafeHtml;
};

export function Html<T extends Tag>({ as, html, ...rest }: HtmlProps<T>) {
  return createElement(as, { ...rest, dangerouslySetInnerHTML: { __html: html } });
}
