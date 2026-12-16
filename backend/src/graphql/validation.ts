// Input validation for resolver arguments (T-4.7). GraphQL already checks types;
// these zod schemas check the rules (formats, lengths, ranges) and turn failures
// into BAD_USER_INPUT with one message per field.

import { z } from 'zod';
import { storeConfig } from '../config/storeConfig.js';
import { appError } from './errors.js';
import { ORDER_STATUSES, POLICY_TYPES, SHIPMENT_STATUSES } from '../models/enums.js';
import { storeDate } from '../utils/storeTime.js';
import { toUploadPath, type UploadKind } from '../utils/uploads.js';

/** Validates args; on failure throws BAD_USER_INPUT with `fieldErrors: { field: message }`. */
export function validate<T extends z.ZodType>(schema: T, value: unknown): z.infer<T> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const fieldErrors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = issue.path.join('.') || '_';
    fieldErrors[key] ??= issue.message;
  }
  throw appError('BAD_USER_INPUT', 'Some fields are not valid.', { fieldErrors });
}

/** Optional text field: "" and null count as not given. */
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => (v === '' || v === null ? undefined : v), schema.optional());

/** An explicit GraphQL `null` behaves like a missing argument, so defaults still apply. */
const orDefault = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => (v === null ? undefined : v), schema);

// ---- Shared rules (BRD §7, §8; same rules as the frontend forms) --------------------

export const slug = z
  .string()
  .trim()
  .min(1, 'Required')
  .max(255)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lower-case letters, numbers and dashes');

export const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Enter a valid e-mail address'))
  .pipe(z.string().max(255));

/** 8+ characters with at least one letter and one number (FR-MEM-01). */
export const password = z
  .string()
  .min(8, 'At least 8 characters, with a letter and a number')
  .max(128)
  .regex(/[A-Za-z]/, 'At least 8 characters, with a letter and a number')
  .regex(/\d/, 'At least 8 characters, with a letter and a number');

export const phone = z
  .string()
  .trim()
  .regex(/^\d{10}$/, 'Phone must be 10 digits');
export const pin = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'PIN must be 6 digits');

/** PageInput: 1-based page, at most 50 items per page. */
export const pageInput = orDefault(
  z
    .object({
      page: orDefault(z.number().int().min(1, 'Page starts at 1').default(1)),
      pageSize: orDefault(
        z
          .number()
          .int()
          .min(1, 'At least 1 item per page')
          .max(50, 'At most 50 items per page')
          .default(12),
      ),
    })
    .default({ page: 1, pageSize: 12 }),
);

export const loginInput = z.object({ email, password: z.string().min(1, 'Required') });

export const registerInput = z.object({
  email,
  password,
  firstName: z.string().trim().min(1, 'Required').max(100),
  lastName: optional(z.string().trim().max(100)),
  phoneCode: optional(
    z
      .string()
      .trim()
      .regex(/^\+\d{1,4}$/, 'Use a code like +91'),
  ),
  phone: optional(phone),
});

export const addressInput = z.object({
  firstName: z.string().trim().min(1, 'Required').max(100),
  lastName: optional(z.string().trim().max(100)),
  email,
  phoneCode: z
    .string()
    .trim()
    .regex(/^\+\d{1,4}$/)
    .default(storeConfig.defaultPhoneCode),
  phone,
  line1: z.string().trim().min(1, 'Required').max(255),
  line2: optional(z.string().trim().max(255)),
  city: z.string().trim().min(1, 'Required').max(100),
  state: z.string().trim().min(1, 'Required').max(100),
  pin,
  country: z.string().trim().min(1).max(100).default(storeConfig.defaultCountry),
  isDefault: z.boolean().optional(),
});

/** BR-06: 1–5 stars, comment up to review.maxLength from config. */
export const reviewInput = z.object({
  bookId: z.guid('Unknown book'),
  rating: z.number().int().min(1, 'Choose 1 to 5 stars').max(5, 'Choose 1 to 5 stars'),
  /** Optional; a blank comment is stored as null. */
  comment: z
    .string()
    .trim()
    .max(storeConfig.review.maxLength, `At most ${storeConfig.review.maxLength} characters`)
    .nullish()
    .transform((v) => v || null),
});

// ---- Catalogue (T-5.3, FR-CAT-02..08) ------------------------------------------------

const id = (message: string) => z.guid(message);

/** Free-text search: trimmed, at most 100 characters; blank means no search. */
export const searchText = optional(
  z
    .string()
    .trim()
    .max(100, 'At most 100 characters')
    .transform((v) => v || undefined),
);

/** Language or format codes, lower-cased and de-duplicated; an empty list means no filter. */
const codeList = orDefault(
  z
    .array(z.string().trim().toLowerCase().min(1).max(20))
    .max(20)
    .optional()
    .transform((v) => (v?.length ? [...new Set(v)] : undefined)),
);

/** Decimal scalar value (already a "149.00"-style string) as a non-negative number. */
const price = optional(
  z.string().transform(Number).pipe(z.number().min(0, 'Price cannot be negative')),
);

/** BookFilter. All filters combine with AND. */
export const bookFilterInput = orDefault(
  z
    .object({
      search: searchText,
      categorySlug: optional(slug),
      authorId: optional(id('Unknown writer')),
      authorSlug: optional(slug),
      publisherId: optional(id('Unknown publisher')),
      publisherSlug: optional(slug),
      languageCodes: codeList,
      formatCodes: codeList,
      minPrice: price,
      maxPrice: price,
      inStockOnly: orDefault(z.boolean().default(false)),
    })
    .refine(
      (f) => f.minPrice === undefined || f.maxPrice === undefined || f.minPrice <= f.maxPrice,
      { message: 'Max price must be at least the min price', path: ['maxPrice'] },
    )
    .prefault({}),
);

export const bookSort = orDefault(
  z
    .enum(['relevance', 'price_asc', 'price_desc', 'newest', 'bestselling', 'rating'])
    .default('relevance'),
);

/** Home sections (`limit`): 1 to 24 books, default 6. */
export const sectionLimit = orDefault(
  z.number().int().min(1, 'At least 1').max(24, 'At most 24').default(6),
);

/** `book(id, slug)`, `author(id, slug)`, `publisher(id, slug)`: one of the two is required. */
export const lookupArgs = z
  .object({ id: optional(id('Unknown id')), slug: optional(slug) })
  .refine((a) => a.id !== undefined || a.slug !== undefined, {
    message: 'Give an id or a slug',
    path: ['id'],
  });

// ---- Cart, wishlist (T-5.8, T-5.9) -----------------------------------------------------

/** Highest quantity of one book in the cart (the frontend stepper stops at 99 too). */
export const MAX_LINE_QUANTITY = 99;

const bookId = id('Unknown book');
const quantity = (min: number) =>
  z
    .number()
    .int('Use a whole number')
    .min(min, min === 0 ? 'Cannot be negative' : 'At least 1')
    .max(MAX_LINE_QUANTITY, `At most ${MAX_LINE_QUANTITY}`);

export const addToCartArgs = z.object({ bookId, quantity: orDefault(quantity(1).default(1)) });
/** Quantity 0 removes the item (the stepper's "–" at 1). */
export const updateCartItemArgs = z.object({
  itemId: id('Unknown cart item'),
  quantity: quantity(0),
});
export const cartItemArgs = z.object({ itemId: id('Unknown cart item') });
export const mergeGuestCartArgs = z.object({
  items: z.array(z.object({ bookId, quantity: quantity(1) })).max(50, 'At most 50 items'),
});
export const bookIdArgs = z.object({ bookId });

// ---- Addresses, coupons, gift points, orders (T-5.11 – T-5.13) -------------------------

const addressId = id('Unknown address');
export const addressIdArgs = z.object({ id: addressId });
export const updateAddressArgs = z.object({ id: addressId, input: addressInput });
export const createAddressArgs = z.object({ input: addressInput });

export const couponCodeArgs = z.object({
  code: z.string().trim().min(1, 'Enter a coupon code').max(30, 'At most 30 characters'),
});
export const pointsArgs = z.object({
  points: z.number().int('Use a whole number').min(0, 'Cannot be negative'),
});

/** Exactly one of a saved address (addressId) or a new one (address). FR-CHK-01 */
export const checkoutArgs = z.object({
  input: z
    .object({
      addressId: optional(addressId),
      address: optional(addressInput),
      saveAddress: orDefault(z.boolean().default(false)),
    })
    .superRefine((v, ctx) => {
      if (Boolean(v.addressId) === Boolean(v.address))
        ctx.addIssue({
          code: 'custom',
          path: ['addressId'],
          message: 'Choose a saved address or enter a new one',
        });
    }),
});

const orderId = id('Unknown order');
export const orderIdArgs = z.object({ orderId });
export const orderArgs = z.object({ id: orderId });
export const ordersArgs = z.object({
  status: optional(z.enum(ORDER_STATUSES)),
  page: pageInput,
});

// ---- Payment, cancel, return, wallet, store admin (T-5.14 – T-5.19) ---------------------

/** Online payment is not available yet (PayPal and Razorpay are planned). */
export const paymentArgs = z.object({ input: z.object({ orderId }) });

const reasonText = z.string().trim().max(255, 'At most 255 characters');
export const cancelOrderArgs = z.object({
  orderId,
  reason: optional(reasonText).transform((v) => v ?? null),
});
/** Admin cancel (T-11.5, FR-ADM-06): the reason is required. */
export const adminCancelOrderArgs = z.object({
  orderId,
  reason: reasonText.min(1, 'Enter a reason'),
});
export const returnOrderArgs = z.object({ orderId, reason: reasonText.min(1, 'Required') });

export const pageArgs = z.object({ page: pageInput });

// ---- Admin Console: orders (T-11.3, FR-ADM-04) ---------------------------------------

/** `YYYY-MM-DD` from the Date scalar; null means not given. */
const isoDate = optional(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2026-12-14'));
/** Order fulfilment (T-11.4, FR-ADM-05): the next shipment step, carrier and tracking. */
const shipmentText = optional(z.string().trim().max(100, 'At most 100 characters'));
export const adminUpdateShipmentArgs = z.object({
  shipmentId: id('Unknown shipment'),
  status: z.enum(SHIPMENT_STATUSES),
  carrier: shipmentText,
  trackingNumber: shipmentText,
});

export const ADMIN_ORDER_SORTS = ['newest', 'oldest', 'total_high', 'total_low'] as const;
export type AdminOrderSort = (typeof ADMIN_ORDER_SORTS)[number];
export const adminOrdersArgs = z.object({
  filter: orDefault(
    z
      .object({
        status: optional(z.enum(ORDER_STATUSES)),
        from: isoDate,
        to: isoDate,
        search: searchText,
      })
      .refine((f) => !f.from || !f.to || f.from <= f.to, {
        message: 'The end date must be on or after the start date',
        path: ['to'],
      })
      .default({}),
  ),
  sort: orDefault(z.enum(ADMIN_ORDER_SORTS).default('newest')),
  page: pageInput,
});

// ---- Admin Console: books (T-11.7, FR-ADM-07, FR-ADM-08) -------------------------------

/**
 * ISBN-10 or ISBN-13 with a correct check digit. Hyphens and spaces are allowed
 * (978-93-5543-219-3); the check uses the digits only.
 */
export function isValidIsbn(value: string): boolean {
  const s = value.replace(/[\s-]/g, '').toUpperCase();
  if (/^\d{9}[\dX]$/.test(s)) {
    const sum = [...s].reduce((acc, ch, i) => acc + (ch === 'X' ? 10 : Number(ch)) * (10 - i), 0);
    return sum % 11 === 0;
  }
  if (/^97[89]\d{10}$/.test(s)) {
    const sum = [...s].reduce((acc, ch, i) => acc + Number(ch) * (i % 2 ? 3 : 1), 0);
    return sum % 10 === 0;
  }
  return false;
}

/** Digits of an ISBN (and X), to compare ISBNs written with or without hyphens. */
export const isbnKey = (isbn: string) => isbn.replace(/[^\dX]/gi, '').toUpperCase();

/** Highest price NUMERIC(10,2) can store. */
const MAX_PRICE = 99_999_999.99;

/** An image path from POST /uploads (or the current image's URL) in this kind's folder. */
const imagePath = (kind: UploadKind, required: string) =>
  z.string().transform((v, ctx) => {
    const path = toUploadPath(v, kind);
    if (!path) ctx.addIssue({ code: 'custom', message: required });
    return path ?? z.NEVER;
  });

const ADMIN_BOOK_STATUS = ['active', 'inactive'] as const;
const ADMIN_BOOK_STOCK = ['low', 'out'] as const;
export const ADMIN_BOOK_SORTS = [
  'newest',
  'title',
  'title_desc',
  'price_low',
  'price_high',
  'stock_low',
  'stock_high',
  'sold_high',
  'sold_low',
] as const;
export type AdminBookSort = (typeof ADMIN_BOOK_SORTS)[number];

export const adminBooksArgs = z.object({
  filter: orDefault(
    z
      .object({
        search: searchText,
        status: optional(z.enum(ADMIN_BOOK_STATUS)),
        formatCode: optional(z.string().trim().toLowerCase().max(20)),
        /** Printed books at or below inventory.lowStockThreshold (low) or at 0 (out). T-11.8 */
        stock: optional(z.enum(ADMIN_BOOK_STOCK)),
      })
      .default({}),
  ),
  sort: orDefault(z.enum(ADMIN_BOOK_SORTS).default('newest')),
  page: pageInput,
});
export type AdminBookFilter = z.infer<typeof adminBooksArgs>['filter'];

export const adminBookIdArgs = z.object({ id: id('Unknown book') });
export const adminSetBookActiveArgs = z.object({ id: id('Unknown book'), active: z.boolean() });

/** Copies in stock (printed books; eBooks ignore it). Same rule in the form and the list. */
const stockQty = z
  .number()
  .int('Use a whole number')
  .min(0, 'Stock cannot be negative')
  .max(1_000_000, 'At most 1,000,000');

/** Stock edited straight from the book list (T-11.8, FR-ADM-09). */
export const adminSetBookStockArgs = z.object({ id: id('Unknown book'), stockQty });

/** Every field of the book form (FR-ADM-07). References are checked in the service. */
export const adminBookInput = z
  .object({
    title: z.string().trim().min(1, 'Enter the title').max(255, 'At most 255 characters'),
    /** Empty on create: made from the title (and made unique). Empty on update: unchanged. */
    slug: optional(slug),
    shortDescription: z
      .string()
      .trim()
      .min(1, 'Enter a short description')
      .max(300, 'At most 300 characters'),
    description: optional(z.string().trim().max(20000, 'At most 20,000 characters')).transform(
      (v) => v ?? null,
    ),
    isbn: optional(
      z
        .string()
        .trim()
        .max(17, 'At most 17 characters')
        .regex(/^[\dXx -]+$/, 'Use digits and hyphens, e.g. 978-93-5543-219-3')
        .refine(isValidIsbn, 'Not a valid ISBN-10 or ISBN-13 (check the digits)'),
    ).transform((v) => v?.replace(/\s+/g, '-').toUpperCase() ?? null),
    authorId: id('Choose a writer'),
    publisherId: optional(id('Unknown publisher')).transform((v) => v ?? null),
    formatCode: z.string().trim().toLowerCase().min(1, 'Choose a format').max(20),
    languageCode: z.string().trim().toLowerCase().min(1, 'Choose a language').max(10),
    categoryIds: z
      .array(id('Unknown category'))
      .min(1, 'Choose at least one category')
      .max(10, 'At most 10 categories')
      .transform((ids) => [...new Set(ids)]),
    primaryCategoryId: id('Choose the primary category'),
    price: z
      .string()
      .transform(Number)
      .pipe(
        z.number().gt(0, 'The price must be more than 0').max(MAX_PRICE, 'The price is too high'),
      )
      .transform((n) => n.toFixed(2)),
    stockQty,
    publishedAt: isoDate.transform((v) => v ?? null),
    coverFront: imagePath('cover', 'Upload a front cover (JPEG, PNG or WebP)'),
    coverBack: optional(imagePath('cover', 'Upload the back cover again')).transform(
      (v) => v ?? null,
    ),
    /** Catalogs the book is in: they decide who sees it in the shop (FR-CAT-05). */
    catalogIds: z
      .array(id('Unknown catalog'))
      .min(1, 'Choose at least one catalog, or the book will not show in the shop')
      .max(20)
      .transform((ids) => [...new Set(ids)]),
  })
  .refine((b) => b.categoryIds.includes(b.primaryCategoryId), {
    message: 'The primary category must be one of the chosen categories',
    path: ['primaryCategoryId'],
  });
export type AdminBookInput = z.infer<typeof adminBookInput>;

export const adminCreateBookArgs = z.object({ input: adminBookInput });
export const adminUpdateBookArgs = z.object({ id: id('Unknown book'), input: adminBookInput });

// ---- Admin Console: writers and publishers (T-11.9, FR-ADM-10) ------------------------

export const ADMIN_BRAND_SORTS = ['name', 'name_desc', 'books_high', 'books_low'] as const;
export type AdminBrandSort = (typeof ADMIN_BRAND_SORTS)[number];

/** Writer or publisher list: name or slug search, sort, page. */
export const adminBrandsArgs = z.object({
  search: searchText,
  sort: orDefault(z.enum(ADMIN_BRAND_SORTS).default('name')),
  page: pageInput,
});

const brandName = (required: string) =>
  z.string().trim().min(1, required).max(150, 'At most 150 characters');
/** Empty: made from the name on create (made unique), unchanged on update. */
const brandSlug = optional(slug.max(150, 'At most 150 characters'));

/** A web site: http(s) only; "example.com" becomes "https://example.com". */
const website = optional(
  z
    .string()
    .trim()
    .max(255, 'At most 255 characters')
    .transform((v) => (/^[a-z][a-z\d+.-]*:/i.test(v) ? v : `https://${v}`))
    .refine((v) => {
      try {
        const url = new URL(v);
        return /^https?:$/.test(url.protocol) && url.hostname.includes('.') && v.length <= 255;
      } catch {
        return false;
      }
    }, 'Enter a web address, e.g. https://example.com'),
).transform((v) => v ?? null);

export const adminAuthorInput = z.object({
  name: brandName('Enter the name'),
  slug: brandSlug,
  bio: optional(z.string().trim().max(5000, 'At most 5,000 characters')).transform(
    (v) => v ?? null,
  ),
  /** Path from POST /uploads?kind=author, or the current photoUrl. Empty removes the photo. */
  photo: optional(imagePath('author', 'Upload the photo again')).transform((v) => v ?? null),
});
export type AdminAuthorInput = z.infer<typeof adminAuthorInput>;

export const adminPublisherInput = z.object({
  name: brandName('Enter the name'),
  slug: brandSlug,
  website,
});
export type AdminPublisherInput = z.infer<typeof adminPublisherInput>;

export const adminAuthorIdArgs = z.object({ id: id('Unknown writer') });
export const adminPublisherIdArgs = z.object({ id: id('Unknown publisher') });
export const adminCreateAuthorArgs = z.object({ input: adminAuthorInput });
export const adminUpdateAuthorArgs = z.object({
  id: id('Unknown writer'),
  input: adminAuthorInput,
});
export const adminCreatePublisherArgs = z.object({ input: adminPublisherInput });
export const adminUpdatePublisherArgs = z.object({
  id: id('Unknown publisher'),
  input: adminPublisherInput,
});

// ---- Admin Console: categories (T-11.10, FR-ADM-11) ---------------------------------

/** Deepest level a category can sit at (1 = top level); the breadcrumb shows them all. */
export const MAX_CATEGORY_DEPTH = 5;

export const adminCategoryInput = z.object({
  name: z.string().trim().min(1, 'Enter the name').max(100, 'At most 100 characters'),
  /** Empty: made from the name on create (made unique), unchanged on update. */
  slug: optional(slug.max(100, 'At most 100 characters')),
  /** Null: a top-level category. Loops and depth are checked in the service. */
  parentId: optional(id('Choose the parent category')).transform((v) => v ?? null),
  /** Sidebar order, smallest first; empty on create puts it last. */
  sortOrder: optional(
    z.number().int('Use a whole number').min(0, 'Use 0 or more').max(9999, 'At most 9,999'),
  ),
  showInSidebar: z.boolean(),
});
export type AdminCategoryInput = z.infer<typeof adminCategoryInput>;

export const adminCategoryIdArgs = z.object({ id: id('Unknown category') });
export const adminCreateCategoryArgs = z.object({ input: adminCategoryInput });
export const adminUpdateCategoryArgs = z.object({
  id: id('Unknown category'),
  input: adminCategoryInput,
});

// ---- Admin Console: coupons (T-11.11, FR-ADM-12) -------------------------------------

/** A real calendar day (2026-02-31 is refused), as YYYY-MM-DD. */
const calendarDay = (required: string) =>
  z
    .string({ error: required })
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2026-12-14')
    .refine((v) => {
      const d = new Date(`${v}T00:00:00Z`);
      return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v);
    }, 'This date does not exist');

/** A money amount from a Decimal string, rounded to paise. */
const amount = (rule: z.ZodNumber) =>
  z
    .string()
    .transform(Number)
    .pipe(rule.max(MAX_PRICE, 'The amount is too high'))
    .transform((n) => n.toFixed(2));

const ADMIN_COUPON_STATUS = ['active', 'scheduled', 'expired', 'used_up', 'inactive'] as const;
export type AdminCouponStatus = (typeof ADMIN_COUPON_STATUS)[number];
export const ADMIN_COUPON_SORTS = ['newest', 'code', 'code_desc', 'used_high', 'used_low'] as const;
export type AdminCouponSort = (typeof ADMIN_COUPON_SORTS)[number];

export const adminCouponsArgs = z.object({
  filter: orDefault(
    z.object({ search: searchText, status: optional(z.enum(ADMIN_COUPON_STATUS)) }).default({}),
  ),
  sort: orDefault(z.enum(ADMIN_COUPON_SORTS).default('newest')),
  page: pageInput,
});
export type AdminCouponFilter = z.infer<typeof adminCouponsArgs>['filter'];

const limit = (max: number) =>
  z
    .number()
    .int('Use a whole number')
    .min(1, 'Use 1 or more')
    .max(max, `At most ${max.toLocaleString('en-IN')}`);

/**
 * Coupon form (FR-ADM-12). The code is unique (checked in the service) and stored upper
 * case. Percent coupons take 1–100; maxDiscount only applies to them. Days are whole days
 * in the store's time zone: valid from 00:00 of validFrom to 23:59:59 of validTo.
 */
export const adminCouponInput = z
  .object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(
        /^[A-Z0-9][A-Z0-9_-]{2,29}$/,
        'Use 3–30 letters, numbers, dashes or underscores, e.g. WELCOME100',
      ),
    description: optional(z.string().trim().max(255, 'At most 255 characters')).transform(
      (v) => v ?? null,
    ),
    discountType: z.enum(['flat', 'percent']),
    discountValue: amount(z.number().gt(0, 'Enter a value more than 0')),
    maxDiscount: optional(amount(z.number().gt(0, 'Enter an amount more than 0'))).transform(
      (v) => v ?? null,
    ),
    minOrderAmount: optional(amount(z.number().min(0, 'Cannot be negative'))).transform(
      (v) => v ?? '0.00',
    ),
    validFrom: calendarDay('Choose the first day'),
    validTo: optional(calendarDay('Choose the last day')).transform((v) => v ?? null),
    usageLimit: optional(limit(1_000_000)).transform((v) => v ?? null),
    perUserLimit: orDefault(limit(1000).default(1)),
  })
  .superRefine((c, ctx) => {
    const value = Number(c.discountValue);
    if (c.discountType === 'percent' && (value < 1 || value > 100))
      ctx.addIssue({
        code: 'custom',
        path: ['discountValue'],
        message: 'A percent discount is 1 to 100',
      });
    if (c.validTo && c.validTo < c.validFrom)
      ctx.addIssue({
        code: 'custom',
        path: ['validTo'],
        message: 'The last day must be on or after the first day',
      });
    if (c.usageLimit !== null && c.perUserLimit > c.usageLimit)
      ctx.addIssue({
        code: 'custom',
        path: ['perUserLimit'],
        message: 'Cannot be more than the total limit',
      });
  })
  // A cap only makes sense for percent coupons; a flat coupon is its own cap.
  .transform((c) => ({ ...c, maxDiscount: c.discountType === 'percent' ? c.maxDiscount : null }));
export type AdminCouponInput = z.infer<typeof adminCouponInput>;

export const adminCouponIdArgs = z.object({ id: id('Unknown coupon') });
export const adminCreateCouponArgs = z.object({ input: adminCouponInput });
export const adminUpdateCouponArgs = z.object({
  id: id('Unknown coupon'),
  input: adminCouponInput,
});
export const adminSetCouponActiveArgs = z.object({ id: id('Unknown coupon'), active: z.boolean() });

// ---- Admin Console: customers (T-11.13, FR-ADM-13) -------------------------------------

export const ADMIN_CUSTOMER_SORTS = [
  'newest',
  'oldest',
  'name',
  'name_desc',
  'orders_high',
  'orders_low',
  'spent_high',
  'spent_low',
  'points_high',
  'points_low',
] as const;
export type AdminCustomerSort = (typeof ADMIN_CUSTOMER_SORTS)[number];

/** Account list: search on name, e-mail or phone; role (none: both); active; joined days. */
export const adminCustomersArgs = z.object({
  filter: orDefault(
    z
      .object({
        search: searchText,
        role: optional(z.enum(['customer', 'admin'])),
        status: optional(z.enum(['active', 'inactive'])),
        joinedFrom: optional(calendarDay('Use a date like 2026-12-14')),
        joinedTo: optional(calendarDay('Use a date like 2026-12-14')),
      })
      .refine((f) => !f.joinedFrom || !f.joinedTo || f.joinedFrom <= f.joinedTo, {
        message: 'The end date must be on or after the start date',
        path: ['joinedTo'],
      })
      .default({}),
  ),
  sort: orDefault(z.enum(ADMIN_CUSTOMER_SORTS).default('newest')),
  page: pageInput,
});
export const adminCustomerArgs = z.object({ id: id('Unknown customer') });
export const adminSetUserActiveArgs = z.object({ id: id('Unknown customer'), active: z.boolean() });

// ---- Admin Console: gift point adjustments (T-11.15, FR-ADM-15) ------------------------

/** Most points one adjustment may add or remove. */
export const MAX_POINTS_ADJUSTMENT = 100_000;
export const adminAdjustPointsArgs = z.object({
  userId: id('Unknown customer'),
  points: z
    .number({ error: 'Enter the number of points' })
    .int('Use a whole number')
    .refine((n) => n !== 0, 'Enter a number other than 0')
    .refine((n) => Math.abs(n) <= MAX_POINTS_ADJUSTMENT, {
      message: `At most ${MAX_POINTS_ADJUSTMENT.toLocaleString('en-IN')} points at a time`,
    }),
  reason: z
    .string({ error: 'Enter the reason' })
    .trim()
    .min(1, 'Enter the reason')
    .max(200, 'At most 200 characters'),
});

// ---- Admin Console: reviews (T-11.16, FR-ADM-16) ---------------------------------------

export const ADMIN_REVIEW_SORTS = ['newest', 'oldest', 'rating_high', 'rating_low'] as const;
export type AdminReviewSort = (typeof ADMIN_REVIEW_SORTS)[number];
export const adminReviewsArgs = z.object({
  filter: orDefault(
    z
      .object({
        search: searchText,
        rating: optional(z.number().int().min(1, 'Use 1 to 5').max(5, 'Use 1 to 5')),
        status: optional(z.enum(['visible', 'hidden'])),
      })
      .default({}),
  ),
  sort: orDefault(z.enum(ADMIN_REVIEW_SORTS).default('newest')),
  page: pageInput,
});
export const adminSetReviewHiddenArgs = z.object({
  id: id('Unknown review'),
  hidden: z.boolean(),
});

const adminName = z.string().trim().min(1, 'Required').max(150);
const storeId = id('Unknown store');
export const createStoreArgs = z.object({
  input: z.object({ name: adminName, slug: slug.max(150) }),
});
const catalogRoles = z
  .array(z.enum(['guest', 'customer', 'admin']))
  .min(1, 'Choose at least one role');
const catalogBookIds = orDefault(
  z.array(id('Unknown book')).max(1000, 'At most 1,000 books').default([]),
);
export const createCatalogArgs = z.object({
  input: z.object({
    storeId,
    name: adminName,
    slug: slug.max(150),
    visibleTo: catalogRoles,
    bookIds: catalogBookIds,
  }),
});

// ---- Store administration: the missing update calls (T-11.17, FR-ADM-17) -------------

export const storeIdArgs = z.object({ id: storeId });
export const catalogIdArgs = z.object({ id: id('Unknown catalog') });
export const updateStoreArgs = z.object({
  id: storeId,
  input: z.object({ name: adminName, slug: slug.max(150), isActive: z.boolean() }),
});
/** Replaces everything: roles and books are the full new lists. */
export const updateCatalogArgs = z.object({
  id: id('Unknown catalog'),
  input: z.object({
    name: adminName,
    slug: slug.max(150),
    isActive: z.boolean(),
    visibleTo: catalogRoles,
    bookIds: catalogBookIds,
  }),
});
export const setStorePolicyActiveArgs = z.object({
  id: id('Unknown policy'),
  active: z.boolean(),
});
export const storePolicyArgs = z.object({
  input: z.object({
    storeId,
    type: z.enum(POLICY_TYPES),
    title: adminName,
    content: z.string().trim().min(1, 'Required').max(20000),
  }),
});

// ---- Admin Console: reports (T-11.18, FR-ADM-18) ---------------------------------------

export const REPORT_GROUPS = ['day', 'month'] as const;
export type ReportGroup = (typeof REPORT_GROUPS)[number];
/** Longest range per grouping: a year of days, ten years of months. */
export const MAX_REPORT_DAYS = 366;
export const MAX_REPORT_MONTHS = 120;
const BESTSELLER_LIMIT = 50;

const monthsBetween = (from: string, to: string) =>
  (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 +
  Number(to.slice(5, 7)) -
  Number(from.slice(5, 7)) +
  1;
const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;

/**
 * Sales report range: whole days in the store's time zone. Without days it is the start of
 * this month up to today; without a start, the 1st of the end's month. `to` must not be before
 * `from`; a day grouping covers at most 366 days, a month grouping at most 120 months.
 */
export const adminSalesReportArgs = z
  .object({
    from: optional(calendarDay('Use a date like 2026-12-14')),
    to: optional(calendarDay('Use a date like 2026-12-14')),
    groupBy: orDefault(z.enum(REPORT_GROUPS).default('day')),
    bestsellers: orDefault(
      z
        .number()
        .int('Use a whole number')
        .min(1, 'Use 1 or more')
        .max(BESTSELLER_LIMIT, `At most ${BESTSELLER_LIMIT}`)
        .default(10),
    ),
  })
  .transform(({ from, to, ...rest }) => {
    // A missing end is today; a missing start is the 1st of the end's month.
    const end = to ?? storeDate(new Date());
    return { ...rest, from: from ?? `${end.slice(0, 8)}01`, to: end };
  })
  .superRefine((a, ctx) => {
    if (a.to < a.from) {
      ctx.addIssue({ code: 'custom', path: ['to'], message: 'Use a day on or after the start' });
      return;
    }
    if (a.groupBy === 'day' && daysBetween(a.from, a.to) > MAX_REPORT_DAYS)
      ctx.addIssue({
        code: 'custom',
        path: ['to'],
        message: `By day, choose at most ${MAX_REPORT_DAYS} days, or group by month`,
      });
    if (a.groupBy === 'month' && monthsBetween(a.from, a.to) > MAX_REPORT_MONTHS)
      ctx.addIssue({
        code: 'custom',
        path: ['to'],
        message: `By month, choose at most ${MAX_REPORT_MONTHS} months`,
      });
  });
