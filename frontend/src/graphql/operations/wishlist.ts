// My Wishlist operations. FR-WSH-01..03, FR-PDP-06

import { gql, type TypedDocumentNode } from '@apollo/client';
import { BOOK_FIELDS, type RawBook } from './catalog';
import { CART_QUERY } from './cart';

export const WISHLIST_QUERY: TypedDocumentNode<{
  wishlist: { id: string; book: RawBook }[];
}> = gql`
  ${BOOK_FIELDS}
  query Wishlist {
    wishlist {
      id
      book {
        ...BookFields
      }
    }
  }
`;

export const ADD_TO_WISHLIST_MUTATION: TypedDocumentNode<
  { addToWishlist: { id: string } },
  { bookId: string }
> = gql`
  mutation AddToWishlist($bookId: ID!) {
    addToWishlist(bookId: $bookId) {
      id
    }
  }
`;

export const REMOVE_FROM_WISHLIST_MUTATION: TypedDocumentNode<
  { removeFromWishlist: boolean },
  { bookId: string }
> = gql`
  mutation RemoveFromWishlist($bookId: ID!) {
    removeFromWishlist(bookId: $bookId)
  }
`;

/** Adds the book to the cart and removes it from the wishlist. */
export const MOVE_WISHLIST_TO_CART_MUTATION: TypedDocumentNode<
  { moveWishlistItemToCart: { id: string } },
  { bookId: string }
> = gql`
  mutation MoveWishlistItemToCart($bookId: ID!) {
    moveWishlistItemToCart(bookId: $bookId) {
      id
    }
  }
`;

/** Queries to refresh after a wishlist change (the cart too, for Move to cart). */
export const wishlistRefetch = [WISHLIST_QUERY, CART_QUERY];
