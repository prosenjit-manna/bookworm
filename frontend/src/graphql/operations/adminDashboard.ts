// Admin Console dashboard (T-11.12, FR-ADM-03). Days and months come from the API, in the
// store's time zone, so the cards' links filter the same days the figures count.

import { gql, type TypedDocumentNode } from '@apollo/client';
import type { OrderStatus } from '../../types';

export interface DashboardOrder {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  placedAt: string;
  customer: { id: string; firstName: string; lastName: string | null; email: string } | null;
  totalAmount: number;
}

interface SalesBook {
  id: string;
  slug: string;
  coverFrontUrl: string;
  author: { name: string };
}

export interface DashboardBook {
  /** Null if the book no longer exists. */
  book: SalesBook | null;
  /** Copied on the orders. */
  title: string;
  copies: number;
  revenue: number;
}

export interface AdminDashboard {
  today: string;
  monthStart: string;
  ordersToday: number;
  revenueThisMonth: number;
  ordersToShip: number;
  lowStockCount: number;
  lowStockThreshold: number;
  newCustomersThisMonth: number;
  ordersByStatus: { status: OrderStatus; count: number }[];
  latestOrders: DashboardOrder[];
  topBooksThisMonth: DashboardBook[];
}

interface RawDashboard {
  today: string;
  monthStart: string;
  ordersToday: number;
  revenueThisMonth: string;
  ordersToShip: number;
  lowStockCount: number;
  lowStockThreshold: number;
  newCustomersThisMonth: number;
  ordersByStatus: { status: string; count: number }[];
  latestOrders: (Omit<DashboardOrder, 'status' | 'totalAmount'> & {
    status: string;
    pricing: { totalAmount: string };
  })[];
  topBooksThisMonth: {
    book: SalesBook | null;
    title: string;
    copies: number;
    revenue: string;
  }[];
}

export const ADMIN_DASHBOARD_QUERY: TypedDocumentNode<{ adminDashboard: RawDashboard }> = gql`
  query AdminDashboard {
    adminDashboard {
      today
      monthStart
      ordersToday
      revenueThisMonth
      ordersToShip
      lowStockCount
      lowStockThreshold
      newCustomersThisMonth
      ordersByStatus {
        status
        count
      }
      latestOrders {
        id
        orderNumber
        status
        placedAt
        customer {
          id
          firstName
          lastName
          email
        }
        pricing {
          totalAmount
        }
      }
      topBooksThisMonth {
        book {
          id
          slug
          coverFrontUrl
          author {
            name
          }
        }
        title
        copies
        revenue
      }
    }
  }
`;

const lower = <T extends string>(value: string) => value.toLowerCase() as T;

export const toAdminDashboard = (d: RawDashboard): AdminDashboard => ({
  ...d,
  revenueThisMonth: Number(d.revenueThisMonth),
  ordersByStatus: d.ordersByStatus.map((s) => ({ ...s, status: lower<OrderStatus>(s.status) })),
  latestOrders: d.latestOrders.map(({ pricing, ...o }) => ({
    ...o,
    status: lower<OrderStatus>(o.status),
    totalAmount: Number(pricing.totalAmount),
  })),
  topBooksThisMonth: d.topBooksThisMonth.map((b) => ({ ...b, revenue: Number(b.revenue) })),
});
