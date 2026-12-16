import { createContext } from 'react';
import type { Book, CartLine, PriceSummary } from '../types';

/** Cart actions resolve to an error message, or null when they worked. */
type CartAction = Promise<string | null>;

export interface CartState {
  lines: CartLine[];
  /** True while the logged-in user's cart is loading for the first time. */
  loading: boolean;
  /** Sum of quantities, for the header badge. FR-CRT-02 */
  itemCount: number;
  /** Server pricing when logged in; an estimate without coupon or points for guests. */
  pricing: PriceSummary;
  /** Gift points the user can redeem (0 for guests, BR-04). */
  pointsBalance: number;
  usePoints: boolean;
  addToCart: (book: Book, quantity?: number) => CartAction;
  /** A quantity of 0 removes the line. FR-CRT-03 */
  setQuantity: (line: CartLine, quantity: number) => CartAction;
  /** FR-CRT-04 */
  removeFromCart: (line: CartLine) => CartAction;
  /** FR-ORD-08 (needs a login) */
  applyCoupon: (code: string) => CartAction;
  removeCoupon: () => CartAction;
  /** Uses as many points as allowed, or none. FR-ORD-09 */
  setUsePoints: (value: boolean) => CartAction;
}

export const CartContext = createContext<CartState | null>(null);
