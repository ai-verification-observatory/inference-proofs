/* An article of Learn: its title, summary and contents (each section with the step that shows the same thing), the
   other articles, the body under them. A section of the contents moves the page, not the address. */
import { useLayoutEffect, useMemo, useRef } from 'react';
import { href } from '../../app/addr';
import { reveal } from '../../app/motion';
import { useFrame } from '../../app/store';
import { A } from '../../frame/link';
import { article, sectionStep } from './article';
import { Blocks } from './Blocks';
import { retire, stepHref } from './def';
import { toSection, useArrival, useSpy } from './focus';
import { Rich } from './Rich';
import { useLearn } from './useLearn';

export function Read() {
  const { board, view, d, S, T } = useLearn();
  const { p, search: q } = d;
  const L = view.learn.title;
  const pg = T.page(p.article ?? '');
  const fromI = S.index(q.from ?? '');
  const fromSt = fromI >= 0 && q.from ? S.list[fromI] : undefined;
  const walked = useFrame((s) => s.walked);
  const prov = (q.prover ? board.system(q.prover) : null) ?? (walked ? board.system(walked) : null);
  const pq = prov ? { prover: prov.id } : undefined;
  const root = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLElement>(null);
  const slug = pg?.slug ?? '';
  const spy = useSpy(body, slug);
  useArrival(root);
  const a = useMemo(() => (pg ? article(T, pg.text) : { intro: [], sections: [] }), [pg, T]);
  /* the head and the body arrive in turn on a new article */
  useLayoutEffect(() => {
    if (slug)
      reveal(
        [head.current, grid.current].filter((x): x is HTMLElement => !!x),
        { stagger: 40, y: 8 },
      );
  }, [slug]);
  if (!pg) return null;
  return (
    <div className="page learn-read" ref={root}>
      {fromSt ? (
        <A className="crumb" href={stepHref(fromSt.id, pq)}>
          {`Step ${fromI + 1}: ${fromSt.title}`}
        </A>
      ) : (
        <A className="crumb" href={href('learn')}>
          {L}
        </A>
      )}
      <header className="learn-rhead" ref={head}>
        <p className="label">{pg.track}</p>
        <h1 className="h1" data-autofocus="" tabIndex={-1}>
          {retire(pg.title)}
        </h1>
        <p className="learn-rsum">
          <Rich r={T.words(pg.summary)} />
        </p>
      </header>
      <div className="learn-rgrid" ref={grid}>
        <nav className="learn-toc scroll" aria-label="Sections">
          <ol>
            {a.sections.map((s, n) => {
              const so = sectionStep(S, pg.slug, s.head);
              return (
                <li key={s.id}>
                  <a
                    href={`#${s.id}`}
                    data-sec={n}
                    className={spy === n ? 'is-on' : undefined}
                    onClick={(e) => {
                      e.preventDefault();
                      toSection(body.current, n);
                    }}
                  >
                    <span className="label">{String(n + 1).padStart(2, '0')}</span>
                    <b>{s.title}</b>
                  </a>
                  {so ? (
                    <A
                      className="lnk learn-tostep"
                      href={stepHref(so.first, pq)}
                      aria-label={`Walkthrough: ${so.label}`}
                    >
                      Walkthrough
                    </A>
                  ) : null}
                </li>
              );
            })}
          </ol>
          <div className="learn-others-read">
            <p className="label">{L}</p>
            {T.PAGES.filter((x) => x.slug !== pg.slug).map((x) => (
              <A key={x.slug} href={href(['learn', 'read', x.slug])}>
                {retire(x.title)}
              </A>
            ))}
          </div>
        </nav>
        <article className="learn-article" ref={body}>
          {a.intro.length ? (
            <div className="learn-sec">
              <Blocks blocks={a.intro} />
            </div>
          ) : null}
          {a.sections.map((s) => (
            <section key={s.id} className="learn-sec" id={s.id}>
              <h2 className="h2" tabIndex={-1}>
                {s.title}
              </h2>
              <Blocks blocks={s.blocks} />
            </section>
          ))}
          <p className="label learn-rsrc">{pg.path}</p>
        </article>
      </div>
    </div>
  );
}
