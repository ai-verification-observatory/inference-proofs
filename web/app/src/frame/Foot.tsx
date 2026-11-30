/* The foot line (core.js `foot`): whose site this is, on every page; then what the build says about its own data (a
   preview names itself in place of the release its figures are not), or the release. And the same note under the bar on
   a phone, where the bar has no room for its tag (base.css shows it at 760 px and under). */
import type { IP } from '../data/ip';
import type { Note } from '../data/note';
import type { View } from '../data/view';
import { A } from './link';
import { NoteTag } from './pieces';

export function Foot({ ip, view, note }: { ip: IP; view: View; note: Note }) {
  return (
    <footer className="foot" id="foot">
      <b className="foot-name d">Inference Proofs</b>
      {note?.text ? <span className="foot-note">{note.text}</span> : null}
      <span className="foot-rest">
        <span>
          {note?.tag ? note.tag : `Release ${ip.release.id}`}, runs to {ip.release.date}
        </span>
        <span>{view.licence}</span>
        <A className="lnk" href="/about">
          Who runs it
        </A>
        <A className="lnk" href="/autoresearch">
          Autoresearch
        </A>
      </span>
    </footer>
  );
}

export function NoteLine({ note }: { note: Note }) {
  return (
    <p className="note" id="note" hidden={!note?.text}>
      {note?.text ? (
        <>
          <NoteTag note={note} />
          <span>{note.text}</span>
        </>
      ) : null}
    </p>
  );
}
