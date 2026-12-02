/* A chapter, Who runs it or the glossary: the head (its title, its Learn pages, its lead, the scale of the grades, the
   glossary's letters, the margin's columns), then its rules, or the glossary's letters and terms. */
import { useState } from 'react';
import { A } from '../../frame/link';
import { Mark } from '../../frame/pieces';
import { assertNever } from '../../lib/assert';
import { ItemView } from './ItemView';
import { Rich } from './Opened';
import type { Entry, HeadVM, Letter, Scale, SecVM, TermVM } from './page';
import { SmallCards } from './SmallCard';
import { gridRow, inked } from './Stand';

export function ScaleView({ scale }: { scale: Scale }) {
  return (
    <p className="rules-scale">
      <span>
        {scale.on.map((g) => (
          <Mark key={g.name} word={g.name} ink={g.ink} />
        ))}
      </span>
      <span>
        {scale.off.map((g) => (
          <Mark key={g.name} word={g.name} ink={g.ink} />
        ))}
      </span>
    </p>
  );
}

export function Letters({ letters, className }: { letters: Letter[]; className?: string }) {
  return letters.map((l) => (
    <A key={l.letter} className={className} href={l.href}>
      {l.letter}
    </A>
  ));
}

function Head({
  head,
  margin,
  filter,
  onFilter,
  shownCount,
  totalCount,
}: {
  head: HeadVM;
  margin: boolean;
  filter: string;
  onFilter: (v: string) => void;
  shownCount: number;
  totalCount: number;
}) {
  return (
    <header className="rules-head">
      <h1 className="h1" data-autofocus="" tabIndex={-1}>
        {head.title}
      </h1>
      {head.side.length ? (
        <p className="rules-headside">
          {head.side.map((s) => (
            <A key={s.href} className="lnk" href={s.href}>
              {s.text}
            </A>
          ))}
        </p>
      ) : null}
      <div className="rules-lead">
        {head.lead.map((p) => (
          <Rich key={p.slot} p={p} className="prose" />
        ))}
        {head.scale ? <ScaleView scale={head.scale} /> : null}
        {head.letters ? (
          <>
            <div className="rules-filter-bar">
              <input
                type="search"
                className="rules-filter"
                value={filter}
                onChange={(e) => onFilter(e.target.value)}
                placeholder={`Filter ${totalCount} terms`}
                aria-label="Filter glossary terms"
              />
              {filter.trim() ? <span className="label">{`${shownCount} of ${totalCount}`}</span> : null}
            </div>
            <nav className="rules-letters" aria-label="Letters">
              <Letters letters={head.letters} className="d rules-lt" />
            </nav>
          </>
        ) : null}
      </div>
      {margin ? (
        <div className="rules-headcols" aria-hidden="true">
          {head.heads.map((h) => (
            <i key={h.col} data-col={h.col} className={inked(h.ink)} />
          ))}
        </div>
      ) : null}
      {head.across ? <Rich p={head.across} className="rules-across label" /> : null}
    </header>
  );
}

function TermView({ vm }: { vm: TermVM }) {
  return (
    <section className={`rules-item is-flat is-term${vm.at ? ' is-at' : ''}`} data-item={vm.id} id={`rules-t-${vm.id}`}>
      <div className="rules-nm">
        <h2 className="h3">
          <A href={vm.href}>{vm.dn}</A>
        </h2>
      </div>
      <div className="rules-rest">
        <div className={`rules-r ${gridRow(1)}`}>
          <div className="rules-v">
            {vm.scale ? <ScaleView scale={vm.scale} /> : null}
            <Rich p={vm.p} />
          </div>
        </div>
        {vm.on.length ? <SmallCards cards={vm.on} className={`rules-on is-cards ${gridRow(1)}`} /> : null}
      </div>
    </section>
  );
}

function EntryView({ e }: { e: Entry }) {
  switch (e.t) {
    case 'letter':
      return (
        <div className="rules-letter" id={`rules-l-${e.letter}`} aria-hidden="true">
          <span>{e.letter}</span>
        </div>
      );
    case 'term':
      return <TermView vm={e.vm} />;
    case 'item':
      return <ItemView vm={e.vm} />;
    default:
      return assertNever(e);
  }
}
/* an entry's key: a rule is drawn anew when it opens or closes (nothing of it transitions from the other state) */
const keyOf = (e: Entry): string => {
  switch (e.t) {
    case 'letter':
      return `l-${e.letter}`;
    case 'term':
      return `t-${e.vm.id}`;
    case 'item':
      return `i-${e.vm.id}${e.vm.open ? '-open' : ''}`;
    default:
      return assertNever(e);
  }
};

export function Section({ vm }: { vm: SecVM }) {
  const [filter, setFilter] = useState('');
  const isGlossary = !!vm.head.letters;
  const q = isGlossary ? filter.trim().toLowerCase() : '';
  const terms = isGlossary ? vm.list.filter((e) => e.t === 'term') : [];
  const filtered = (() => {
    if (!q) return vm.list;
    const out: Entry[] = [];
    let pendingLetter: Entry | null = null;
    for (const e of vm.list) {
      if (e.t === 'letter') {
        pendingLetter = e;
      } else if (e.t === 'term') {
        const hay = `${e.vm.dn} ${e.vm.p.html.replace(/<[^>]+>/g, ' ')}`.toLowerCase();
        if (hay.includes(q)) {
          if (pendingLetter) {
            out.push(pendingLetter);
            pendingLetter = null;
          }
          out.push(e);
        }
      } else {
        out.push(e);
      }
    }
    return out;
  })();
  const shownCount = q ? filtered.filter((e) => e.t === 'term').length : terms.length;
  return (
    <>
      <Head
        head={vm.head}
        margin={vm.margin}
        filter={filter}
        onFilter={setFilter}
        shownCount={shownCount}
        totalCount={terms.length}
      />
      <div className={vm.margin ? 'rules-list has-cols' : 'rules-list'}>
        {filtered.map((e) => (
          <EntryView key={keyOf(e)} e={e} />
        ))}
        {q && !shownCount ? <p className="prose muted">No glossary terms match “{filter.trim()}”.</p> : null}
      </div>
    </>
  );
}
