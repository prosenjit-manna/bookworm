// Admin Console: coupons (T-11.11, FR-ADM-12, FR-ORD-08, BR-10).
//
// - The list shows every coupon, also inactive, expired and used-up ones, with a status that
//   says what a customer gets when they try it now (same order of checks as couponService).
// - Create and update check the form (graphql/validation.ts) and here that the code is
//   unique (codes are stored upper case) and that the total limit is not below the uses so
//   far. Validity is whole days in the store's time zone; an unchanged day keeps its stored
//   time, so saving a form does not move it.
// - Coupons are never deleted (BR-10): adminSetCouponActive turns them off. couponService
//   refuses an inactive coupon (applyCoupon) and a cart that has one loses the discount, so
//   checkout never uses it. Orders copy the code and discount, so past orders do not change.

import { Op, UniqueConstraintError, literal, type Order, type WhereOptions } from 'sequelize';
import { sequelize } from '../db/sequelize.js';
import { appError } from '../graphql/errors.js';
import type {
  AdminCouponFilter,
  AdminCouponInput,
  AdminCouponSort,
  AdminCouponStatus,
} from '../graphql/validation.js';
import type { Coupon } from '../models/Coupon.js';
import { models } from '../models/index.js';
import { endOfStoreDay, startOfStoreDay, storeDate } from '../utils/storeTime.js';
import { likeEscape, toPage, type PageArgs } from './bookService.js';

/** What a customer gets when they try the coupon now (checks in couponService's order). */
export function couponStatus(c: Coupon, now = new Date()): AdminCouponStatus {
  if (!c.isActive) return 'inactive';
  if (c.validFrom > now) return 'scheduled';
  if (c.validTo && c.validTo < now) return 'expired';
  if (c.usageLimit != null && c.usedCount >= c.usageLimit) return 'used_up';
  return 'active';
}

const LIVE = `is_active AND valid_from <= now() AND (valid_to IS NULL OR valid_to >= now())`;
const STATUS_SQL: Record<AdminCouponStatus, string> = {
  inactive: 'NOT is_active',
  scheduled: 'is_active AND valid_from > now()',
  expired: 'is_active AND valid_from <= now() AND valid_to < now()',
  used_up: `${LIVE} AND usage_limit IS NOT NULL AND used_count >= usage_limit`,
  active: `${LIVE} AND (usage_limit IS NULL OR used_count < usage_limit)`,
};

const SORT: Record<AdminCouponSort, Order> = {
  newest: [
    ['createdAt', 'DESC'],
    ['id', 'DESC'],
  ],
  code: [['code', 'ASC']],
  code_desc: [['code', 'DESC']],
  used_high: [
    ['usedCount', 'DESC'],
    ['code', 'ASC'],
  ],
  used_low: [
    ['usedCount', 'ASC'],
    ['code', 'ASC'],
  ],
};

/** Every coupon: code / description search, status filter, sort, page. */
export async function listAdminCoupons(
  filter: AdminCouponFilter,
  sort: AdminCouponSort,
  page: PageArgs,
) {
  const where: WhereOptions[] = [];
  if (filter.search) {
    const pattern = `%${likeEscape(filter.search)}%`;
    where.push({
      [Op.or]: [{ code: { [Op.iLike]: pattern } }, { description: { [Op.iLike]: pattern } }],
    });
  }
  if (filter.status) where.push(literal(STATUS_SQL[filter.status]));
  const { rows, count } = await models.Coupon.findAndCountAll({
    where: { [Op.and]: where },
    order: SORT[sort],
    limit: page.pageSize,
    offset: (page.page - 1) * page.pageSize,
  });
  return toPage(rows, page, count);
}

type FieldErrors = Record<string, string>;
const invalid = (fieldErrors: FieldErrors) =>
  appError('BAD_USER_INPUT', 'Some fields are not valid.', { fieldErrors });

/** A day from the form as a stored time; the current value when the day did not change. */
function dayValue(day: string, current: Date | null | undefined, end: boolean): Date {
  if (current && storeDate(current) === day) return current;
  return end ? endOfStoreDay(day) : startOfStoreDay(day);
}

function couponValues(input: AdminCouponInput, current?: Coupon) {
  return {
    code: input.code,
    description: input.description,
    discountType: input.discountType,
    discountValue: input.discountValue,
    maxDiscount: input.maxDiscount,
    minOrderAmount: input.minOrderAmount,
    validFrom: dayValue(input.validFrom, current?.validFrom, false),
    validTo: input.validTo ? dayValue(input.validTo, current?.validTo, true) : null,
    usageLimit: input.usageLimit,
    perUserLimit: input.perUserLimit,
  };
}

const CODE_TAKEN = 'Another coupon already has this code';

async function codeTaken(code: string, id: string | null) {
  const clash = await models.Coupon.findOne({
    where: { code, ...(id ? { id: { [Op.ne]: id } } : {}) },
  });
  return clash !== null;
}

/** Two saves with the same code at once: the unique index decides. */
async function withUniqueCode<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof UniqueConstraintError) throw invalid({ 'input.code': CODE_TAKEN });
    throw error;
  }
}

export async function createCoupon(input: AdminCouponInput): Promise<Coupon> {
  if (await codeTaken(input.code, null)) throw invalid({ 'input.code': CODE_TAKEN });
  return withUniqueCode(() => models.Coupon.create({ ...couponValues(input), isActive: true }));
}

export async function updateCoupon(id: string, input: AdminCouponInput): Promise<Coupon> {
  return withUniqueCode(() =>
    sequelize.transaction(async (transaction) => {
      // Locked: an order confirmed meanwhile counts its use before the limit is checked.
      const coupon = await models.Coupon.findByPk(id, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!coupon) throw appError('NOT_FOUND', 'Coupon not found.');
      const errors: FieldErrors = {};
      if (await codeTaken(input.code, id)) errors['input.code'] = CODE_TAKEN;
      if (input.usageLimit !== null && input.usageLimit < coupon.usedCount)
        errors['input.usageLimit'] =
          `Already used ${coupon.usedCount} times, so the limit cannot be lower. Deactivate the coupon to stop it.`;
      if (Object.keys(errors).length) throw invalid(errors);
      return coupon.update(couponValues(input, coupon), { transaction });
    }),
  );
}

/** Turns a coupon on or off (BR-10: never deleted). Past orders keep their discount. */
export async function setCouponActive(id: string, active: boolean): Promise<Coupon> {
  const coupon = await models.Coupon.findByPk(id);
  if (!coupon) throw appError('NOT_FOUND', 'Coupon not found.');
  return coupon.update({ isActive: active });
}

/** Admin-only Coupon fields (the public view has only code, description and the discount). */
export const adminCouponFields = {
  validFromDate: (c: Coupon) => storeDate(c.validFrom),
  validToDate: (c: Coupon) => (c.validTo ? storeDate(c.validTo) : null),
  status: (c: Coupon) => couponStatus(c),
};
