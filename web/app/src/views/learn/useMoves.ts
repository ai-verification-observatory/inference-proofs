/* What a move to another screen of Learn does, after it is drawn: the card printed part by part (one step forward lays
   its part and its figure flies there; any other move prints at once), the card turned, the part pointed at, the
   drawing's entrance, what explains a step arriving, the focus kept. Back, Forward, a reload or a resize put the screen
   back as it was: nothing plays (frame().still).

   A screen is its kind, its step and its prover; the side and the rule are of the same screen. */
import { type RefObject, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import type { BoardSystem } from '../../app/board';
import { useLayout } from '../../app/layout';
import { reveal } from '../../app/motion';
import { go } from '../../app/nav';
import { frame, useFrame } from '../../app/store';
import { type CardHandle, partSide, type World } from '../../card';
import { reduced } from '../../lib/media';
import { useTimeout } from '../../lib/time';
import type { Play } from './Drawing';
import { oneColumn } from './focus';
import type { Ctx } from './kinds';
import { type Places, type Press, restart } from './press';
import type { Screen, Side } from './screen';
import type { Steps } from './steps';

/* what waits for the card to be drawn: a part to print (laid, its figure flown), or a screen put back at once */
type Pending = { k: 'print'; part: string; also: readonly string[]; side: Side; turned: boolean } | { k: 'still' };
type Was = { key: string; sc: Screen; id: string; side: Side; open: boolean };
/* when the lines of the texts arrive (their delay and their spread): both texts in turn, or the reply alone */
const TEXTS: Readonly<Record<'both' | 'write' | 'none', Pick<Play, 'prompt' | 'reply'>>> = {
  both: { prompt: ['0s', '.13s'], reply: ['.13s', '.14s'] },
  write: { reply: ['0s', '.27s'] },
  none: {},
};

type Args = {
  S: Steps;
  w: World;
  c: Ctx;
  sys: BoardSystem;
  sc: Screen;
  /* the side the address asks for, the rule open, this screen's address for another side or rule */
  sd: Side;
  open: boolean;
  same(side: Side, open: boolean): string;
  /* the figure the step's call prints, to roll from on another prover */
  hero: string | null;
  press: Press;
  places(): Places;
  card: RefObject<CardHandle | null>;
  draw: RefObject<HTMLDivElement | null>;
  head: RefObject<HTMLDivElement | null>;
  refocus(acted: boolean): void;
};

export type Moves = {
  side: Side;
  /* the parts printed, or null for the whole card */
  printed: readonly string[] | null;
  mark: string | null;
  play: (Play & { key: string }) | null;
  still: boolean;
  /* when the last step was shown (performance.now()) */
  shownAt(): number;
  turn(): void;
  pointAt(part: string | null): void;
};

export function useMoves(a: Args): Moves {
  const { S, w, c, sys, sc, sd, open, press } = a;
  const item = { kind: 'prover' as const, data: sys };
  const st = sc.k === 'hub' ? null : sc.st;
  const [side, setSideS] = useState<Side>(sd);
  const sideNow = useRef<Side>(sd);
  const setSide = (v: Side): void => {
    sideNow.current = v;
    setSideS(v);
  };
  const [printed, setPrinted] = useState<readonly string[] | null>(() => (sc.k === 'step' ? S.printedAt(sc.i) : null));
  const markOf = (name: string | null | undefined, sv: Side): string | null =>
    name && partSide(w, item, name, sv, 'hand') === sv ? name : null;
  const [mark, setMark] = useState<string | null>(() =>
    sc.k === 'step' ? markOf(sc.st.part ?? sc.st.mark, sd) : null,
  );
  const [play, setPlay] = useState<(Play & { key: string }) | null>(null);
  const [still, setStill] = useState(true);
  const [pending, setPending] = useState<Pending | null>(null);
  const was = useRef<Was | null>(null);
  const heroWas = useRef<string | null>(null);
  const finalAt = useRef(0);
  const later = useTimeout();
  const pointAt = (name: string | null | undefined, sv: Side = sideNow.current): void => setMark(markOf(name, sv));
  const settle = (): void => {
    later.cancel();
    press.settle();
  };

  /* one step forward lays its part; any other move prints at once */
  function layPrint(k: number, animate: boolean, wasI: number): void {
    const s0 = S.list[k];
    if (!s0) return;
    const now = S.printedAt(k);
    const fresh =
      animate &&
      wasI >= 0 &&
      wasI < k &&
      S.from(wasI, 1, c) === k &&
      !!s0.part &&
      sd === S.sideAt(k) &&
      !reduced() &&
      !frame().still;
    if (!fresh || !s0.part) {
      setPrinted(now);
      setSide(sd);
      pointAt(s0.part ?? s0.mark, sd);
      return;
    }
    /* the card turns if the print is on its other side; the part is laid once it is drawn */
    setMark(null);
    const turned = sideNow.current !== sd;
    setSide(sd);
    setPrinted(now);
    setPending({ k: 'print', part: s0.part, also: s0.also ?? [], side: sd, turned });
  }
  /* the card arrives whole (from the hub, from another place): the steps take back what they have not printed yet,
     from the foot of the side up, in four stages 40 ms apart */
  function unprint(k: number, delay: number): void {
    const s0 = S.list[k];
    const el = a.card.current?.el ?? null;
    if (!s0 || !el) return;
    const keep = S.printedAt(k);
    const upl = press.unprintOrder(el, new Set(keep), sideNow.current);
    const n = Math.min(4, upl.length);
    setPrinted(null);
    setMark(null);
    const stage = (j: number): void => {
      if (j > n) {
        setPrinted(keep);
        pointAt(s0.part ?? s0.mark);
        return;
      }
      setPrinted([...keep, ...upl.slice(Math.ceil((upl.length * j) / n))]);
      later.start(() => stage(j + 1), 40);
    };
    later.start(() => stage(1), delay);
  }

  const key = `${sc.k}/${sc.i}/${sys.id}`;
  const onScreen = useEffectEvent((key: string, sd: Side, open: boolean) => {
    const w0 = was.current;
    const fr = frame();
    const how = fr.how;
    const animate = w0 != null && how.kind !== 'pop' && !fr.still;
    /* this very screen asked again (a turn, the rule opened or closed, its own link): only the side is touched */
    if (w0 && w0.key === key) {
      if (w0.side !== sd) {
        w0.side = sd;
        if (sideNow.current !== sd) {
          setSide(sd);
          setMark(null);
        }
        if (sc.k === 'step' && !animate) pointAt(sc.st.part ?? sc.st.mark, sd);
      }
      w0.open = open;
      return;
    }
    settle();
    useFrame.setState({ walked: sys.id });
    was.current = { key, sc, id: sys.id, side: sd, open };
    const moved = !w0 || w0.sc.k !== sc.k || w0.sc.i !== sc.i;
    const swapped = !w0 || w0.id !== sys.id;
    const dir = w0?.sc.k === 'step' && sc.k === 'step' ? sc.i - w0.sc.i : 1;
    if (sc.k === 'final' && w0?.sc.k !== 'final') finalAt.current = performance.now();
    /* a step starts at its top; a screen put back is left to the frame. The page moves first: what flies to the card
       is then measured where it will be seen */
    if (moved && w0 && !(how.kind === 'pop' && how.y != null) && scrollY > 0) window.scrollTo(0, 0);
    if (w0 && swapped) setMark(null);
    const below = a.places().below;
    if (sc.k === 'hub') {
      setStill(true);
      setPlay(null);
      setPrinted(null);
      setMark(null);
      setSide(sd);
      if (animate && w0?.sc.k !== 'hub')
        reveal([...(a.head.current?.children ?? []), ...(below?.querySelectorAll('.learn-chapters > li') ?? [])], {
          stagger: 24,
          y: 8,
        });
    } else if (sc.k === 'final') {
      setPrinted(null);
      setMark(null);
      setSide(sd);
      if (animate && (moved || swapped))
        reveal([...(below?.querySelectorAll('.learn-finalp, .learn-srcs li') ?? [])], { stagger: 22, y: 6 });
    } else {
      const s0 = sc.st;
      const anim = animate && (moved || swapped);
      /* the drawing: put back as it was (Back, a reload), at rest from its first frame; else its entrance */
      const quiet = !anim || reduced() || frame().still;
      setStill(quiet);
      setPlay(null);
      if (!quiet) {
        restart(a.draw.current);
        /* the lines of a text arrive in reading order: each 180 ms, the last one starting within 280 ms of the first */
        setPlay({
          key: `${sc.i}/${sys.id}`,
          born: dir > 0 ? (s0.born ?? []) : [],
          scan: !!s0.scan,
          ...TEXTS[s0.play ?? 'none'],
        });
      }
      /* another prover on the same step: the step's figure rolls to its new value as the card's does */
      const from = heroWas.current;
      if (anim && w0?.sc.k === 'step' && w0.sc.i === sc.i && w0.id !== sys.id && from != null)
        press.rollHero(below, from);
      /* the sentence and its figure are there at once; what explains them follows */
      if (anim && !(w0?.sc.k === 'step' && w0.sc.i === sc.i))
        reveal(below?.querySelectorAll('.learn-terms, .learn-means, .learn-note, .learn-why, .learn-deep'), {
          stagger: 26,
          y: 8,
        });
      /* from the hub, or from another place: the card is whole when it lands, then the steps take back what they have
         not printed */
      const lands =
        !reduced() &&
        !frame().still &&
        ((animate && w0?.sc.k === 'hub' && !swapped) || (!w0 && !!fr.from && !oneColumn()));
      if (lands) {
        setSide(sd);
        unprint(sc.i, w0 ? 60 : 420);
      } else layPrint(sc.i, animate && moved && !swapped && w0?.sc.k === 'step', w0?.sc.i ?? -1);
    }
    heroWas.current = a.hero;
    if (!animate) setPending({ k: 'still' });
    a.refocus(animate && (moved || swapped));
  });
  useLayoutEffect(() => {
    onScreen(key, sd, open);
  }, [key, sd, open]);

  /* the second phase of a move: the card has taken its print */
  const onDrawn = useEffectEvent((p: Pending) => {
    const pl = a.places();
    press.noWipe(pl.card);
    if (p.k === 'still') return;
    const ms = press.print(pl, p.part, p.also, p.side, p.turned);
    later.start(() => pointAt(p.part, p.side), ms);
  });
  useLayoutEffect(() => {
    if (pending) onDrawn(pending);
  }, [pending]);

  /* the window changed size, or the faces landed: the same screen is laid out again in that frame, still */
  useLayout(() => {
    setStill(true);
    setPlay(null);
  });

  return {
    side,
    printed,
    mark,
    play: play && play.key === `${sc.i}/${sys.id}` ? play : null,
    still,
    shownAt: () => finalAt.current,
    /* a turn changes this screen, not the place: the address is replaced, with the side that is up */
    turn() {
      settle();
      const nsd: Side = sideNow.current === 'back' ? 'front' : 'back';
      setMark(null);
      setSide(nsd);
      go(a.same(nsd, was.current?.open ?? false), { replace: true });
      const part = st ? (st.part ?? st.mark) : null;
      if (part) later.start(() => pointAt(part, nsd), 380);
    },
    pointAt: (part) => pointAt(part),
  };
}
