/* Layout passes: fn(why) at most once a frame when the window changes size ('resize'), and once when the faces land
   after the first drawing ('fonts'): measure again, lay out again, play nothing (frame().still is true while fn runs).
   The frame relays the window's changes (useLayoutRelay); a view answers them with useLayout. */
import { useEffect } from 'react';
import { fonts, fontsIn } from '../lib/fonts';
import { nextFrame } from '../lib/time';
import { useFrame } from './store';

type Why = 'resize' | 'fonts';

/* a view's answer to each layout pass. An answer that throws is reported, and the others still run. */
export function useLayout(fn: (why: Why) => void): void {
  useEffect(
    () =>
      useFrame.subscribe((s, was) => {
        if (s.layout === was.layout || !s.layout.why) return;
        try {
          fn(s.layout.why);
        } catch (e) {
          reportError(e);
        }
      }),
    [fn],
  );
}

/* the frame: the window resized, the faces landed, relayed once a frame (a pass for the faces wins over a resize) */
export function useLayoutRelay(): void {
  useEffect(() => {
    const frame = nextFrame();
    let why: Why = 'resize';
    let live = true;
    const relay = (w: Why): void => {
      if (w === 'fonts') why = 'fonts';
      if (frame.pending) return;
      frame.start(() => {
        const was = useFrame.getState().still;
        const w2 = why;
        why = 'resize';
        useFrame.setState((s) => ({ still: true, layout: { n: s.layout.n + 1, why: w2 } }));
        useFrame.setState({ still: was });
      });
    };
    const resize = (): void => relay('resize');
    addEventListener('resize', resize);
    if (!fontsIn())
      void fonts().then(() => {
        if (live) relay('fonts');
      });
    return () => {
      live = false;
      frame.cancel();
      removeEventListener('resize', resize);
    };
  }, []);
}
