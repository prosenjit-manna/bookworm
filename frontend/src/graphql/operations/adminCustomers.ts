// Admin Console: customers (T-11.13, FR-ADM-13). Accounts with their orders, amount spent
// and gift points; one account with addresses, orders and points history; deactivate and
// reactivate; gift point adjustments (T-11.15, FR-ADM-15). Enum values arrive in upper case
// and are lower-cased here.

import { gql, type TypedDocumentNode } from '@apollo/client';
import type { OrderStatus } from '../../types';

export type AccountRole = 'customer' | 'admin';
export type AccountStatus = 'active' | 'inactive';
export type AdminCustomerSort =
  | 'newest'
  | 'oldest'
  | 'name'
  | 'name_desc'
  | 'orders_high'
  | 'orders_low'
  | 'spent_high'
  | 'spent_low'
  | 'points_high'
  | 'points_low';
export type PointMoveType = 'earn' | 'redeem' | 'reversal' | 'adjustment';

export interface AdminAccount {
  id: string;
  firstName: string;
  lastName: string | null;
  email: string;
  phoneCode: string | null;
  phone: string | null;
  role: AccountRole;
  isActive: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  orderCount: number;
  amountSpent: number;
  pointsBalance: number;
}

export interface AccountAddress {
  id: string;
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
  isDefault: boolean;
}

export interface AccountOrder {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  placedAt: string;
  itemCount: number;
  totalAmount: number;
}

export interface PointMove {
  id: string;
  type: PointMoveType;
  points: number;
  balanceAfter: number;
  note: string | null;
  createdAt: string;
  order: { id: string; orderNumber: string } | null;
}

export interface PageInfo {
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export const accountName = (a: Pick<AdminAccount, 'firstName' | 'lastName'>) =>
  [a.firstName, a.lastName].filter(Boolean).join(' ');

export const accountPhone = (a: Pick<AdminAccount, 'phoneCode' | 'phone'>) =>
  a.phone ? [a.phoneCode, a.phone].filter(Boolean).join(' ') : null;

export const pointMoveLabel: Record<PointMoveType, string> = {
  earn: 'Earned',
  redeem: 'Spent',
  reversal: 'Reversed',
  adjustment: 'Adjusted by the store',
};

// ---- GraphQL ---------------------------------------------------------------------

const ACCOUNT_FIELDS = `id firstName lastName email phoneCode phone role { code } isActive
  createdAt lastLoginAt orderCount amountSpent pointsBalance`;

type RawAccount = Omit<AdminAccount, 'role' | 'amountSpent'> & {
  role: { code: string };
  amountSpent: string;
};

export const toAdminAccount = ({ role, amountSpent, ...a }: RawAccount): AdminAccount => ({
  ...a,
  role: role.code.toLowerCase() as AccountRole,
  amountSpent: Number(amountSpent),
});

export interface AdminCustomersVariables {
  filter: {
    search?: string;
    role?: string;
    status?: string;
    joinedFrom?: string;
    joinedTo?: string;
  };
  sort: string;
  page: { page: number; pageSize: number };
}

export const ADMIN_CUSTOMERS_QUERY: TypedDocumentNode<
  { adminCustomers: { items: RawAccount[]; pageInfo: PageInfo } },
  AdminCustomersVariables
> = gql`
  query AdminCustomers($filter: AdminCustomerFilter, $sort: AdminCustomerSort, $page: PageInput) {
    adminCustomers(filter: $filter, sort: $sort, page: $page) {
      items { ${ACCOUNT_FIELDS} }
      pageInfo { page pageSize totalCount totalPages }
    }
  }
`;

interface RawDetail extends RawAccount {
  addresses: AccountAddress[];
  orders: {
    items: {
      id: string;
      orderNumber: string;
      status: string;
      placedAt: string;
      pricing: { itemCount: number; totalAmount: string };
    }[];
    pageInfo: PageInfo;
  };
  wallet: {
    pointsBalance: number;
    pointsValue: string;
    transactions: {
      items: (Omit<PointMove, 'type'> & { type: string })[];
      pageInfo: PageInfo;
    };
  };
}

export interface AdminAccountDetail extends AdminAccount {
  addresses: AccountAddress[];
  orders: { items: AccountOrder[]; pageInfo: PageInfo };
  pointsValue: number;
  points: { items: PointMove[]; pageInfo: PageInfo };
}

export const ADMIN_CUSTOMER_QUERY: TypedDocumentNode<
  { adminCustomer: RawDetail | null },
  {
    id: string;
    ordersPage: { page: number; pageSize: number };
    pointsPage: { page: number; pageSize: number };
  }
> = gql`
  query AdminCustomer($id: ID!, $ordersPage: PageInput, $pointsPage: PageInput) {
    adminCustomer(id: $id) {
      ${ACCOUNT_FIELDS}
      addresses {
        id firstName lastName email phoneCode phone line1 line2 city state pin country isDefault
      }
      orders(page: $ordersPage) {
        items { id orderNumber status placedAt pricing { itemCount totalAmount } }
        pageInfo { page pageSize totalCount totalPages }
      }
      wallet {
        pointsBalance
        pointsValue
        transactions(page: $pointsPage) {
          items { id type points balanceAfter note createdAt order { id orderNumber } }
          pageInfo { page pageSize totalCount totalPages }
        }
      }
    }
  }
`;

export const toAdminAccountDetail = ({
  addresses,
  orders,
  wallet,
  ...account
}: RawDetail): AdminAccountDetail => ({
  ...toAdminAccount(account),
  addresses,
  orders: {
    pageInfo: orders.pageInfo,
    items: orders.items.map(({ pricing, ...o }) => ({
      ...o,
      status: o.status.toLowerCase() as OrderStatus,
      itemCount: pricing.itemCount,
      totalAmount: Number(pricing.totalAmount),
    })),
  },
  pointsValue: Number(wallet.pointsValue),
  points: {
    pageInfo: wallet.transactions.pageInfo,
    items: wallet.transactions.items.map((t) => ({
      ...t,
      type: t.type.toLowerCase() as PointMoveType,
    })),
  },
});

export const ADMIN_SET_USER_ACTIVE_MUTATION: TypedDocumentNode<
  { adminSetUserActive: { id: string; isActive: boolean } },
  { id: string; active: boolean }
> = gql`
  mutation AdminSetUserActive($id: ID!, $active: Boolean!) {
    adminSetUserActive(id: $id, active: $active) {
      id
      isActive
    }
  }
`;

/** Most points one adjustment may add or remove (the API's limit). FR-ADM-15 */
export const MAX_POINTS_ADJUSTMENT = 100_000;
/** Longest reason for an adjustment (the API's limit). */
export const ADJUST_REASON_MAX = 200;

/**
 * Adds (points > 0) or removes (points < 0) gift points with a reason; the balance never
 * goes below 0 and a ledger entry is written. FR-ADM-15, FR-PAY-07
 */
export const ADMIN_ADJUST_POINTS_MUTATION: TypedDocumentNode<
  { adminAdjustPoints: { id: string; pointsBalance: number } },
  { userId: string; points: number; reason: string }
> = gql`
  mutation AdminAdjustPoints($userId: ID!, $points: Int!, $reason: String!) {
    adminAdjustPoints(userId: $userId, points: $points, reason: $reason) {
      id
      pointsBalance
    }
  }
`;
