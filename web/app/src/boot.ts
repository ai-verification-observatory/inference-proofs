/* The script of the head, run before the body is drawn (vite/plugin.ts builds it as a file of its own and writes it
   first in the head of every page): it names the engine on <html>, so a fitted size takes the engine's own value from
   the first paint (lib/engine.ts, lib/vars.ts), and marks an address the prerender did not write as it is shown, so
   that nothing is painted until the client has drawn it (app/fresh.ts). */
import { markDrawing } from './app/fresh';
import { markEngine } from './lib/engine';

markEngine(document, navigator.userAgent);
markDrawing(document, window);
