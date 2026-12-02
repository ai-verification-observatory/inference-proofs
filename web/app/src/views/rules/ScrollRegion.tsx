/* A box that scrolls across (the frame's .scroll), named by the label printed above it: a section with a name, so a
   region. It takes the keyboard focus, so a reader without a pointer can reach it and scroll it with the arrow keys
   (WCAG 2.1.1). It is the one element that is not a control and still takes tabIndex 0 (biome.jsonc). */
import type { ReactNode } from 'react';

export function ScrollRegion({
  className,
  labelledBy,
  children,
}: {
  className: string;
  /* the id of the label printed above it */
  labelledBy: string;
  children: ReactNode;
}) {
  return (
    <section className={`${className} scroll`} aria-labelledby={labelledBy} tabIndex={0}>
      {children}
    </section>
  );
}
