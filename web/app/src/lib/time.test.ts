import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { timeout } from './time';

describe('timeout', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', globalThis);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('runs the callback once, after its delay', () => {
    const t = timeout();
    const fn = vi.fn();
    t.start(fn, 100);
    expect(t.pending).toBe(true);
    vi.advanceTimersByTime(99);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(t.pending).toBe(false);
  });

  it('a second start replaces the first', () => {
    const t = timeout();
    const a = vi.fn();
    const b = vi.fn();
    t.start(a, 100);
    t.start(b, 50);
    vi.advanceTimersByTime(200);
    expect(a).not.toHaveBeenCalled();
    expect(b).toHaveBeenCalledTimes(1);
  });

  it('cancel stops it', () => {
    const t = timeout();
    const fn = vi.fn();
    t.start(fn, 10);
    t.cancel();
    vi.advanceTimersByTime(100);
    expect(fn).not.toHaveBeenCalled();
    expect(t.pending).toBe(false);
  });
});
