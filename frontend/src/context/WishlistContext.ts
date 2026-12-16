import { createContext } from 'react';
import type { Book } from '../types';

/** Wishlist actions resolve to an error message, or null when they worked. */
type WishlistAction = Promise<string | null>;

export interface WishlistState {
  /** Saved books, most recently added first. Empty for guests (BR-04). */
  books: Book[];
  loading: boolean;
  error: unknown;
  refetch: () => void;
  has: (bookId: string) => boolean;
  add: (bookId: string) => WishlistAction;
  remove: (bookId: string) => WishlistAction;
  /** Adds the book to the cart and removes it from the wishlist. */
  moveToCart: (bookId: string) => WishlistAction;
}

export const WishlistContext = createContext<WishlistState | null>(null);
