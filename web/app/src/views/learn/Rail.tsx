/* The rail and the row of tabs of a step: the way back to the hub, the six chapters with a tick a step, then the
   steps of the chapter one is in, each with its state mark and "not measured" where this prover has no figure. The
   row of tabs holds the current tab in its middle by a snap point of the style sheet until the reader moves it, then
   scrolls freely. */
import { useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { useLayout } from '../../app/layout';
import { A } from '../../frame/link';
import { tabInSight } from './focus';
import type { Chapter } from './screen';

type Props = { hubTitle: string; hub: string; chapters: readonly Chapter[]; at: number };

export function Rail({ hubTitle, hub, chapters, at }: Props) {
  const [free, setFree] = useState(false);
  const tabs = useRef<HTMLElement>(null);
  const cur = chapters[at];
  const step = cur?.steps.find((s) => s.at === 'is-on')?.id;
  const loose = (): void => setFree(true);
  /* once the reader moved the row, a move to another step, a resize or the faces landing bring the current tab in
     sight */
  const bring = useEffectEvent(() => {
    if (free) tabInSight(tabs.current);
  });
  useLayoutEffect(() => {
    if (step) bring();
  }, [step]);
  useLayout(() => {
    if (free) tabInSight(tabs.current);
  });
  return (
    <>
      <nav className="learn-rail" aria-label="The chapters">
        <A className="crumb" href={hub}>
          {hubTitle}
        </A>
        <ol className="learn-chs">
          {chapters.map((ch) => (
            <li key={ch.name} className={ch.at}>
              <A data-step="" href={ch.to} aria-label={ch.name} aria-current={ch.at === 'is-on' ? 'true' : undefined}>
                <span className="learn-chn">{ch.short}</span>
                <span className="learn-tk" aria-hidden="true">
                  {ch.steps.map((s) => (
                    <i key={s.id} className={s.at} />
                  ))}
                </span>
              </A>
            </li>
          ))}
        </ol>
      </nav>
      <nav
        ref={tabs}
        className={free ? 'learn-tabs is-free' : 'learn-tabs'}
        data-scroll=""
        aria-label={cur?.name}
        onPointerDown={loose}
        onWheel={loose}
        onTouchStart={loose}
        onFocus={loose}
      >
        {(cur?.steps ?? []).map((s) => (
          <A
            key={s.id}
            className="learn-tab"
            data-step=""
            href={s.to}
            aria-current={s.at === 'is-on' ? 'step' : undefined}
            data-autofocus={s.at === 'is-on' ? '' : undefined}
          >
            {s.mark ? <i className={`learn-${s.mark.shape} ${s.mark.ink}`} /> : null}
            <span>{s.label}</span>
            {s.nil ? (
              <>
                {' '}
                <small>not measured</small>
              </>
            ) : null}
          </A>
        ))}
      </nav>
    </>
  );
}
