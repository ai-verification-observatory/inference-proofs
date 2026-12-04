/* The cards' build (web/README.md, "The cards").
   npm run cards:build   the client bundle, then every address prerendered to its own HTML (prerender.ts)
   npm run cards:dev     a dev server at http://127.0.0.1:4440/
   The site is served at / (web/vercel.json); public/ holds the files served as they are (the faces, the icons and
   the share picture, the partners' marks, robots.txt).
   Environment:
     CARDS_SITE  the site's own origin, for its canonical and share addresses, the sitemap and llms.txt;
                 https://www.inferenceproofs.ai by default
     CARDS_DATA  the folder of the data files the pages are drawn from (written by iproofs site data);
                 web/app/data by default, the committed data
     CARDS_OUT   where the site is written; web/app/dist by default */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { cards } from './vite/plugin.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const base = '/';
const site = (process.env['CARDS_SITE'] ?? 'https://www.inferenceproofs.ai').replace(/\/+$/, '');
const data = path.resolve(process.env.CARDS_DATA ?? path.join(here, 'data'));
const out = path.resolve(process.env.CARDS_OUT ?? path.join(here, 'dist'));

export default defineConfig({
  root: path.join(here, 'src'),
  base,
  publicDir: path.join(here, 'public'),
  plugins: [react(), tailwindcss(), cards({ data, out, base, site })],
  build: {
    outDir: out,
    /* the default folder is the build's alone; a folder given (CARDS_OUT) may hold other files, kept */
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
                /node_modules\/(?!@react-spring\/)|\/src\/(app\/(?!engine)|lib\/|data\/|card\/)|\/src\/frame\/(?!FinderList|LostView|find\.)/.test(
                  id,
                )
                  ? 'core'
                  : null,
            },
          ],
        },
      },
    },
  },
  server: { host: '127.0.0.1', port: 4440, strictPort: true },
  test: {
    root: here,
    include: ['src/**/*.test.{ts,tsx}', 'vite/**/*.test.ts'],
    environment: 'node',
    /* the share picture's sheet is read as text (src/share/draw.tsx); every other sheet is left out of the tests */
    css: { include: [/\/share\/share\.css/] },
  },
});
