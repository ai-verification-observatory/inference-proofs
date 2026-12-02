// Deployment assets only; committed JSON keeps RFC-0012's canonical serialization.
import { spawnSync } from 'node:child_process';
import { build } from 'esbuild';
import { cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs';

await build({
  entryPoints: ['words.css', 'words.js'], outdir: 'public',
  minify: true, legalComments: 'none',
});
writeFileSync('public/search.json', JSON.stringify(JSON.parse(readFileSync('search.json', 'utf8'))));
// the partners' marks (facts.json `credit.members`), which the home page draws as masks
if (existsSync('members')) cpSync('members', 'public/members', { recursive: true });
// the cards (app/, README.md): on a Vercel deployment (preview or production), when the tree
// holds their data, they are built (every address prerendered) into public/app/ and the address /
// leads to them. Only a preview's / asks search engines not to index it.
const deployment = process.env.VERCEL_ENV;
if ((deployment === 'preview' || deployment === 'production') && existsSync('app/data/ip.json')) {
  const built = spawnSync('npm', ['run', 'cards:build'], {
    stdio: 'inherit', env: { ...process.env, CARDS_OUT: 'public/app', CARDS_BASE: '/app/' },
  });
  if (built.status !== 0) process.exit(built.status ?? 1);
  const robots = deployment === 'preview' ? '<meta name="robots" content="noindex">' : '';
  writeFileSync('public/index.html', '<!doctype html><html lang="en"><meta charset="utf-8">'
    + `${robots}<meta http-equiv="refresh" content="0; url=/app/">`
    + '<title>Inference Proofs</title><a href="/app/">Inference Proofs</a></html>\n');
}
