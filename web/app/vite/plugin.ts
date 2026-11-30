/* The cards' Vite plugin.
   Dev: serves the data files at <base>data/ and the site's faces and icons at /fonts/ and /og/, as the deployment does.
   Build: once the client bundle is written, builds the server entry (src/entry-server.tsx), then writes every address
   of the app as its own HTML (prerender.ts), and copies the data files beside them. */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build, type Plugin } from 'vite';
import { prerender, type ServerEntry } from './prerender.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const app = path.resolve(here, '..');
const web = path.resolve(app, '..');

const TYPES: Record<string, string> = {
  '.json': 'application/json',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

type Options = { data: string; out: string; base: string };

function isServerEntry(m: unknown): m is ServerEntry {
  return typeof m === 'object' && m !== null && 'render' in m && 'addresses' in m && 'loadData' in m;
}

export function cards({ data, out, base }: Options): Plugin[] {
  let ssr = false;
  const head: Plugin = {
    name: 'cards:head',
    /* the faces of the site, which every page loads first */
    transformIndexHtml: {
      order: 'post',
      handler: () => [
        { tag: 'link', attrs: { rel: 'icon', href: `${base}../og/icon.svg`, type: 'image/svg+xml' }, injectTo: 'head' },
        {
          tag: 'link',
          attrs: { rel: 'icon', href: `${base}../og/icon-32.png`, sizes: '32x32', type: 'image/png' },
          injectTo: 'head',
        },
        { tag: 'link', attrs: { rel: 'stylesheet', href: `${base}data/fonts.css` }, injectTo: 'head' },
      ],
    },
  };
  const dev: Plugin = {
    name: 'cards:dev',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = decodeURIComponent((req.url ?? '').split('?')[0] ?? '');
        let file: string | null = null;
        if (url.startsWith(`${base}data/`)) file = path.join(data, url.slice(`${base}data/`.length));
        else if (url.startsWith('/fonts/') || url.startsWith('/og/')) file = path.join(web, url);
        if (!file || !existsSync(file)) return next();
        res.setHeader('Content-Type', TYPES[path.extname(file)] ?? 'application/octet-stream');
        res.end(readFileSync(file));
      });
    },
  };
  const pages: Plugin = {
    name: 'cards:prerender',
    apply: 'build',
    configResolved(c) {
      ssr = !!c.build.ssr;
    },
    async closeBundle() {
      if (ssr) return;
      /* the server entry, built apart and thrown away once the pages are written */
      const tmp = path.join(app, 'node_modules', '.cache', 'cards-ssr');
      rmSync(tmp, { recursive: true, force: true });
      await build({
        configFile: path.join(app, 'vite.config.ts'),
        logLevel: 'warn',
        build: { ssr: 'entry-server.tsx', outDir: tmp, emptyOutDir: true, copyPublicDir: false },
      });
      const entry: unknown = await import(pathToFileURL(path.join(tmp, 'entry-server.js')).href);
      if (!isServerEntry(entry)) throw new Error('entry-server.tsx exports render, addresses and loadData');
      const target = path.join(out, 'data');
      if (path.resolve(target) !== path.resolve(data)) {
        mkdirSync(target, { recursive: true });
        cpSync(data, target, { recursive: true });
      }
      const n = await prerender(entry, { data, out, base });
      rmSync(tmp, { recursive: true, force: true });
      console.log(`cards: ${n} pages written to ${out}`);
    },
  };
  return [head, dev, pages];
}
