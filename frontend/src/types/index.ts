// Domain types for the frontend: the GraphQL schema (backend/src/graphql/schema.graphql)
// after the mappers in graphql/operations (Decimal strings → numbers, enums → lower case).

export interface Category {
  id: string;
  slug: string;
  name: string;
  /** Slug of the parent category; null for top-level genres like "Fiction". */
  parent: string | null;
}

export interface Author {
  slug: string;
  name: string;
  bio: string | null;
  photoUrl: string | null;
}

export interface Publisher {
  slug: string;
  name: string;
}

export interface BookFormat {
  code: string;
  name: string;
  isDigital: boolean;
}

export interface Language {
  code: string;
  name: string;
}

/** A book as shown on cards and the detail page. */
export interface Book {
  id: string;
  slug: string;
  title: string;
  shortDescription: string;
  price: number;
  coverFrontUrl: string;
  coverBackUrl: string | null;
  author: Author;
  publisher: Publisher | null;
  format: BookFormat;
  language: Language;
  /** Genre tags shown on cards (parents like "Fiction" first). */
  tags: Category[];
  ratingAvg: number;
  ratingCount: number;
  copiesSold: number;
}

export interface Review {
  id: string;
  reviewerName: string;
  rating: number;
  comment: string | null;
}

/** A writer or publisher with the number of books the user can see. FR-CAT-04 */
export interface BrandSummary {
  slug: string;
  name: string;
  photoUrl: string | null;
  bookCount: number;
}

/** Delivery address as edited in the checkout form. */
export interface Address {
  firstName: string;
  lastName: string;
  email: string;
  phoneCode: string;
  phone: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  pin: string;
  country: string;
}

/** One cart line: a server cart item, or a guest line kept in the browser (itemId null). */
export interface CartLine {
  itemId: string | null;
  book: Book;
  quantity: number;
}

export interface PriceSummary {
  itemCount: number;
  subtotal: number;
  taxRatePercent: number;
  taxAmount: number;
  deliveryCharge: number;
  couponCode: string | null;
  discountAmount: number;
  pointsRedeemed: number;
  pointsValue: number;
  totalAmount: number;
  pointsToEarn: number;
}

/** Public store settings from the `storeConfig` query (BRD §17.1), with numbers parsed. */
export interface StoreConfig {
  currency: string;
  defaultCountry: string;
  defaultPhoneCode: string;
  taxRatePercent: number;
  delivery: { freeAbove: number; charge: number; estimateDays: number };
  giftPoints: { earnPer: number; pointValue: number; maxRedeemPercent: number };
  cancelWindowHours: number;
  reviewMaxLength: number;
  allowRegistration: boolean;
  features: { storeAdmin: boolean; returns: boolean };
  /** Temporary (T-5.21): Pay Now confirms the order without a payment gateway. */
  skipPayment: boolean;
  /** Online payment gateways that are on; Pay Now stays disabled while none is (FR-PAY-02). */
  paymentGateways: { paypal: { enabled: boolean; currency: string } };
}

export type OrderStatus =
  | 'pending_payment'
  | 'payment_failed'
  | 'confirmed'
  | 'shipped'
  | 'delivered'
  | 'cancelled'
  | 'returned'
  | 'refunded';

/** Steps of a shipment (BR-09): pending → packed → shipped → out for delivery → delivered. */
export type ShipmentStatus =
  'pending' | 'packed' | 'shipped' | 'out_for_delivery' | 'delivered' | 'cancelled';

/** The order's delivery (forward) shipment as the customer sees it. FR-ADM-05 */
export interface OrderDelivery {
  status: ShipmentStatus;
  carrier: string | null;
  trackingNumber: string | null;
  /** 'YYYY-MM-DD' */
  estimatedDeliveryDate: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
}

/** An order line. Title, author and cover are copied at checkout; `book` is null if removed. */
export interface OrderLine {
  id: string;
  book: Book | null;
  title: string;
  authorName: string;
  coverUrl: string | null;
  quantity: number;
  unitPrice: number;
}

export type OrderCanceller = 'customer' | 'store';

export interface Order {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  items: OrderLine[];
  pricing: PriceSummary;
  placedAt: string;
  confirmedAt: string | null;
  cancellableUntil: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  /** Who cancelled: the customer or the store (an admin); null if not cancelled. T-11.5 */
  cancelledBy: OrderCanceller | null;
  /** Null for unpaid orders and orders with only eBooks (nothing to ship). */
  delivery: OrderDelivery | null;
}

// ---- Auth -------------------------------------------------------------------

export type RoleCode = 'GUEST' | 'CUSTOMER' | 'ADMIN';

/** The logged-in user as returned by `me` / `login`. */
export interface AuthUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string | null;
  role: { code: RoleCode };
}

// ---- Catalogue search -------------------------------------------------------

export type SortOption =
  'relevance' | 'price_asc' | 'price_desc' | 'newest' | 'bestselling' | 'rating';

/** Filter bar values. Kept in the URL query string. FR-CAT-06..08 */
export interface CatalogFilters {
  search: string;
  language: string;
  format: string;
  priceRange: string;
  sort: SortOption;
}
