// Orders, saved addresses and checkout. FR-ORD-01..06, FR-CHK-01..05, FR-CNF-01..04

import { gql, type ApolloCache, type TypedDocumentNode } from '@apollo/client';
import type { Address, Order, OrderCanceller, OrderStatus, ShipmentStatus } from '../../types';
import { BOOK_FIELDS, toBook, type RawBook } from './catalog';
import { PRICE_FIELDS, toPriceSummary, type RawPriceSummary } from './cart';

const ORDER_FIELDS = gql`
  ${BOOK_FIELDS}
  ${PRICE_FIELDS}
  fragment OrderFields on Order {
    id
    orderNumber
    status
    placedAt
    confirmedAt
    cancellableUntil
    cancelledAt
    cancelReason
    cancelledBy
    items {
      id
      title
      authorName
      coverUrl
      unitPrice
      quantity
      book {
        ...BookFields
      }
    }
    pricing {
      ...PriceFields
    }
    shipments {
      id
      direction
      status
      carrier
      trackingNumber
      estimatedDeliveryDate
      shippedAt
      deliveredAt
    }
  }
`;

interface RawShipment {
  id: string;
  direction: string;
  status: string;
  carrier: string | null;
  trackingNumber: string | null;
  estimatedDeliveryDate: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
}

interface RawOrder {
  id: string;
  orderNumber: string;
  status: string;
  placedAt: string;
  confirmedAt: string | null;
  cancellableUntil: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  cancelledBy: string | null;
  items: {
    id: string;
    title: string;
    authorName: string;
    coverUrl: string | null;
    unitPrice: string;
    quantity: number;
    book: RawBook | null;
  }[];
  pricing: RawPriceSummary;
  shipments: RawShipment[];
}

/** The delivery (forward) shipment; return shipments are not shown here. */
const toDelivery = (shipments: RawShipment[]) => {
  const s = shipments.find((x) => x.direction === 'FORWARD');
  if (!s) return null;
  const { id: _id, direction: _direction, ...rest } = s;
  return { ...rest, status: s.status.toLowerCase() as ShipmentStatus };
};

export const toOrder = (o: RawOrder): Order => ({
  id: o.id,
  orderNumber: o.orderNumber,
  status: o.status.toLowerCase() as OrderStatus,
  placedAt: o.placedAt,
  confirmedAt: o.confirmedAt,
  cancellableUntil: o.cancellableUntil,
  cancelledAt: o.cancelledAt,
  cancelReason: o.cancelReason,
  cancelledBy: o.cancelledBy ? (o.cancelledBy.toLowerCase() as OrderCanceller) : null,
  items: o.items.map((i) => ({
    id: i.id,
    book: i.book ? toBook(i.book) : null,
    title: i.title,
    authorName: i.authorName,
    coverUrl: i.coverUrl,
    unitPrice: Number(i.unitPrice),
    quantity: i.quantity,
  })),
  pricing: toPriceSummary(o.pricing),
  delivery: toDelivery(o.shipments),
});

/** My Orders, newest first. FR-ORD-03 */
export const ORDERS_QUERY: TypedDocumentNode<{ orders: { items: RawOrder[] } }> = gql`
  ${ORDER_FIELDS}
  query Orders {
    orders(page: { pageSize: 50 }) {
      items {
        ...OrderFields
      }
    }
  }
`;

/** One order, for the payment and confirmation screens. FR-PAY-01, FR-CNF-01 */
export const ORDER_QUERY: TypedDocumentNode<{ order: RawOrder | null }, { id: string }> = gql`
  ${ORDER_FIELDS}
  query Order($id: ID!) {
    order(id: $id) {
      ...OrderFields
    }
  }
`;

// ---- Addresses ------------------------------------------------------------------

interface RawAddress extends Omit<Address, 'lastName' | 'line2'> {
  id: string;
  lastName: string | null;
  line2: string | null;
  isDefault: boolean;
}

/** Saved addresses for "Use Saved Address". FR-CHK-01 */
export const ADDRESSES_QUERY: TypedDocumentNode<{ addresses: RawAddress[] }> = gql`
  query Addresses {
    addresses {
      id
      firstName
      lastName
      email
      phoneCode
      phone
      line1
      line2
      city
      state
      pin
      country
      isDefault
    }
  }
`;

/** The default saved address (or the first one) in the form's shape, with its ID. */
export function defaultAddress(rows: RawAddress[] | undefined) {
  const a = rows?.find((r) => r.isDefault) ?? rows?.[0];
  if (!a) return null;
  const { id, isDefault: _isDefault, ...fields } = a;
  return {
    id,
    address: { ...fields, lastName: a.lastName ?? '', line2: a.line2 ?? '' } satisfies Address,
  };
}

// ---- Checkout, cancel, Buy It Again ------------------------------------------------

type AddressInput = Omit<Address, 'lastName' | 'line2'> & { lastName?: string; line2?: string };

/** Form values → AddressInput (blank optional fields are left out). */
export const toAddressInput = (a: Address): AddressInput => ({
  ...a,
  lastName: a.lastName.trim() || undefined,
  line2: a.line2.trim() || undefined,
});

/** Creates a PENDING_PAYMENT order from the cart. FR-ORD-01, FR-CHK-01, FR-CHK-04 */
export const CHECKOUT_MUTATION: TypedDocumentNode<
  { checkout: RawOrder },
  { input: { addressId?: string; address?: AddressInput } }
> = gql`
  ${ORDER_FIELDS}
  mutation Checkout($input: CheckoutInput!) {
    checkout(input: $input) {
      ...OrderFields
    }
  }
`;

/** Cancel within the cancel window; the API refunds and reverses points. FR-ORD-06, BR-01 */
export const CANCEL_ORDER_MUTATION: TypedDocumentNode<
  { cancelOrder: RawOrder },
  { orderId: string }
> = gql`
  ${ORDER_FIELDS}
  mutation CancelOrder($orderId: ID!) {
    cancelOrder(orderId: $orderId) {
      ...OrderFields
    }
  }
`;

/** Buy It Again: puts the order's books back in the cart. FR-ORD-04 */
export const BUY_AGAIN_MUTATION: TypedDocumentNode<
  { buyAgain: { id: string } },
  { orderId: string }
> = gql`
  mutation BuyAgain($orderId: ID!) {
    buyAgain(orderId: $orderId) {
      id
    }
  }
`;

/**
 * Pays an order. With storeConfig.skipPayment on (T-5.21) the API confirms it at once and
 * records a SKIPPED payment. FR-PAY-04, FR-ORD-05
 */
export const PAY_ORDER_MUTATION: TypedDocumentNode<
  { payOrder: { success: boolean; message: string | null; order: RawOrder } },
  { orderId: string }
> = gql`
  ${ORDER_FIELDS}
  mutation PayOrder($orderId: ID!) {
    payOrder(input: { orderId: $orderId }) {
      success
      message
      order {
        ...OrderFields
      }
    }
  }
`;

/** Drops cached lists that an order change makes stale, so they load again when shown. */
export function evictOrderLists(cache: ApolloCache) {
  for (const fieldName of ['orders', 'wallet', 'recommendedBooks', 'addresses']) {
    cache.evict({ id: 'ROOT_QUERY', fieldName });
  }
  cache.gc();
}
