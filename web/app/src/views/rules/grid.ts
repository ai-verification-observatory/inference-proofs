/* the row of an item's grid a piece stands on (rules.css reads --rules-gr) */
import { vars } from '../../lib/vars';

export const gridRow = (n: number): string => vars({ '--rules-gr': n });
