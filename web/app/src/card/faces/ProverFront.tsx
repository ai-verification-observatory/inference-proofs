/* The front of a prover's card: its name and standing, the cost of proving one reply against serving it, three figures,
   the five criteria with their grades, the imprint. */

import { cx } from '../../lib/cx';
import { vars } from '../../lib/vars';
import { criterion, type Sys } from '../model';
import type { Place, ProverFrontView } from '../model/prover';
import { proverFront } from '../model/prover';
import { Chip } from './Chip';
import { Commit } from './Commit';
import { Field } from './Field';
import { Figs } from './Figs';
import { Foot } from './Foot';
import { Name } from './Name';
import { Part, type Print } from './Part';

function Rank({ p, place }: { p: Print; place: Place }) {
  return (
    <Part p={p} name="position" className="ipc-rank ipc-d" k="rank">
      {place.word ? <b>{place.word}</b> : null}
      <span className="ipc-full">{place.long}</span>
      <span className="ipc-brief">{place.short}</span>
    </Part>
  );
}

function Criteria({ p, list }: { p: Print; list: ProverFrontView['criteria'] }) {
  return (
    <Part p={p} name="criteria" className={cx('ipc-crit is-asks', vars({ '--as': list.askSize }))} k="crit">
      <span className="ipc-lab ipc-ch">{list.head}</span>
      {list.rows.map((c) => (
        <Part key={c.id} p={p} name={criterion(c)} className="ipc-cr">
          <span className="ipc-cn ipc-d">{c.name}</span>
          <span className="ipc-gr ipc-d">
            {c.reading ? <span className="ipc-rd">our reading</span> : null}
            {c.grade}
          </span>
          <i className={`ipc-cell ${c.ink}`} />
          {c.ask ? <span className="ipc-ask">{c.ask}</span> : null}
        </Part>
      ))}
    </Part>
  );
}

export function ProverFront({ p, s }: { p: Print; s: Sys }) {
  const f = proverFront(p.w, s, p.size);
  const st = f.standing;
  return (
    <>
      <span className="ipc-id">
        <Name p={p} name={f.name} />
        <Part p={p} name="standing" className="ipc-st" k="st">
          <Chip passed={st.passed} word={st.word} />
          <span className="ipc-det ipc-d is-long">{st.long}</span>
          <span className="ipc-det ipc-d is-mid">{st.mid}</span>
          <span className="ipc-det ipc-d is-short">{st.short}</span>
        </Part>
        <span className="ipc-on">
          <Part p={p} name="model" className="ipc-onl ipc-d" k="on">
            {f.on}
          </Part>
          {f.place ? <Rank p={p} place={f.place} /> : null}
        </span>
      </span>
      <Field p={p} part="proving" k="lead" back={false} passed={st.passed} sentence={f.proving} />
      <Figs p={p} row={f.figs} two={false} />
      <Criteria p={p} list={f.criteria} />
      <Foot p={p} right={<Commit commit={f.commit} />} date />
    </>
  );
}
