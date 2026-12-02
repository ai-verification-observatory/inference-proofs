/* What a view holds of a card it draws (ref): the card, its control, and the element of a part of its print. */
export type CardHandle = {
  /* the card (the element that carries its key and its moves), once drawn */
  readonly el: HTMLElement | null;
  /* the keyboard's focus to the card's control, the page left where it is */
  focus(): void;
  /* the element of a part of the print on the side that is up (or on either side), to measure, to lead a line to */
  part(name: string, anySide?: boolean): HTMLElement | null;
};
