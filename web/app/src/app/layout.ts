/* App.onLayout: fn(why) at most once a frame when the window changes size ('resize'), and once when the faces land
   after the first drawing ('fonts'): measure again, lay out again, play nothing (frame().still is true while fn runs). */
import { useEffect, useRef } from 'react';
import { fonts, fontsIn } from '../lib/fonts';
import { useFrame } from './store';

type Fn = (why: 'resize' | 'fonts') => void;
const fns = new Set<{ current: Fn }>();
let raf = 0;
let pending: 'resize' | 'fonts' | null = null;

function relay(why: 'resize' | 'fonts'): void {
  pending = why === 'fonts' || pending === 'fonts' ? 'fonts' : 'resize';
  if (raf) return;
  raf = requestAnimationFrame(() => {
    const w = pending ?? 'resize';
    raf = 0;
    pending = null;
    const was = useFrame.getState().still;
    useFrame.setState({ still: true });
    try {
      for (const f of [...fns]) {
        try {
          f.current(w);
        } catch (e) {
          console.error(e);
        }
      }
    } finally {
      useFrame.setState((s) => ({ still: was, layout: { n: s.layout.n + 1, why: w } }));
    }
  });
}

export function startLayout(): () => void {
  const r = (): void => relay('resize');
  addEventListener('resize', r);
  if (!fontsIn()) void fonts().then(() => relay('fonts'));
  return () => removeEventListener('resize', r);
}

export function useLayout(fn: Fn): void {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    fns.add(ref);
    return () => {
      fns.delete(ref);
    };
  }, []);
}
