/* a class attribute from its parts: the ones that are not false, null or undefined, joined by a space */
export const cx = (...c: (string | false | null | undefined)[]): string => c.filter(Boolean).join(' ');
