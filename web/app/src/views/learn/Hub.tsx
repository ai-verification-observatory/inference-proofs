/* The hub of Learn: what it is, the walk of one request in its chapters, the articles and the references. Its head
   stands over the drawing, its lists under it. */
import type { Ref } from 'react';
import { href, rule, term as termAddr } from '../../app/addr';
import type { View } from '../../data/view';
import { A } from '../../frame/link';
import { Arrow } from '../../frame/pieces';
import { HUB_H1 } from './def';
import { unlinked } from './marks';
import { Rich } from './Rich';
import type { Chapter } from './screen';
import type { Texts } from './text';

export function HubHead({ L, T, start, count }: { L: View['learn']; T: Texts; start: string; count: number }) {
  return (
    <>
      <p className="label learn-kick">{L.title}</p>
      <p className="learn-lead">
        <Rich r={T.words(L.lead)} />
      </p>
      <p className="learn-mean">
        <Rich r={T.gdef('Prover')} />
      </p>
      <div className="learn-walkhead">
        <h1 className="h1" data-autofocus="" tabIndex={-1}>
          <A href={start}>{HUB_H1}</A>
        </h1>
        <A className="learn-start" data-step="" href={start}>
          <b>Start</b>
          <span>{`${count} steps`}</span>
          <Arrow />
        </A>
      </div>
    </>
  );
}

type Props = { L: View['learn']; T: Texts; chapters: readonly Chapter[]; ref?: Ref<HTMLDivElement> };

export function HubBelow({ L, T, chapters, ref }: Props) {
  const refs = [
    { title: L.glossary.title, sub: `${T.GLOSS.size} terms`, to: termAddr() },
    { title: 'Rules', sub: 'Checks, figures, order, criteria and grades', to: rule() },
    { title: 'Who runs it', sub: '', to: href('about') },
  ];
  return (
    <div className="learn-below" ref={ref}>
      <ol className="learn-chapters">
        {chapters.map((ch) => (
          <li key={ch.name}>
            <A className="learn-chap" data-step="" href={ch.to}>
              <span className="label">{ch.n + 1}</span>
              <b>{ch.name}</b>
            </A>
            <ul>
              {ch.steps.map((s) => (
                <li key={s.id}>
                  <A data-step="" href={s.to}>
                    {s.label}
                    {s.nil ? (
                      <>
                        {' '}
                        <small>not measured</small>
                      </>
                    ) : null}
                  </A>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
      <section className="learn-index" aria-label="Articles">
        {L.tracks.map((t) => (
          <div key={t.name}>
            <h2 className="label">{t.name}</h2>
            {t.pages.map((pg) => (
              <A key={pg.slug} className="learn-entry" href={href(['learn', 'read', pg.slug])}>
                <b>{pg.title}</b>
                <span>
                  <Rich r={unlinked(T.words(pg.summary, 1))} />
                </span>
              </A>
            ))}
          </div>
        ))}
        <div>
          <h2 className="label">Reference</h2>
          {refs.map((r) => (
            <A key={r.title} className="learn-entry" href={r.to}>
              <b>{r.title}</b>
              {r.sub ? <span>{r.sub}</span> : null}
            </A>
          ))}
        </div>
      </section>
    </div>
  );
}
