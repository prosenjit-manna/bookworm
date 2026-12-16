// Admin Console: every customer's orders (T-11.3, FR-ADM-04) and fulfilment (T-11.4,
// FR-ADM-05). Enum values arrive in
// upper case from the API and are lower-cased here, like the shop's order mappers.

import { gql, type TypedDocumentNode } from '@apollo/client';
import type { OrderStatus, PriceSummary, ShipmentStatus } from '../../types';
import { PRICE_FIELDS, toPriceSummary, type RawPriceSummary } from './cart';

export type PaymentMethod = 'credit_card' | 'debit_card' | 'upi' | 'paypal' | 'skipped';
export type PaymentStatus = 'initiated' | 'succeeded' | 'failed' | 'refunded';
export type { ShipmentStatus };
export type OrderEventType =
  | 'placed'
  | 'payment_failed'
  | 'paid'
  | 'payment_skipped'
  | 'confirmed'
  | 'packed'
  | 'shipped'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled'
  | 'return_requested'
  | 'refunded';
export type OrderCanceller = 'customer' | 'store';
export type AdminOrderSort = 'newest' | 'oldest' | 'total_high' | 'total_low';

export interface AdminCustomer {
  id: string;
  firstName: string;
  lastName: string | null;
  email: string;
  phoneCode: string | null;
  phone: string | null;
}

export interface AdminPayment {
  id: string;
  method: PaymentMethod;
  status: PaymentStatus;
  amount: number;
  cardBrand: string | null;
  cardLast4: string | null;
  upiId: string | null;
  failureReason: string | null;
  paidAt: string | null;
  refundAmount: number | null;
  refundedAt: string | null;
}

export interface AdminOrderRow {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  placedAt: string;
  customer: AdminCustomer | null;
  pricing: PriceSummary;
  /** The latest payment attempt, if any. */
  payment: AdminPayment | null;
}

export interface AdminOrderDetail extends AdminOrderRow {
  confirmedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  /** Who cancelled: the customer or the store (an admin). T-11.5 */
  cancelledBy: OrderCanceller | null;
  shippingAddress: {
    firstName: string;
    lastName: string | null;
    email: string;
    phoneCode: string;
    phone: string;
    line1: string;
    line2: string | null;
    city: string;
    state: string;
    pin: string;
    country: string;
  };
  items: {
    id: string;
    title: string;
    authorName: string;
    formatName: string;
    coverUrl: string | null;
    unitPrice: number;
    quantity: number;
    lineTotal: number;
    estimatedDeliveryDate: string | null;
    /** Shop page of the book, if it is still in the catalogue. */
    bookSlug: string | null;
  }[];
  payments: AdminPayment[];
  shipments: {
    id: string;
    direction: 'forward' | 'return';
    status: ShipmentStatus;
    carrier: string | null;
    trackingNumber: string | null;
    estimatedDeliveryDate: string | null;
    packedAt: string | null;
    shippedAt: string | null;
    outForDeliveryAt: string | null;
    deliveredAt: string | null;
    /** The only step the API accepts next; null when finished or cancelled. BR-09 */
    nextStatus: ShipmentStatus | null;
  }[];
  timeline: { type: OrderEventType; at: string; note: string | null }[];
}

// ---- GraphQL ---------------------------------------------------------------------

const ADMIN_ORDER_ROW_FIELDS = gql`
  ${PRICE_FIELDS}
  fragment AdminOrderRowFields on Order {
    id
    orderNumber
    status
    placedAt
    customer {
      id
      firstName
      lastName
      email
      phoneCode
      phone
    }
    pricing {
      ...PriceFields
    }
    payments {
      id
      method
      status
      amount
      cardBrand
      cardLast4
      upiId
      failureReason
      paidAt
      refundAmount
      refundedAt
    }
  }
`;

type RawPayment = Omit<AdminPayment, 'method' | 'status' | 'amount' | 'refundAmount'> & {
  method: string;
  status: string;
  amount: string;
  refundAmount: string | null;
};

interface RawOrderRow {
  id: string;
  orderNumber: string;
  status: string;
  placedAt: string;
  customer: AdminCustomer | null;
  pricing: RawPriceSummary;
  payments: RawPayment[];
}

interface RawOrderDetail extends RawOrderRow {
  confirmedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  cancelledBy: string | null;
  shippingAddress: AdminOrderDetail['shippingAddress'];
  items: (Omit<AdminOrderDetail['items'][number], 'unitPrice' | 'lineTotal' | 'bookSlug'> & {
    unitPrice: string;
    lineTotal: string;
    book: { id: string; slug: string } | null;
  })[];
  shipments: (Omit<AdminOrderDetail['shipments'][number], 'direction' | 'status' | 'nextStatus'> & {
    direction: string;
    status: string;
    nextStatus: string | null;
  })[];
  timeline: { type: string; at: string; note: string | null }[];
}

export interface AdminOrdersVariables {
  filter: {
    status?: string;
    from?: string;
    to?: string;
    search?: string;
  };
  sort: string;
  page: { page: number; pageSize: number };
}

interface PageInfo {
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

/** Every customer's orders with filters, sort and page. FR-ADM-04 */
export const ADMIN_ORDERS_QUERY: TypedDocumentNode<
  { adminOrders: { items: RawOrderRow[]; pageInfo: PageInfo } },
  AdminOrdersVariables
> = gql`
  ${ADMIN_ORDER_ROW_FIELDS}
  query AdminOrders($filter: AdminOrderFilter, $sort: AdminOrderSort, $page: PageInput) {
    adminOrders(filter: $filter, sort: $sort, page: $page) {
      items {
        ...AdminOrderRowFields
      }
      pageInfo {
        page
        pageSize
        totalCount
        totalPages
      }
    }
  }
`;

const ADMIN_ORDER_DETAIL_FIELDS = gql`
  ${ADMIN_ORDER_ROW_FIELDS}
  fragment AdminOrderDetailFields on Order {
    ...AdminOrderRowFields
    confirmedAt
    cancelledAt
    cancelReason
    cancelledBy
    shippingAddress {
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
    }
    items {
      id
      title
      authorName
      formatName
      coverUrl
      unitPrice
      quantity
      lineTotal
      estimatedDeliveryDate
      book {
        id
        slug
      }
    }
    shipments {
      id
      direction
      status
      carrier
      trackingNumber
      estimatedDeliveryDate
      packedAt
      shippedAt
      outForDeliveryAt
      deliveredAt
      nextStatus
    }
    timeline {
      type
      at
      note
    }
  }
`;

/** One order with everything the detail page shows. FR-ADM-04 */
export const ADMIN_ORDER_QUERY: TypedDocumentNode<
  { adminOrder: RawOrderDetail | null },
  { id: string }
> = gql`
  ${ADMIN_ORDER_DETAIL_FIELDS}
  query AdminOrder($id: ID!) {
    adminOrder(id: $id) {
      ...AdminOrderDetailFields
    }
  }
`;

/**
 * Moves a delivery shipment to its next step (BR-09) and returns the whole order, so the
 * detail page (status, shipment, timeline) updates from the cache. FR-ADM-05
 */
export const ADMIN_UPDATE_SHIPMENT_MUTATION: TypedDocumentNode<
  { adminUpdateShipment: RawOrderDetail },
  { shipmentId: string; status: string; carrier?: string; trackingNumber?: string }
> = gql`
  ${ADMIN_ORDER_DETAIL_FIELDS}
  mutation AdminUpdateShipment(
    $shipmentId: ID!
    $status: ShipmentStatus!
    $carrier: String
    $trackingNumber: String
  ) {
    adminUpdateShipment(
      shipmentId: $shipmentId
      status: $status
      carrier: $carrier
      trackingNumber: $trackingNumber
    ) {
      ...AdminOrderDetailFields
    }
  }
`;

/**
 * Cancels an order that has not shipped, also after the customer's cancel window, with a
 * reason (BR-08 undo: refund, stock, coupon, gift points). Returns the whole order. FR-ADM-06
 */
export const ADMIN_CANCEL_ORDER_MUTATION: TypedDocumentNode<
  { adminCancelOrder: RawOrderDetail },
  { orderId: string; reason: string }
> = gql`
  ${ADMIN_ORDER_DETAIL_FIELDS}
  mutation AdminCancelOrder($orderId: ID!, $reason: String!) {
    adminCancelOrder(orderId: $orderId, reason: $reason) {
      ...AdminOrderDetailFields
    }
  }
`;

// ---- Mappers ---------------------------------------------------------------------

const lower = <T extends string>(value: string) => value.toLowerCase() as T;

const toPayment = (p: RawPayment): AdminPayment => ({
  ...p,
  method: lower<PaymentMethod>(p.method),
  status: lower<PaymentStatus>(p.status),
  amount: Number(p.amount),
  refundAmount: p.refundAmount === null ? null : Number(p.refundAmount),
});

export const toAdminOrderRow = (o: RawOrderRow): AdminOrderRow => ({
  id: o.id,
  orderNumber: o.orderNumber,
  status: lower<OrderStatus>(o.status),
  placedAt: o.placedAt,
  customer: o.customer,
  pricing: toPriceSummary(o.pricing),
  payment: o.payments.length ? toPayment(o.payments.at(-1)!) : null,
});

export const toAdminOrderDetail = (o: RawOrderDetail): AdminOrderDetail => ({
  ...toAdminOrderRow(o),
  confirmedAt: o.confirmedAt,
  cancelledAt: o.cancelledAt,
  cancelReason: o.cancelReason,
  cancelledBy: o.cancelledBy ? lower<OrderCanceller>(o.cancelledBy) : null,
  shippingAddress: o.shippingAddress,
  items: o.items.map(({ book, ...i }) => ({
    ...i,
    unitPrice: Number(i.unitPrice),
    lineTotal: Number(i.lineTotal),
    bookSlug: book?.slug ?? null,
  })),
  payments: o.payments.map(toPayment),
  shipments: o.shipments.map((s) => ({
    ...s,
    direction: lower<'forward' | 'return'>(s.direction),
    status: lower<ShipmentStatus>(s.status),
    nextStatus: s.nextStatus ? lower<ShipmentStatus>(s.nextStatus) : null,
  })),
  timeline: o.timeline.map((e) => ({ ...e, type: lower<OrderEventType>(e.type) })),
});
