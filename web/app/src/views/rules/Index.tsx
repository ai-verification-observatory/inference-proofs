/* The contents of the rules: a chapter a row, its rules (or the glossary's letters) beside its name. */
import { A } from '../../frame/link';
import { Rich } from './Opened';
import type { IndexVM } from './page';
import { Letters } from './Section';

export function Index({ vm }: { vm: IndexVM }) {
  return (
    <>
      <header className="rules-head is-index">
        <h1 className="h1" data-autofocus="" tabIndex={-1}>
          Rules
        </h1>
        <div className="rules-lead">
          <Rich p={vm.lead} className="prose" />
        </div>
      </header>
      <div className="rules-list">
        {vm.rows.map((s) => (
          <section key={s.id} className="rules-item is-flat is-ix" data-s={s.id}>
            <div className="rules-nm">
              <h2 className="h2">
                <A className="rules-ixh" href={s.href}>
                  {s.title}
                </A>
              </h2>
            </div>
            <div className="rules-rest">
              {s.letters ? (
                <p className="rules-ixl">
                  <Letters letters={s.letters} className="rules-ixlt" />
                </p>
              ) : (
                <ul className="rules-ixu">
                  {s.items.map((i) => (
                    <li key={i.href} className="rules-ixi">
                      <A className="rules-ixa" href={i.href}>
                        {i.name}
                      </A>
                    </li>
                  ))}
                </ul>
              )}
              <p className="rules-ixn label">{s.n}</p>
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
