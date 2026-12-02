/* The base path the app is served under, and the two ways across it: an address ('/p/flashprove') to the href of a
   link ('/app/p/flashprove'), and back. */
export const BASE: string = import.meta.env.BASE_URL;

/* the href of an address: '/p/flashprove' -> '/app/p/flashprove' */
export const url = (address: string): string => BASE + address.replace(/^\/+/, '');

/* the address of an href of this app, or null for one that leads elsewhere */
export function addressOf(href: string | null): string | null {
  if (!href) return null;
  if (href.startsWith(BASE)) return `/${href.slice(BASE.length)}`;
  if (`${href}/` === BASE) return '/';
  return null;
}
