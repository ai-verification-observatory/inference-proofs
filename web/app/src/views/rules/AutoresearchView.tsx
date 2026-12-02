/* Autoresearch (the view `autoresearch`), a page beside the board: its head, the mock-up of a task and its loop, the
   parts of its article. A term opens in place under its text, and the address stays as it is. */
import { getRouteApi } from '@tanstack/react-router';
import { useEffect, useId, useMemo, useState } from 'react';
import { useKeys } from '../../app/keys';
import { back } from '../../app/nav';
import { frame } from '../../app/store';
import { Html } from '../../frame/Html';
import { Crumb } from '../../frame/pieces';
import type { MockVM } from './autoresearch';
import { Pieces } from './ItemView';
import { model } from './model';
import { arriveArticle } from './moves';
import { DefContext, type Opened, Rich } from './Opened';
import { focusTerm, termAt, useOn, useRefs } from './place';
import { ScrollRegion } from './ScrollRegion';

const rootApi = getRouteApi('__root__');
const autoApi = getRouteApi('/autoresearch/$');

function Mock({ vm, label }: { vm: MockVM; label: string }) {
  const codeHead = useId();
  const loopHead = useId();
  return (
    <figure className="rules-mock sheet" aria-label={label}>
      <p className="rules-mock-bar">
        <span className="d">{vm.app}</span>
        <Html as="span" className="label" html={vm.path} />
        <span className="tag">{vm.note}</span>
      </p>
      <div className="rules-mock-in">
        <div className="rules-mock-task">
          <p className="label">{vm.heads[0]}</p>
          <Html as="p" className="rules-mock-st" html={vm.statement} />
          <p className="label" id={codeHead}>
            {vm.heads[1]}
          </p>
          <ScrollRegion className="rules-code" labelledBy={codeHead}>
            {vm.code}
          </ScrollRegion>
          <dl className="ledger">
            {vm.facts.map((f) => (
              <div key={f.k}>
                <dt>{f.k}</dt>
                <dd>{f.v}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="rules-mock-loop">
          <p className="label" id={loopHead}>
            {vm.heads[2]}
          </p>
          <p className="rules-mock-cells" aria-hidden="true">
            {vm.cells.map((c) => (
              <span key={c.key} className="rules-mock-c">
                <i className={c.cls ? `rules-mock-sq ${c.cls}` : 'rules-mock-sq'} />
                {c.n ? <b className="rules-mock-n">{c.n}</b> : null}
              </span>
            ))}
          </p>
          <ScrollRegion className="rules-mock-tw" labelledBy={loopHead}>
            <table className="ledger rules-mock-t">
              <thead>
                <tr>
                  {vm.head.map((h) => (
                    <th key={h.text}>{h.hidden ? <span className="sr">{h.text}</span> : h.text}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {vm.rows.map((r) => (
                  <tr key={r.n} className={`is-${r.state}`}>
                    <td className="n">{r.n}</td>
                    <td>{r.variant}</td>
                    <td>
                      <span className="rules-verdict">{r.verdict}</span>
                    </td>
                    {r.nil.map((x) => (
                      <td key={x.key}>{x.words ? <span className="rules-nil">{x.words}</span> : null}</td>
                    ))}
                    <td>{r.kept ? <span className="tag">{r.kept}</span> : null}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollRegion>
        </div>
      </div>
    </figure>
  );
}

export function Autoresearch() {
  const { words } = autoApi.useLoaderData();
  const { board, view } = rootApi.useLoaderData();
  const m = useMemo(() => model(board, view, words), [board, view, words]);
  const a = useMemo(() => m.autoresearch(), [m]);
  const r = useRefs();
  /* the term opened, and the text it opened under */
  const [open, setOpen] = useState<{ term: string; slot: string } | null>(null);
  const def = useMemo(() => (open ? m.def(open.term) : null), [m, open]);
  const close = (): void => {
    setOpen(null);
    if (open) focusTerm(document, open.slot, open.term);
  };
  const opened: Opened | null = def && open ? { def, slot: open.slot, close } : null;

  const onClick = (e: MouseEvent): void => {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const t = termAt(e.target, r.main.current);
    if (!t) return;
    e.preventDefault();
    e.stopPropagation();
    setOpen(open?.term === t.id && open.slot === t.slot ? null : { term: t.id, slot: t.slot });
  };
  useOn(r.root, 'click', onClick);
  const onEscape = (): undefined => {
    if (opened) close();
    else back();
    return undefined;
  };
  useKeys([['Escape', onEscape]]);
  useEffect(() => {
    if (frame().how.kind !== 'first') arriveArticle(r);
  }, [r]);

  return (
    <div className="page rules" data-sec="autoresearch" ref={r.root}>
      <DefContext value={opened}>
        <div className="rules-main" ref={r.main}>
          <Crumb to="/">Provers</Crumb>
          <header className="rules-head is-auto">
            <h1 className="h1" data-autofocus="" tabIndex={-1}>
              {a.title}
            </h1>
            <p className="rules-headside">
              <span className="tag">{a.soon}</span>
            </p>
            <div className="rules-lead">
              <Rich p={a.lead} className="prose" />
            </div>
          </header>
          <Mock vm={a.mock} label={a.label} />
          <div className="rules-list">
            {a.parts.map((p) => (
              <section key={p.id} className="rules-item is-flat" data-item={p.id}>
                <div className="rules-nm">
                  <h2 className="h3">{p.name}</h2>
                </div>
                <div className="rules-rest">
                  <Pieces rest={p.rest} />
                </div>
              </section>
            ))}
          </div>
        </div>
      </DefContext>
    </div>
  );
}
