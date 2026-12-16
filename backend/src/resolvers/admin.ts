// Admin Console (Phase 11, BRD §7.13). Every root field is @auth(requires: ADMIN), so
// guests get UNAUTHENTICATED and customers FORBIDDEN before a resolver runs (FR-ADM-01).

import { storeConfig } from '../config/storeConfig.js';
import { cached, type GraphQLContext } from '../graphql/context.js';
import { requireRole } from '../graphql/guards.js';
import {
  adminAdjustPointsArgs,
  adminAuthorIdArgs,
  adminBookIdArgs,
  adminBooksArgs,
  adminBrandsArgs,
  adminCancelOrderArgs,
  adminCategoryIdArgs,
  adminCouponIdArgs,
  adminCouponsArgs,
  adminCreateAuthorArgs,
  adminCreateBookArgs,
  adminCreateCategoryArgs,
  adminCreateCouponArgs,
  adminCreatePublisherArgs,
  adminCustomerArgs,
  adminCustomersArgs,
  adminOrdersArgs,
  adminPublisherIdArgs,
  adminReviewsArgs,
  adminSalesReportArgs,
  adminSetBookActiveArgs,
  adminSetBookStockArgs,
  adminSetCouponActiveArgs,
  adminSetReviewHiddenArgs,
  adminSetUserActiveArgs,
  adminUpdateAuthorArgs,
  adminUpdateBookArgs,
  adminUpdateCategoryArgs,
  adminUpdateCouponArgs,
  adminUpdatePublisherArgs,
  adminUpdateShipmentArgs,
  orderArgs,
  pageArgs,
  validate,
} from '../graphql/validation.js';
import type { Author } from '../models/Author.js';
import type { Book } from '../models/Book.js';
import type { Category } from '../models/Category.js';
import { models } from '../models/index.js';
import type { Publisher } from '../models/Publisher.js';
import type { Review } from '../models/Review.js';
import type { User } from '../models/User.js';
import { listAddresses } from '../services/addressService.js';
import {
  catalogsOfBooks,
  createBook,
  getAdminBook,
  listAdminBooks,
  listCatalogs,
  setBookActive,
  setBookStock,
  updateBook,
} from '../services/adminBookService.js';
import {
  bookCountOf,
  createAuthor,
  createPublisher,
  deleteBrand,
  listAdminBrands,
  updateAuthor,
  updatePublisher,
  type Brand,
} from '../services/adminBrandService.js';
import {
  createCategory,
  deleteCategory,
  listAdminCategories,
  ownBookCounts,
  updateCategory,
} from '../services/adminCategoryService.js';
import {
  adminCouponFields,
  createCoupon,
  listAdminCoupons,
  setCouponActive,
  updateCoupon,
} from '../services/adminCouponService.js';
import {
  adjustPoints,
  customerStats,
  getAdminCustomer,
  listAdminCustomers,
  setUserActive,
} from '../services/adminCustomerService.js';
import { adminDashboard, booksOfSales } from '../services/adminDashboardService.js';
import { getAdminOrder, listAdminOrders } from '../services/adminOrderService.js';
import { salesReport } from '../services/adminReportService.js';
import { listAdminReviews, setReviewHidden } from '../services/adminReviewService.js';
import { adminCancelOrder } from '../services/cancellationService.js';
import { updateShipment } from '../services/fulfilmentService.js';
import { listOrders } from '../services/orderService.js';
import { walletView } from '../services/walletService.js';
import { publicStoreConfig } from './system.js';

/** Fallback when no active store row exists (stores come from the seed data). */
const DEFAULT_STORE_NAME = 'Book Worm';

const byName = {
  order: [
    ['name', 'ASC'],
    ['id', 'ASC'],
  ] as [string, string][],
};

/** Catalogs of one book, from the list's single query when it ran first (no N+1). */
const bookCatalogs = (ctx: GraphQLContext, bookId: string) =>
  cached(
    ctx,
    `bookCatalogs:${bookId}`,
    async () => (await catalogsOfBooks([bookId])).get(bookId) ?? [],
  );

/** Orders, amount spent and points of an account, from the list's query when it ran first. */
const userStats = (ctx: GraphQLContext, userId: string) =>
  cached(ctx, `userStats:${userId}`, () => customerStats(userId));

/** Books per writer or publisher, from the list's single query when it ran first. */
const bookCount = (ctx: GraphQLContext, brand: Brand, id: string) =>
  cached(ctx, `${brand}BookCount:${id}`, () => bookCountOf(brand, id));

/** A writer or publisher list page, with each book count put in the request cache. */
async function brandPage(brand: Brand, args: unknown, ctx: GraphQLContext) {
  const { search, sort, page } = validate(adminBrandsArgs, args);
  const result = await listAdminBrands(brand, search, sort, page);
  for (const [id, count] of result.bookCounts)
    ctx.cache.set(`${brand}BookCount:${id}`, Promise.resolve(count));
  return result.page;
}

export const adminResolvers = {
  Query: {
    /** Start-up data for the console's layout. T-11.1 */
    adminConsole: async (_: unknown, __: unknown, ctx: GraphQLContext) => {
      const admin = requireRole(ctx, 'admin'); // the directive checks too; keeps the type narrow
      const store = await models.Store.findOne({
        where: { isActive: true },
        order: [['createdAt', 'ASC']],
        attributes: ['name'],
      });
      return {
        admin: admin.record,
        storeName: store?.name ?? DEFAULT_STORE_NAME,
        lowStockThreshold: storeConfig.inventory.lowStockThreshold,
      };
    },
    /** Every customer's orders: filters, sort, page. T-11.3, FR-ADM-04 */
    adminOrders: (_: unknown, args: unknown) => {
      const { filter, sort, page } = validate(adminOrdersArgs, args);
      return listAdminOrders(filter, sort, page);
    },
    /** Any order by ID (null if none). T-11.3, FR-ADM-04 */
    adminOrder: (_: unknown, args: unknown) => {
      const { id } = validate(orderArgs, args);
      return getAdminOrder(id);
    },
    /** Every book, also inactive and members-only: filters, sort, page. T-11.7, FR-ADM-07 */
    adminBooks: async (_: unknown, args: unknown, ctx: GraphQLContext) => {
      const { filter, sort, page } = validate(adminBooksArgs, args);
      const result = await listAdminBooks(filter, sort, page);
      const catalogs = catalogsOfBooks(result.items.map((b) => b.id));
      for (const book of result.items)
        ctx.cache.set(
          `bookCatalogs:${book.id}`,
          catalogs.then((m) => m.get(book.id) ?? []),
        );
      return result;
    },
    /** Any book by ID, also inactive or members-only (null if none). T-11.7 */
    adminBook: (_: unknown, args: unknown) => getAdminBook(validate(adminBookIdArgs, args).id),
    /** Choices for the book form that the shop's queries do not list in full. T-11.7 */
    adminBookOptions: () => ({
      authors: models.Author.findAll(byName),
      publishers: models.Publisher.findAll(byName),
      catalogs: listCatalogs(),
    }),
    /** Every writer, with book counts: search, sort, page. T-11.9, FR-ADM-10 */
    adminAuthors: (_: unknown, args: unknown, ctx: GraphQLContext) =>
      brandPage('author', args, ctx),
    adminAuthor: (_: unknown, args: unknown) =>
      models.Author.findByPk(validate(adminAuthorIdArgs, args).id),
    /** Every publisher, with book counts: search, sort, page. T-11.9, FR-ADM-10 */
    adminPublishers: (_: unknown, args: unknown, ctx: GraphQLContext) =>
      brandPage('publisher', args, ctx),
    adminPublisher: (_: unknown, args: unknown) =>
      models.Publisher.findByPk(validate(adminPublisherIdArgs, args).id),
    /** Every category; the console draws the tree. T-11.10, FR-ADM-11 */
    adminCategories: () => listAdminCategories(),
    /** Every coupon: search, status, sort, page. T-11.11, FR-ADM-12 */
    adminCoupons: (_: unknown, args: unknown) => {
      const { filter, sort, page } = validate(adminCouponsArgs, args);
      return listAdminCoupons(filter, sort, page);
    },
    adminCoupon: (_: unknown, args: unknown) =>
      models.Coupon.findByPk(validate(adminCouponIdArgs, args).id),
    /** Sales per day or month and bestsellers for a range. T-11.18, FR-ADM-18 */
    adminSalesReport: async (_: unknown, args: unknown) => {
      const report = await salesReport(validate(adminSalesReportArgs, args));
      const books = await booksOfSales(report.bestsellers);
      return {
        ...report,
        bestsellers: report.bestsellers.map((s, i) => ({ ...s, book: books[i] })),
      };
    },
    /** Figures for the admin home page. T-11.12, FR-ADM-03 */
    adminDashboard: async () => {
      const dashboard = await adminDashboard();
      const books = await booksOfSales(dashboard.topBooksThisMonth);
      return {
        ...dashboard,
        topBooksThisMonth: dashboard.topBooksThisMonth.map((s, i) => ({ ...s, book: books[i] })),
      };
    },
    /** Accounts with search, role, active and joined filters, sort, page. T-11.13, FR-ADM-13 */
    adminCustomers: async (_: unknown, args: unknown, ctx: GraphQLContext) => {
      const { filter, sort, page } = validate(adminCustomersArgs, args);
      const result = await listAdminCustomers(filter, sort, page);
      for (const [id, stats] of result.stats)
        ctx.cache.set(`userStats:${id}`, Promise.resolve(stats));
      return result.page;
    },
    adminCustomer: (_: unknown, args: unknown) =>
      getAdminCustomer(validate(adminCustomerArgs, args).id),
    /** Settings from store.config.json, read-only. T-11.14, FR-ADM-14 */
    adminStoreSettings: () => ({
      configFile: 'backend/src/config/store.config.json',
      timezone: storeConfig.timezone,
      lowStockThreshold: storeConfig.inventory.lowStockThreshold,
      store: publicStoreConfig(),
    }),
    /** Every review: search, rating, status, sort, page. T-11.16, FR-ADM-16 */
    adminReviews: (_: unknown, args: unknown) => {
      const { filter, sort, page } = validate(adminReviewsArgs, args);
      return listAdminReviews(filter, sort, page);
    },
  },
  Mutation: {
    /** Cancel any order that has not shipped, with a reason; returns the order. T-11.5 */
    adminCancelOrder: async (_: unknown, args: unknown, ctx: GraphQLContext) => {
      const { orderId, reason } = validate(adminCancelOrderArgs, args);
      const admin = requireRole(ctx, 'admin');
      return getAdminOrder(await adminCancelOrder(admin.id, orderId, reason));
    },
    /** Next fulfilment step of a delivery shipment; returns the order. T-11.4, FR-ADM-05, BR-09 */
    adminUpdateShipment: async (_: unknown, args: unknown) => {
      const input = validate(adminUpdateShipmentArgs, args);
      return getAdminOrder(await updateShipment(input));
    },
    /** New book, in the shop at once when active and in a guest catalog. T-11.7, FR-ADM-07 */
    adminCreateBook: (_: unknown, args: unknown) =>
      createBook(validate(adminCreateBookArgs, args).input),
    /** Edit every field of a book; orders keep their copy (BR-11). T-11.7, FR-ADM-07 */
    adminUpdateBook: (_: unknown, args: unknown) => {
      const { id, input } = validate(adminUpdateBookArgs, args);
      return updateBook(id, input);
    },
    /** Show or hide a book in the shop; never deleted (BR-10). T-11.7 */
    adminSetBookActive: (_: unknown, args: unknown) => {
      const { id, active } = validate(adminSetBookActiveArgs, args);
      return setBookActive(id, active);
    },
    /** Copies in stock, edited from the book list. T-11.8, FR-ADM-09 */
    adminSetBookStock: (_: unknown, args: unknown) => {
      const { id, stockQty } = validate(adminSetBookStockArgs, args);
      return setBookStock(id, stockQty);
    },
    /** Writers and publishers: create, edit, delete when unused. T-11.9, FR-ADM-10, BR-10 */
    adminCreateAuthor: (_: unknown, args: unknown) =>
      createAuthor(validate(adminCreateAuthorArgs, args).input),
    adminUpdateAuthor: (_: unknown, args: unknown) => {
      const { id, input } = validate(adminUpdateAuthorArgs, args);
      return updateAuthor(id, input);
    },
    adminDeleteAuthor: (_: unknown, args: unknown) =>
      deleteBrand('author', validate(adminAuthorIdArgs, args).id),
    adminCreatePublisher: (_: unknown, args: unknown) =>
      createPublisher(validate(adminCreatePublisherArgs, args).input),
    adminUpdatePublisher: (_: unknown, args: unknown) => {
      const { id, input } = validate(adminUpdatePublisherArgs, args);
      return updatePublisher(id, input);
    },
    adminDeletePublisher: (_: unknown, args: unknown) =>
      deleteBrand('publisher', validate(adminPublisherIdArgs, args).id),
    /** Categories: create, edit or move (no loops), delete when unused. T-11.10, FR-ADM-11 */
    adminCreateCategory: (_: unknown, args: unknown) =>
      createCategory(validate(adminCreateCategoryArgs, args).input),
    adminUpdateCategory: (_: unknown, args: unknown) => {
      const { id, input } = validate(adminUpdateCategoryArgs, args);
      return updateCategory(id, input);
    },
    adminDeleteCategory: (_: unknown, args: unknown) =>
      deleteCategory(validate(adminCategoryIdArgs, args).id),
    /** Coupons: create, edit, activate / deactivate (never deleted). T-11.11, FR-ADM-12 */
    adminCreateCoupon: (_: unknown, args: unknown) =>
      createCoupon(validate(adminCreateCouponArgs, args).input),
    adminUpdateCoupon: (_: unknown, args: unknown) => {
      const { id, input } = validate(adminUpdateCouponArgs, args);
      return updateCoupon(id, input);
    },
    adminSetCouponActive: (_: unknown, args: unknown) => {
      const { id, active } = validate(adminSetCouponActiveArgs, args);
      return setCouponActive(id, active);
    },
    /** Deactivate or reactivate an account; not one's own. T-11.13, FR-ADM-13 */
    adminSetUserActive: (_: unknown, args: unknown, ctx: GraphQLContext) => {
      const { id, active } = validate(adminSetUserActiveArgs, args);
      return setUserActive(requireRole(ctx, 'admin').id, id, active);
    },
    /** Add or remove gift points with a reason. T-11.15, FR-ADM-15 */
    adminAdjustPoints: (_: unknown, args: unknown) => {
      const { userId, points, reason } = validate(adminAdjustPointsArgs, args);
      return adjustPoints(userId, points, reason);
    },
    /** Hide or show a review; the book's rating follows. T-11.16, FR-ADM-16 */
    adminSetReviewHidden: (_: unknown, args: unknown) => {
      const { id, hidden } = validate(adminSetReviewHiddenArgs, args);
      return setReviewHidden(id, hidden);
    },
  },
  /** Admin-only Book fields (@auth(requires: ADMIN) in the schema). T-11.7 */
  Book: {
    isActive: (book: Book) => book.isActive,
    stockQty: (book: Book) => book.stockQty,
    catalogs: (book: Book, _: unknown, ctx: GraphQLContext) => bookCatalogs(ctx, book.id),
  },
  /** Admin-only category fields. T-11.10 */
  Category: {
    sortOrder: (c: Category) => c.sortOrder,
    showInSidebar: (c: Category) => c.showInSidebar,
    ownBookCount: async (c: Category, _: unknown, ctx: GraphQLContext) =>
      (await cached(ctx, 'categoryOwnBookCounts', () => ownBookCounts())).get(c.id) ?? 0,
  },
  /** Admin-only coupon fields. T-11.11 */
  Coupon: adminCouponFields,
  /** Admin-only account fields. T-11.13 */
  User: {
    isActive: (user: User) => user.isActive,
    lastLoginAt: (user: User) => user.lastLoginAt,
    orderCount: async (user: User, _: unknown, ctx: GraphQLContext) =>
      (await userStats(ctx, user.id)).orderCount,
    amountSpent: async (user: User, _: unknown, ctx: GraphQLContext) =>
      (await userStats(ctx, user.id)).amountSpent,
    pointsBalance: async (user: User, _: unknown, ctx: GraphQLContext) =>
      (await userStats(ctx, user.id)).pointsBalance,
    addresses: (user: User) => listAddresses(user.id),
    orders: (user: User, args: unknown) =>
      listOrders(user.id, undefined, validate(pageArgs, args).page),
    wallet: (user: User) => walletView(user.id),
  },
  /** Admin-only review fields. T-11.16 */
  Review: {
    isHidden: (review: Review) => review.isHidden,
    /** From the admin list's include; the shop's review queries load only the name. */
    customer: (review: Review, _: unknown, ctx: GraphQLContext) => {
      const user = review.get('user') as User | undefined;
      return user?.email
        ? user
        : cached(ctx, `adminUser:${review.userId}`, () => getAdminCustomer(review.userId));
    },
  },
  /** Admin-only writer and publisher fields. T-11.9 */
  Author: {
    bookCount: (author: Author, _: unknown, ctx: GraphQLContext) =>
      bookCount(ctx, 'author', author.id),
  },
  Publisher: {
    bookCount: (publisher: Publisher, _: unknown, ctx: GraphQLContext) =>
      bookCount(ctx, 'publisher', publisher.id),
  },
};
