import { ApolloProvider } from '@apollo/client/react';
import {
  createBrowserRouter,
  Navigate,
  RouterProvider,
  useParams,
  type RouteObject,
} from 'react-router';
import { adminSections, type AdminRouteHandle } from './components/admin/adminSections';
import { RequireAdmin } from './components/auth/RequireAdmin';
import { RequireAuth } from './components/auth/RequireAuth';
import { Layout } from './components/layout/Layout';
import { AuthProvider } from './context/AuthProvider';
import { CartProvider } from './context/CartProvider';
import { StoreConfigProvider } from './context/StoreConfigProvider';
import { WishlistProvider } from './context/WishlistProvider';
import { apolloClient } from './graphql/client';
import { BookDetailsPage } from './pages/BookDetailsPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { ConfirmationPage } from './pages/ConfirmationPage';
import { ErrorPage } from './pages/ErrorPage';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { OrdersPage } from './pages/OrdersPage';
import { PaymentPage } from './pages/PaymentPage';
import { RegisterPage } from './pages/RegisterPage';
import { WishlistPage } from './pages/WishlistPage';
import { WritersPage } from './pages/WritersPage';
import { routes } from './utils/routes';

/** Re-mount the detail page per book so local state (Add to Cart notice, review form) resets. */
function BookRoute() {
  const { slug } = useParams();
  return <BookDetailsPage key={slug} />;
}

// Admin screens load on first visit only, so shoppers never download them.
const loadAdminLayout = async () => ({
  Component: (await import('./components/admin/AdminLayout')).AdminLayout,
});
const loadAdminSectionPage = async () => ({
  Component: (await import('./pages/admin/AdminSectionPage')).AdminSectionPage,
});
const crumb = (label: string): AdminRouteHandle => ({ crumb: label });

/** Built screens, by section path; the rest show AdminSectionPage until their task. */
const adminScreens: Record<string, RouteObject[]> = {
  // T-11.3: order list and detail (FR-ADM-04)
  orders: [
    {
      index: true,
      lazy: async () => ({
        Component: (await import('./pages/admin/AdminOrdersPage')).AdminOrdersPage,
      }),
    },
    {
      path: ':orderId',
      handle: crumb('Order details'),
      lazy: async () => ({
        Component: (await import('./pages/admin/AdminOrderPage')).AdminOrderPage,
      }),
    },
  ],
  // T-11.7: book list, add and edit (FR-ADM-07, FR-ADM-08)
  books: [
    {
      index: true,
      lazy: async () => ({
        Component: (await import('./pages/admin/AdminBooksPage')).AdminBooksPage,
      }),
    },
    {
      path: 'new',
      handle: crumb('Add book'),
      lazy: async () => ({
        Component: (await import('./pages/admin/AdminBookFormPage')).AdminNewBookPage,
      }),
    },
    {
      path: ':bookId',
      handle: crumb('Edit book'),
      lazy: async () => ({
        Component: (await import('./pages/admin/AdminBookFormPage')).AdminEditBookPage,
      }),
    },
  ],
  // T-11.8: the book list opening on low-stock books, stock edited in the rows (FR-ADM-09)
  inventory: [
    {
      index: true,
      lazy: async () => {
        const { AdminBooksPage } = await import('./pages/admin/AdminBooksPage');
        return { Component: () => <AdminBooksPage mode="inventory" /> };
      },
    },
  ],
  // T-11.9: writers and publishers (FR-ADM-10)
  writers: [
    {
      index: true,
      lazy: async () => ({
        Component: (await import('./pages/admin/AdminWritersPage')).AdminWritersPage,
      }),
    },
  ],
  // T-11.10: category tree (FR-ADM-11)
  categories: [
    {
      index: true,
      lazy: async () => ({
        Component: (await import('./pages/admin/AdminCategoriesPage')).AdminCategoriesPage,
      }),
    },
  ],
  // T-11.11: coupon list, add and edit (FR-ADM-12)
  coupons: [
    {
      index: true,
      lazy: async () => ({
        Component: (await import('./pages/admin/AdminCouponsPage')).AdminCouponsPage,
      }),
    },
    {
      path: 'new',
      handle: crumb('Add coupon'),
      lazy: async () => ({
        Component: (await import('./pages/admin/AdminCouponFormPage')).AdminNewCouponPage,
      }),
    },
    {
      path: ':couponId',
      handle: crumb('Edit coupon'),
      lazy: async () => ({
        Component: (await import('./pages/admin/AdminCouponFormPage')).AdminEditCouponPage,
      }),
    },
  ],
  // T-11.13: customer list and detail (FR-ADM-13)
  customers: [
    {
      index: true,
      lazy: async () => ({
        Component: (await import('./pages/admin/AdminCustomersPage')).AdminCustomersPage,
      }),
    },
    {
      path: ':customerId',
      handle: crumb('Customer'),
      lazy: async () => ({
        Component: (await import('./pages/admin/AdminCustomerPage')).AdminCustomerPage,
      }),
    },
  ],
  // T-11.14: store settings, read-only (FR-ADM-14)
  settings: [
    {
      index: true,
      lazy: async () => ({
        Component: (await import('./pages/admin/AdminSettingsPage')).AdminSettingsPage,
      }),
    },
  ],
  // T-11.17: stores, catalogs and store policies (FR-ADM-17)
  store: [
    {
      index: true,
      lazy: async () => ({
        Component: (await import('./pages/admin/AdminStoresPage')).AdminStoresPage,
      }),
    },
    {
      path: ':storeId',
      handle: crumb('Store details'),
      lazy: async () => ({
        Component: (await import('./pages/admin/AdminStorePage')).AdminStorePage,
      }),
    },
    {
      path: ':storeId/catalogs/new',
      handle: crumb('Add catalog'),
      lazy: async () => ({
        Component: (await import('./pages/admin/AdminCatalogFormPage')).AdminNewCatalogPage,
      }),
    },
    {
      path: ':storeId/catalogs/:catalogId',
      handle: crumb('Edit catalog'),
      lazy: async () => ({
        Component: (await import('./pages/admin/AdminCatalogFormPage')).AdminEditCatalogPage,
      }),
    },
  ],
  // T-11.18: sales reports with CSV export (FR-ADM-18)
  reports: [
    {
      index: true,
      lazy: async () => ({
        Component: (await import('./pages/admin/AdminReportsPage')).AdminReportsPage,
      }),
    },
  ],
  // T-11.16: review moderation (FR-ADM-16)
  reviews: [
    {
      index: true,
      lazy: async () => ({
        Component: (await import('./pages/admin/AdminReviewsPage')).AdminReviewsPage,
      }),
    },
  ],
};

const loadAdminDashboard = async () => ({
  Component: (await import('./pages/admin/AdminDashboardPage')).AdminDashboardPage,
});

// Preview of the Admin UI kit (T-11.2) for the dev server only; the build leaves it out.
// MODE, not DEV: the root .env sets NODE_ENV=development for the backend, which makes
// DEV true in `vite build` too.
const devAdminRoutes: RouteObject[] =
  import.meta.env.MODE === 'development'
    ? [
        {
          path: 'ui-kit',
          handle: crumb('UI kit'),
          lazy: async () => ({
            Component: (await import('./pages/admin/AdminUiKitPage')).AdminUiKitPage,
          }),
        },
      ]
    : [];

/**
 * Admin Console (FR-ADM-01, FR-ADM-02): RequireAdmin sends guests to Login and shows
 * customers "not allowed"; the layout confirms the role with the server. Sections not
 * built yet show their tracker task (AdminSectionPage); each T-11 task swaps in its screen.
 */
const adminRoute: RouteObject = {
  path: routes.admin,
  element: <RequireAdmin />,
  errorElement: <ErrorPage />,
  children: [
    {
      lazy: loadAdminLayout,
      handle: crumb('Admin'),
      children: [
        ...adminSections.map((s): RouteObject => {
          // T-11.12: the dashboard is the admin home page (FR-ADM-03).
          if (!s.path) return { index: true, handle: crumb(s.label), lazy: loadAdminDashboard };
          const screens = adminScreens[s.path];
          return screens
            ? { path: s.path, handle: crumb(s.label), children: screens }
            : { path: s.path, handle: crumb(s.label), lazy: loadAdminSectionPage };
        }),
        ...devAdminRoutes,
        { path: '*', handle: crumb('Not found'), lazy: loadAdminSectionPage },
      ],
    },
  ],
};

/**
 * Route table. FR-GLB-02
 * - Books use the slug (`/book/joy-of-minimalism`): readable, shareable, and the
 *   `book(slug)` query supports it.
 * - Payment needs an order, so it is `/payment/:orderId`; a bare `/payment` goes to checkout.
 * - Orders, payment, confirmation and wishlist need a login (BR-04); guests are sent
 *   to /login and come back afterwards.
 */
const router = createBrowserRouter([
  {
    element: <Layout />,
    errorElement: <ErrorPage />,
    children: [
      { path: routes.home, element: <HomePage /> },
      { path: '/category/:slug', element: <HomePage /> },
      { path: '/book/:slug', element: <BookRoute /> },
      { path: routes.checkout, element: <CheckoutPage /> },
      { path: '/payment', element: <Navigate to={routes.checkout} replace /> },
      {
        path: '/payment/:orderId',
        element: (
          <RequireAuth>
            <PaymentPage />
          </RequireAuth>
        ),
      },
      {
        path: '/order/:orderId/confirmation',
        element: (
          <RequireAuth>
            <ConfirmationPage />
          </RequireAuth>
        ),
      },
      {
        path: routes.orders,
        element: (
          <RequireAuth>
            <OrdersPage />
          </RequireAuth>
        ),
      },
      {
        path: routes.wishlist,
        element: (
          <RequireAuth>
            <WishlistPage />
          </RequireAuth>
        ),
      },
      { path: routes.writers, element: <WritersPage /> },
      { path: routes.login, element: <LoginPage /> },
      { path: routes.register, element: <RegisterPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
  adminRoute,
]);

export function App() {
  return (
    <ApolloProvider client={apolloClient}>
      <StoreConfigProvider>
        <AuthProvider>
          <CartProvider>
            <WishlistProvider>
              <RouterProvider router={router} />
            </WishlistProvider>
          </CartProvider>
        </AuthProvider>
      </StoreConfigProvider>
    </ApolloProvider>
  );
}
