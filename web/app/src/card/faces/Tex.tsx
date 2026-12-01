/* the unprinted side of a card: flat dark stock, and the word that matters as its texture (card.css draws data-t, so
   the rows are no text for a reader of the page) */
export function Tex({ texture }: { texture: string }) {
  return <span className="ipc-tex" aria-hidden="true" data-t={texture} />;
}
