/* The prover field: the step stays, the prover changes. One field, placed by the style sheet over the card's column in
   two columns and under the lesson in one. A button opens a list of the provers by model; the arrows walk it, Home and
   End reach its ends, Esc closes it; a click anywhere else closes it. Choosing a prover replaces the address. */
import { type KeyboardEvent, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { go, url } from '../../app/nav';
import { Standing } from '../../frame/pieces';
import { vars } from '../../lib/vars';
import { openList } from './focus';
import type { Group } from './screen';

type Props = {
  name: string;
  model: string;
  current: string;
  groups: readonly Group[];
  hrefOf(prover: string): string;
  /* the screen shown: the list opened on one screen is closed on the next */
  screen: string;
  floor(): number;
};

export function Picker({ name, model, current, groups, hrefOf, screen, floor }: Props) {
  /* the list is open on the screen it was opened on; focus: the focus went into it */
  const [opened, setOpened] = useState<{ at: string; focus: boolean } | null>(null);
  const open = opened?.at === screen;
  const setOpen = (on: boolean, focus: boolean): void => setOpened(on ? { at: screen, focus } : null);
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const options = useRef(new Map<string, HTMLAnchorElement>());
  const order = groups.flatMap((g) => g.systems.map((s) => s.id));

  const opening = useEffectEvent(() => {
    const b = box.current;
    const l = list.current;
    if (b && l) openList(b, l, options.current.get(current) ?? null, !!opened?.focus, floor());
  });
  useLayoutEffect(() => {
    if (open) opening();
  }, [open]);
  /* a press anywhere outside the field closes it */
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent): void => {
      if (!(e.target instanceof Node && box.current?.contains(e.target))) setOpened(null);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  const close = (focus: boolean): void => {
    setOpened(null);
    if (focus) button.current?.focus({ preventScroll: true });
  };
  const onKey = (e: KeyboardEvent<HTMLElement>): void => {
    const walk = e.key === 'ArrowDown' || e.key === 'ArrowUp';
    if (!open) {
      if (walk && e.currentTarget === button.current) {
        e.preventDefault();
        e.stopPropagation();
        setOpen(true, true);
      }
      return;
    }
    const at = order.findIndex((id) => options.current.get(id) === document.activeElement);
    const to = (k: number): void => options.current.get(order[(k + order.length) % order.length] ?? '')?.focus();
    if (walk) {
      e.preventDefault();
      e.stopPropagation();
      to(at + (e.key === 'ArrowDown' ? 1 : -1));
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      e.stopPropagation();
      to(e.key === 'Home' ? 0 : order.length - 1);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close(true);
    } else if (e.key === 'Tab') close(false);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'f' || e.key === 'F') e.stopPropagation();
  };

  return (
    <div className={open ? 'learn-pick is-open' : 'learn-pick'} ref={box}>
      <button
        ref={button}
        className="learn-pickb"
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open ? 'true' : 'false'}
        aria-label={`Prover: ${name}, on ${model}`}
        onClick={() => setOpen(!open, true)}
        onKeyDown={onKey}
      >
        <span className="label">Prover</span>
        <b>{name}</b>
        <span className="learn-pickm" />
        <i className="learn-chev" aria-hidden="true" />
      </button>
      <div className="learn-list scroll" role="listbox" aria-label="Prover" hidden={!open} ref={list} onKeyDown={onKey}>
        {groups.map((g) => (
          <div key={g.id} className={`learn-lg ${vars({ '--m': g.ink })}`}>
            <p className="learn-lh">
              <i />
              {g.model}
            </p>
            {g.systems.map((s) => (
              <a
                key={s.id}
                ref={(el) => {
                  if (el) options.current.set(s.id, el);
                  else options.current.delete(s.id);
                }}
                role="option"
                data-prover={s.id}
                aria-selected={s.id === current ? 'true' : 'false'}
                href={url(hrefOf(s.id))}
                onClick={(e) => {
                  e.preventDefault();
                  close(true);
                  go(hrefOf(s.id), { replace: true });
                }}
              >
                <b>{s.name}</b>
                <Standing passed={s.passed} standing={s.standing} />
              </a>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
