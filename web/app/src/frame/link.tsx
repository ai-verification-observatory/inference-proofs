/* A link inside the app: a plain <a> whose href is the address under the base. The frame takes its click
   (frame/Frame.tsx): a move inside the page, the crumb's being the way back. With Cmd, Ctrl, Shift or the middle
   button the browser opens it as any link. */
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { url } from '../app/nav';

type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & { href: string; children?: ReactNode };

export function A({ href, children, ...rest }: Props) {
  return (
    <a href={url(href)} {...rest}>
      {children}
    </a>
  );
}
