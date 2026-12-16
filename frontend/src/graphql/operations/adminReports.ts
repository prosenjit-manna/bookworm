// Admin Console: sales report (T-11.18, FR-ADM-18). Orders and revenue per day or month for a
// range of store days, and the range's bestsellers. Amounts arrive as Decimal strings.

import { gql, type TypedDocumentNode } from '@apollo/client';

export type ReportGroup = 'day' | 'month';

export interface SalesRow {
  /** First day of the period, YYYY-MM-DD. */
  start: string;
  orders: number;
  sales: number;
  refunds: number;
  revenue: number;
}

export interface ReportBook {
  rank: number;
  title: string;
  copies: number;
  revenue: number;
  book: { id: string; slug: string; coverFrontUrl: string; author: { name: string } } | null;
}

export interface SalesReport {
  from: string;
  to: string;
  groupBy: ReportGroup;
  timezone: string;
  periods: SalesRow[];
  totals: Omit<SalesRow, 'start'>;
  bestsellers: ReportBook[];
}

interface RawAmounts {
  orders: number;
  sales: string;
  refunds: string;
  revenue: string;
}

interface RawReport {
  from: string;
  to: string;
  groupBy: string;
  timezone: string;
  periods: (RawAmounts & { start: string })[];
  totals: RawAmounts;
  bestsellers: {
    title: string;
    copies: number;
    revenue: string;
    book: ReportBook['book'];
  }[];
}

export const ADMIN_SALES_REPORT_QUERY: TypedDocumentNode<
  { adminSalesReport: RawReport },
  { from?: string; to?: string; groupBy: string; bestsellers: number }
> = gql`
  query AdminSalesReport($from: Date, $to: Date, $groupBy: ReportGroup, $bestsellers: Int) {
    adminSalesReport(from: $from, to: $to, groupBy: $groupBy, bestsellers: $bestsellers) {
      from
      to
      groupBy
      timezone
      periods {
        start
        orders
        sales
        refunds
        revenue
      }
      totals {
        orders
        sales
        refunds
        revenue
      }
      bestsellers {
        title
        copies
        revenue
        book {
          id
          slug
          coverFrontUrl
          author {
            id
            name
          }
        }
      }
    }
  }
`;

const amounts = <T extends RawAmounts>({ sales, refunds, revenue, ...rest }: T) => ({
  ...rest,
  sales: Number(sales),
  refunds: Number(refunds),
  revenue: Number(revenue),
});

export const toSalesReport = (r: RawReport): SalesReport => ({
  from: r.from,
  to: r.to,
  timezone: r.timezone,
  groupBy: r.groupBy.toLowerCase() as ReportGroup,
  periods: r.periods.map(amounts),
  totals: amounts(r.totals),
  bestsellers: r.bestsellers.map((b, i) => ({ ...b, rank: i + 1, revenue: Number(b.revenue) })),
});
