import { routes } from '../../utils/routes';

/** One entry of the Admin Console side menu. FR-ADM-02 */
export interface AdminSection {
  /** URL segment under /admin; '' is the dashboard. */
  path: string;
  label: string;
  /** What the screen is for (shown on its page). */
  summary: string;
  /** Tracker task that builds the screen (shown until it is built). */
  task: string;
}

/** Side menu order from BRD §7.13 (FR-ADM-02). */
export const adminSections: AdminSection[] = [
  {
    path: '',
    label: 'Dashboard',
    summary: 'Orders today, revenue this month, orders to ship, low stock and bestsellers.',
    task: 'T-11.12',
  },
  {
    path: 'orders',
    label: 'Orders',
    summary: 'Every order with filters, details, fulfilment and cancellation.',
    task: 'T-11.3',
  },
  {
    path: 'books',
    label: 'Books',
    summary: 'Create and edit books, upload covers, show or hide them in the shop.',
    task: 'T-11.7',
  },
  {
    path: 'inventory',
    label: 'Inventory',
    summary: 'Stock levels, quick edits and low-stock books.',
    task: 'T-11.8',
  },
  {
    path: 'writers',
    label: 'Writers & Publishers',
    summary: 'Writers with bio and photo, and publishers.',
    task: 'T-11.9',
  },
  {
    path: 'categories',
    label: 'Categories',
    summary: 'The category tree, its order and the shop sidebar.',
    task: 'T-11.10',
  },
  {
    path: 'coupons',
    label: 'Coupons',
    summary: 'Discount codes, their limits and usage.',
    task: 'T-11.11',
  },
  {
    path: 'customers',
    label: 'Customers',
    summary: 'Customer accounts, their orders and gift points.',
    task: 'T-11.13',
  },
  {
    path: 'reviews',
    label: 'Reviews',
    summary: 'Hide or show customer reviews.',
    task: 'T-11.16',
  },
  {
    path: 'store',
    label: 'Store',
    summary: 'Stores, catalogs and store policies.',
    task: 'T-11.17',
  },
  {
    path: 'reports',
    label: 'Reports',
    summary: 'Sales and bestsellers for a date range, with CSV export.',
    task: 'T-11.18',
  },
  {
    path: 'settings',
    label: 'Settings',
    summary: 'Store settings from the config file (read-only).',
    task: 'T-11.14',
  },
];

/** Route `handle` for admin pages: the breadcrumb label. */
export interface AdminRouteHandle {
  crumb: string;
}

export const adminSectionUrl = (s: AdminSection) => routes.adminSection(s.path);
