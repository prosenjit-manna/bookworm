// Cart, pricing and gift-point operations. The server cart is priced by the API
// (BR-03); mutations return the whole Cart so Apollo updates it in the cache.
// FR-CRT-01..04, FR-CHK-03, FR-ORD-08, FR-ORD-09

import { gql, type TypedDocumentNode } from '@apollo/client';
import type { CartLine, PriceSummary } from '../../types';
import { BOOK_FIELDS, toBook, type RawBook } from './catalog';

export const PRICE_FIELDS = gql`
  fragment PriceFields on PriceSummary {
    itemCount
    subtotal
    taxRatePercent
    taxAmount
    deliveryCharge
    couponCode
    discountAmount
    pointsRedeemed
    pointsValue
    totalAmount
    pointsToEarn
  }
`;

type Money = 'subtotal' | 'taxRatePercent' | 'taxAmount' | 'deliveryCharge' | 'discountAmount';
export type RawPriceSummary = Omit<PriceSummary, Money | 'pointsValue' | 'totalAmount'> &
  Record<Money | 'pointsValue' | 'totalAmount', string>;

export const toPriceSummary = (p: RawPriceSummary): PriceSummary => ({
  ...p,
  subtotal: Number(p.subtotal),
  taxRatePercent: Number(p.taxRatePercent),
  taxAmount: Number(p.taxAmount),
  deliveryCharge: Number(p.deliveryCharge),
  discountAmount: Number(p.discountAmount),
  pointsValue: Number(p.pointsValue),
  totalAmount: Number(p.totalAmount),
});

const CART_FIELDS = gql`
  ${BOOK_FIELDS}
  ${PRICE_FIELDS}
  fragment CartFields on Cart {
    id
    itemCount
    items {
      id
      quantity
      book {
        ...BookFields
      }
    }
    pricing {
      ...PriceFields
    }
  }
`;

export interface RawCart {
  id: string;
  itemCount: number;
  items: { id: string; quantity: number; book: RawBook }[];
  pricing: RawPriceSummary;
}

export const toCartLines = (cart: RawCart): CartLine[] =>
  cart.items.map((i) => ({ itemId: i.id, book: toBook(i.book), quantity: i.quantity }));

type CartResult<K extends string> = Record<K, RawCart>;

export const CART_QUERY: TypedDocumentNode<CartResult<'cart'>> = gql`
  ${CART_FIELDS}
  query Cart {
    cart {
      ...CartFields
    }
  }
`;

/** Gift points the user can redeem. FR-ORD-09 */
export const WALLET_QUERY: TypedDocumentNode<{ wallet: { pointsBalance: number } }> = gql`
  query Wallet {
    wallet {
      pointsBalance
    }
  }
`;

/** A guest cart book, to refresh the copy kept in the browser. */
export const BOOK_BY_ID_QUERY: TypedDocumentNode<{ book: RawBook | null }, { id: string }> = gql`
  ${BOOK_FIELDS}
  query BookById($id: ID!) {
    book(id: $id) {
      ...BookFields
    }
  }
`;

export const ADD_TO_CART_MUTATION: TypedDocumentNode<
  CartResult<'addToCart'>,
  { bookId: string; quantity: number }
> = gql`
  ${CART_FIELDS}
  mutation AddToCart($bookId: ID!, $quantity: Int!) {
    addToCart(bookId: $bookId, quantity: $quantity) {
      ...CartFields
    }
  }
`;

/** A quantity of 0 removes the item. FR-ORD-02 */
export const UPDATE_CART_ITEM_MUTATION: TypedDocumentNode<
  CartResult<'updateCartItem'>,
  { itemId: string; quantity: number }
> = gql`
  ${CART_FIELDS}
  mutation UpdateCartItem($itemId: ID!, $quantity: Int!) {
    updateCartItem(itemId: $itemId, quantity: $quantity) {
      ...CartFields
    }
  }
`;

export const REMOVE_CART_ITEM_MUTATION: TypedDocumentNode<
  CartResult<'removeCartItem'>,
  { itemId: string }
> = gql`
  ${CART_FIELDS}
  mutation RemoveCartItem($itemId: ID!) {
    removeCartItem(itemId: $itemId) {
      ...CartFields
    }
  }
`;

/** Moves the guest cart from the browser into the user's cart after login. */
export const MERGE_GUEST_CART_MUTATION: TypedDocumentNode<
  CartResult<'mergeGuestCart'>,
  { items: { bookId: string; quantity: number }[] }
> = gql`
  ${CART_FIELDS}
  mutation MergeGuestCart($items: [CartItemInput!]!) {
    mergeGuestCart(items: $items) {
      ...CartFields
    }
  }
`;

export const APPLY_COUPON_MUTATION: TypedDocumentNode<
  CartResult<'applyCoupon'>,
  { code: string }
> = gql`
  ${CART_FIELDS}
  mutation ApplyCoupon($code: String!) {
    applyCoupon(code: $code) {
      ...CartFields
    }
  }
`;

export const REMOVE_COUPON_MUTATION: TypedDocumentNode<CartResult<'removeCoupon'>> = gql`
  ${CART_FIELDS}
  mutation RemoveCoupon {
    removeCoupon {
      ...CartFields
    }
  }
`;

/** Points to use on this order (0 = none). Too many gives POINTS_LIMIT_EXCEEDED with maxPoints. */
export const SET_POINTS_MUTATION: TypedDocumentNode<
  CartResult<'setPointsToRedeem'>,
  { points: number }
> = gql`
  ${CART_FIELDS}
  mutation SetPointsToRedeem($points: Int!) {
    setPointsToRedeem(points: $points) {
      ...CartFields
    }
  }
`;
