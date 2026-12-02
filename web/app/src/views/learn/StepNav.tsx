/* Back and Next of a step: Previous is the way back, Next the step after (its chapter named when it opens one), and
   after the last step the prover's page. A run of quick clicks on Next that ends on the last step does not go on to
   the prover's page: the control then in Next's place answers 600 ms after the step is shown. */
import type { Ref } from 'react';
import { up } from '../../app/nav';
import { A } from '../../frame/link';
import { Arrow } from '../../frame/pieces';
import type { Nav } from './screen';

type Props = { nav: Nav | null; shownAt(): number; ref?: Ref<HTMLElement> };

export function StepNav({ nav, shownAt, ref }: Props) {
  return (
    <nav
      className="learn-nav"
      aria-label="Back and next"
      ref={ref}
      onClickCapture={(e) => {
        const end = e.target instanceof Element && e.target.closest('.learn-next.is-end');
        if (end && performance.now() - shownAt() < 600) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
    >
      {nav ? (
        <>
          <A
            className="learn-prev"
            data-step=""
            href={nav.prev.to}
            aria-label={`Previous: ${nav.prev.label}`}
            onClick={(e) => {
              /* Previous is the way back: one step back in the history when that is where the reader came from */
              if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
              e.preventDefault();
              up(nav.prev.to);
            }}
          >
            <Arrow back />
          </A>
          {nav.next.k === 'step' ? (
            <A
              className="learn-next"
              data-step=""
              href={nav.next.to}
              aria-label={`Next: ${nav.next.chapter ? `${nav.next.chapter}, ` : ''}${nav.next.title}`}
            >
              <span>
                <small>
                  Next{nav.next.chapter ? <span className="learn-nch">{`: ${nav.next.chapter}`}</span> : null}
                </small>{' '}
                <b>{nav.next.title}</b>
              </span>
              <Arrow />
            </A>
          ) : (
            <A className="learn-next is-end" href={nav.next.to} aria-label={`Last step. ${nav.next.name}’s page`}>
              <span>
                <small>Last step</small> <b>{`${nav.next.name}’s page`}</b>
              </span>
              <Arrow />
            </A>
          )}
        </>
      ) : null}
    </nav>
  );
}
