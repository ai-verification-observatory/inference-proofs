/* The cards' Vite plugin.
   Head: every page loads the faces first, and runs src/boot.ts, built as a classic script of its own, before its body
   is drawn (it keeps an address the prerender did not write unseen until the client draws it: app/fresh.ts).
   Dev: serves the data files at <base>data/, as the deployment does (public/ is Vite's own).
   Build: once the client bundle is written, builds the server entry (src/entry-server.tsx), then writes every address
   of the app as its own HTML (prerender.ts), and copies the data files beside them. */
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build, type Plugin } from 'vite';
import { prerender, type ServerEntry } from './prerender.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const app = path.resolve(here, '..');
const web = path.resolve(app, '..');

type Options = { data: string; out: string; base: string; site: string };

/* src/boot.ts as one classic script (a module script would run after the first paint) */
async function boot(): Promise<string> {
  const r = await build({
    configFile: false,
    logLevel: 'warn',
    build: {
      lib: { entry: path.join(app, 'src', 'boot.ts'), formats: ['iife'], name: 'boot' },
      write: false,
      minify: true,
      target: 'es2022',
    },
  });
  const outs = Array.isArray(r) ? r : [r];
  for (const o of outs) if ('output' in o) for (const c of o.output) if (c.type === 'chunk' && c.isEntry) return c.code;
  throw new Error('src/boot.ts built to nothing');
}

function isServerEntry(m: unknown): m is ServerEntry {
  return typeof m === 'object' && m !== null && 'render' in m && 'addresses' in m && 'loadData' in m && 'unstable' in m;
}

export function cards({ data, out, base, site }: Options): Plugin[] {
  let ssr = false;
  /* the head script's address: <base>boot.js in dev, a file named by its content in a build */
  let bootFile = 'boot.js';
  let bootCode: Promise<string> | null = null;
  let building = false;
  const head: Plugin = {
    name: 'cards:head',
    configResolved(c) {
      building = c.command === 'build' && !c.build.ssr;
    },
    async buildStart() {
      if (!building) return;
      const code = await boot();
      bootFile = `assets/boot-${createHash('sha256').update(code).digest('hex').slice(0, 8)}.js`;
      this.emitFile({ type: 'asset', fileName: bootFile, source: code });
    },
    /* the head script, first; the faces of the site, which every page loads first */
    transformIndexHtml: {
      order: 'post',
      handler: () => [
        { tag: 'script', attrs: { src: `${base}${bootFile}` }, injectTo: 'head-prepend' },
        { tag: 'link', attrs: { rel: 'icon', href: `${base}og/icon.svg`, type: 'image/svg+xml' }, injectTo: 'head' },
        {
          tag: 'link',
          attrs: { rel: 'icon', href: `${base}og/icon-32.png`, sizes: '32x32', type: 'image/png' },
          injectTo: 'head',
        },
        { tag: 'link', attrs: { rel: 'apple-touch-icon', href: `${base}og/icon.png` }, injectTo: 'head' },
        { tag: 'link', attrs: { rel: 'stylesheet', href: `${base}fonts/faces.css` }, injectTo: 'head' },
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
        if (url === `${base}boot.js`) {
          bootCode ??= boot();
          bootCode.then(
            (code) => {
              res.setHeader('Content-Type', 'text/javascript');
              res.end(code);
            },
            (e: unknown) => next(e),
          );
          return;
        }
        if (url.startsWith(`${base}data/`)) file = path.join(data, url.slice(`${base}data/`.length));
        if (!file || !existsSync(file)) return next();
        res.setHeader('Content-Type', 'application/json');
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
      if (!isServerEntry(entry)) throw new Error('entry-server.tsx exports render, addresses, loadData and unstable');
      const target = path.join(out, 'data');
      if (path.resolve(target) !== path.resolve(data)) {
        mkdirSync(target, { recursive: true });
        cpSync(data, target, { recursive: true });
      }
      const n = await prerender(entry, { data, out, base, site, vercel: path.join(web, 'vercel.json') });
      rmSync(tmp, { recursive: true, force: true });
      console.log(`cards: ${n} pages written to ${out}`);
    },
  };
  return [head, dev, pages];
}
