// URL builders, so route strings live in one place. Patterns are registered in App.tsx.

export const routes = {
  home: '/',
  checkout: '/checkout',
  orders: '/orders',
  wishlist: '/wishlist',
  writers: '/writers',
  login: '/login',
  register: '/register',
  book: (slug: string) => `/book/${slug}`,
  category: (slug: string) => `/category/${slug}`,
  /** Catalogue filtered by author, publisher, search or language. */
  author: (slug: string) => `/?author=${encodeURIComponent(slug)}`,
  search: (term: string) => `/?q=${encodeURIComponent(term)}`,
  language: (code: string) => `/?lang=${encodeURIComponent(code)}`,
  publisher: (slug: string) => `/?publisher=${encodeURIComponent(slug)}`,
  payment: (orderId: string) => `/payment/${orderId}`,
  confirmation: (orderId: string) => `/order/${orderId}/confirmation`,
  /** Admin Console (FR-ADM-01): `/admin` is the dashboard, sections are `/admin/<section>`. */
  admin: '/admin',
  adminSection: (section: string) => (section ? `/admin/${section}` : '/admin'),
  /** One order in the Admin Console. FR-ADM-04 */
  adminOrder: (orderId: string) => `/admin/orders/${orderId}`,
  /** Add a book, and edit one, in the Admin Console. FR-ADM-07 */
  adminNewBook: '/admin/books/new',
  adminBook: (bookId: string) => `/admin/books/${bookId}`,
  /** Add a coupon, and edit one, in the Admin Console. FR-ADM-12 */
  adminNewCoupon: '/admin/coupons/new',
  adminCoupon: (couponId: string) => `/admin/coupons/${couponId}`,
  /** One customer (any account) in the Admin Console. FR-ADM-13 */
  adminCustomer: (customerId: string) => `/admin/customers/${customerId}`,
  /** One store with its catalogs and policies; add and edit a catalog. FR-ADM-17 */
  adminStore: (storeId: string) => `/admin/store/${storeId}`,
  adminNewCatalog: (storeId: string) => `/admin/store/${storeId}/catalogs/new`,
  adminCatalog: (storeId: string, catalogId: string) =>
    `/admin/store/${storeId}/catalogs/${catalogId}`,
} as const;
