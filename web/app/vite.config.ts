/* The cards' build (web/README.md, "The cards").
   npm run cards:build   the client bundle, then every address prerendered to its own HTML (prerender.ts)
   npm run cards:dev     a dev server at http://127.0.0.1:4440/app/
   Environment:
     CARDS_BASE  the path the app is served under, '/app/' by default ('/' later): never written in the code
     CARDS_DATA  the folder of the data files the pages are drawn from (the build's own, written by iproofs site build);
                 web/app/data by default, the committed preview data
     CARDS_OUT   where the site is written; web/app/dist by default */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { cards } from './vite/plugin.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const base = process.env.CARDS_BASE ?? '/app/';
const data = path.resolve(process.env.CARDS_DATA ?? path.join(here, 'data'));
const out = path.resolve(process.env.CARDS_OUT ?? path.join(here, 'dist'));

export default defineConfig({
  root: path.join(here, 'src'),
  base,
  publicDir: false,
  plugins: [react(), tailwindcss({ optimize: false }), cards({ data, out, base })],
  /* no CSS minifier: lightningcss and esbuild both write rgba(255,255,255,.75) as #ffffffbf, an alpha of 191/255, which
     Firefox draws a level apart from .75 (src/card: the card's comparison with the hand-written one) */
  build: {
    outDir: out,
    /* the default folder is the build's alone; a folder given (CARDS_OUT) also holds the data the site build wrote */
    emptyOutDir: !process.env.CARDS_OUT,
    assetsDir: 'assets',
    sourcemap: false,
    target: 'es2022',
    /* what every page needs (the libraries, the frame, the card, the data's schemas) is one chunk, which compresses
       better than the many the splitting would make of it; each view, the finder's list and the engine of the moves
       (app/engine.ts and react-spring, loaded once the page has loaded) stay apart */
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: (id: string) =>
                /node_modules\/(?!@react-spring\/)|\/src\/(app\/(?!engine)|lib\/|data\/|card\/)|\/src\/frame\/(?!FinderList|LostView)/.test(
                  id,
                )
                  ? 'core'
                  : null,
            },
          ],
        },
      },
    },
    cssMinify: false,
  },
  server: { host: '127.0.0.1', port: 4440, strictPort: true },
  test: { root: here, include: ['src/**/*.test.{ts,tsx}', 'vite/**/*.test.ts'], environment: 'node' },
});
