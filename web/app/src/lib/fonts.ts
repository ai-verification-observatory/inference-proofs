/* The two faces: fonts() resolves when Big Shoulders Display (600 to 900) and Martian Mono (400, 500) are really
   loaded (document.fonts.load; never document.fonts.check, which answers true too early in WebKit). fontsIn() is true
   from then on. On the server they never load: nothing measured there waits for them (lib/measure.ts measures from
   the faces' own tables). */
let promise: Promise<void> | null = null;
let fontsAreIn = false;

export function fonts(): Promise<void> {
  if (typeof document === 'undefined') return Promise.resolve();
  promise ??= Promise.all(
    [
      '600 20px "Big Shoulders Display"',
      '800 20px "Big Shoulders Display"',
      '900 20px "Big Shoulders Display"',
      '400 20px "Martian Mono"',
      '500 20px "Martian Mono"',
    ].map((f) => document.fonts.load(f)),
  ).then(
    () => {
      fontsAreIn = true;
    },
    () => {
      fontsAreIn = true;
    },
  );
  return promise;
}
export const fontsIn = (): boolean => fontsAreIn;
