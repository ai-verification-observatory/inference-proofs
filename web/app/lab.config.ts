/* The card's lab: one card at a time, drawn on the server's way (renderToString) and hydrated, for e2e/card.spec.ts.
   npx vite build --config app/lab.config.ts      writes app/e2e/.lab/ (the spec serves it, with app/data and the faces)
   npx vite --config app/lab.config.ts            a dev server at http://127.0.0.1:4441/ (data and fonts served as
                                                  the cards' dev server serves them)
   Not part of the site: when the app's own config builds it (CARDS_LAB=1), this file goes. */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { cards } from './vite/plugin.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, 'e2e', '.lab');

export default defineConfig(({ command }) => ({
  root: path.join(here, 'src', 'lab'),
  base: './',
  /* the faces (public/fonts/), served in dev and copied beside the lab */
  publicDir: path.join(here, 'public'),
  /* in dev, the cards' plugin serves data/ */
  plugins: [
    react(),
    tailwindcss(),
    ...(command === 'serve' ? [cards({ data: path.join(here, 'data'), out, base: '/', site: '' })] : []),
  ],
  build: { outDir: out, emptyOutDir: true, sourcemap: false, target: 'es2022' },
  server: { host: '127.0.0.1', port: 4441, strictPort: true },
}));
