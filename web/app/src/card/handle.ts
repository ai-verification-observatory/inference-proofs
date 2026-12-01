/* What a view holds of a card it draws (ref): the button, and the element of a part of its print. */
export type CardHandle = {
  /* the <button>, once drawn */
  readonly el: HTMLButtonElement | null;
  /* the element of a part of the print on the side that is up (or on either side), to measure, to lead a line to */
  part(name: string, anySide?: boolean): HTMLElement | null;
};
