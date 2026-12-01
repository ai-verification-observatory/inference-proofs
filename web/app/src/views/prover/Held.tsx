/* The card held beside the data sheet, with its two buttons: turn it over, see it side by side. The card is the landing
   place of a card's flight from the table (<button data-key="card:<id>">, in place from the page's first drawing);
   pointing at a part of it lights that part's rows on the page (onPart), a click on a part leads there (onClick). */
import type { MouseEvent, Ref } from 'react';
import { side as sideAddr } from '../../app/addr';
import type { BoardSystem } from '../../app/board';
import { A } from '../../frame/link';
import { ProverCard } from '../../frame/ProverCard';
import { TurnIcon } from '../../frame/pieces';

export function Held({
  s,
  back,
  mark,
  onPart,
  onCard,
  onTurn,
  acts,
  any,
}: {
  s: BoardSystem;
  back: boolean;
  mark: string | null;
  onPart: (part: string | null) => void;
  onCard: (e: MouseEvent<HTMLButtonElement>) => void;
  onTurn: () => void;
  acts: Ref<HTMLDivElement>;
  /* another prover on the board: side by side has someone to show */
  any: boolean;
}) {
  const others = s.rungRef.systems.filter((x) => x.id !== s.id);
  const sib = others.length === 1 ? others[0] : undefined;
  return (
    <>
      <ProverCard
        system={s}
        size="hand"
        open={false}
        side={back ? 'back' : 'front'}
        mark={mark}
        onPart={onPart}
        onClick={onCard}
        data-autofocus=""
      />
      <div className="prover-acts" ref={acts}>
        <button className="btn" type="button" data-turn="" aria-pressed={back} onClick={onTurn}>
          <TurnIcon />
          <span>Turn over</span>
        </button>
        <A className="btn" data-pair="" hidden={!any} href={sideAddr(s.id, sib ? sib.id : null)}>
          {sib ? `Side by side with ${sib.name}` : 'Side by side'}
        </A>
      </div>
    </>
  );
}
