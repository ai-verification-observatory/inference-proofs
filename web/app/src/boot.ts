/* The script of the head, run before the body is drawn (vite/plugin.ts builds it as a file of its own and writes it
   first in the head of every page): it marks an address the prerender did not write as it is shown, so that nothing
   is painted until the client has drawn it, and takes the mark off if the client fails (app/fresh.ts). */
import { markDrawing } from './app/fresh';

markDrawing(document, window);
