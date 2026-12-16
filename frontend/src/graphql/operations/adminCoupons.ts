// Admin Console: coupons (T-11.11, FR-ADM-12, FR-ORD-08, BR-10). Enum values arrive upper
// case from the API and are lower-cased here, like the other admin mappers.

import { gql, type TypedDocumentNode } from '@apollo/client';
import { formatDay, formatPrice } from '../../utils/format';

export type CouponStatus = 'active' | 'scheduled' | 'expired' | 'used_up' | 'inactive';
export type AdminCouponSort = 'newest' | 'code' | 'code_desc' | 'used_high' | 'used_low';
export type DiscountType = 'flat' | 'percent';

interface RawCoupon {
  id: string;
  code: string;
  description: string | null;
  discountType: string;
  discountValue: string;
  maxDiscount: string | null;
  minOrderAmount: string;
  validFromDate: string;
  validToDate: string | null;
  usageLimit: number | null;
  perUserLimit: number;
  usedCount: number;
  isActive: boolean;
  status: string;
}

export interface AdminCoupon {
  id: string;
  code: string;
  description: string | null;
  discountType: DiscountType;
  discountValue: number;
  maxDiscount: number | null;
  minOrderAmount: number;
  /** YYYY-MM-DD in the store's time zone. */
  validFrom: string;
  validTo: string | null;
  usageLimit: number | null;
  perUserLimit: number;
  usedCount: number;
  isActive: boolean;
  status: CouponStatus;
}

export const toAdminCoupon = (c: RawCoupon): AdminCoupon => ({
  id: c.id,
  code: c.code,
  description: c.description,
  discountType: c.discountType.toLowerCase() as DiscountType,
  discountValue: Number(c.discountValue),
  maxDiscount: c.maxDiscount === null ? null : Number(c.maxDiscount),
  minOrderAmount: Number(c.minOrderAmount),
  validFrom: c.validFromDate,
  validTo: c.validToDate,
  usageLimit: c.usageLimit,
  perUserLimit: c.perUserLimit,
  usedCount: c.usedCount,
  isActive: c.isActive,
  status: c.status.toLowerCase() as CouponStatus,
});

export const couponStatusLabel: Record<CouponStatus, string> = {
  active: 'Active',
  scheduled: 'Scheduled',
  expired: 'Expired',
  used_up: 'Used up',
  inactive: 'Inactive',
};

/** What the customer sees the status as, in one line (for hints and the edit page). */
export const couponStatusHint: Record<CouponStatus, string> = {
  active: 'Customers can use it now.',
  scheduled: 'Active, but its first day has not come yet.',
  expired: 'Active, but its last day has passed.',
  used_up: 'Active, but it has been used as often as its total limit allows.',
  inactive: 'Deactivated: refused at checkout. Past orders keep their discount.',
};

/** "₹100 off" or "10% off, up to ₹150". */
export function discountLabel(
  c: Pick<AdminCoupon, 'discountType' | 'discountValue' | 'maxDiscount'>,
) {
  if (c.discountType === 'flat') return `${formatPrice(c.discountValue)} off`;
  const percent = `${Number(c.discountValue.toFixed(2))}% off`;
  return c.maxDiscount === null ? percent : `${percent}, up to ${formatPrice(c.maxDiscount)}`;
}

/** "1 Jan 2026 – 31 Jan 2026" or "From 1 Jan 2026, no end". */
export const validityLabel = (c: Pick<AdminCoupon, 'validFrom' | 'validTo'>) =>
  c.validTo
    ? `${formatDay(c.validFrom)} – ${formatDay(c.validTo)}`
    : `From ${formatDay(c.validFrom)}, no end`;

const FIELDS = `id code description discountType discountValue maxDiscount minOrderAmount
  validFromDate validToDate usageLimit perUserLimit usedCount isActive status`;

export interface AdminCouponsVariables {
  filter: { search?: string; status?: string };
  sort: string;
  page: { page: number; pageSize: number };
}

export const ADMIN_COUPONS_QUERY: TypedDocumentNode<
  { adminCoupons: { items: RawCoupon[]; pageInfo: { totalCount: number; totalPages: number } } },
  AdminCouponsVariables
> = gql`
  query AdminCoupons($filter: AdminCouponFilter, $sort: AdminCouponSort, $page: PageInput) {
    adminCoupons(filter: $filter, sort: $sort, page: $page) {
      items { ${FIELDS} }
      pageInfo { totalCount totalPages }
    }
  }
`;

export const ADMIN_COUPON_QUERY: TypedDocumentNode<
  { adminCoupon: RawCoupon | null },
  { id: string }
> = gql`
  query AdminCoupon($id: ID!) {
    adminCoupon(id: $id) { ${FIELDS} }
  }
`;

/** The coupon form's text values (inputs hold strings). */
export interface CouponFormValues {
  code: string;
  description: string;
  discountType: DiscountType;
  discountValue: string;
  maxDiscount: string;
  minOrderAmount: string;
  validFrom: string;
  validTo: string;
  usageLimit: string;
  perUserLimit: string;
}

export const toCouponFormValues = (c: AdminCoupon): CouponFormValues => ({
  code: c.code,
  description: c.description ?? '',
  discountType: c.discountType,
  discountValue: String(c.discountValue),
  maxDiscount: c.maxDiscount === null ? '' : String(c.maxDiscount),
  minOrderAmount: c.minOrderAmount ? String(c.minOrderAmount) : '',
  validFrom: c.validFrom,
  validTo: c.validTo ?? '',
  usageLimit: c.usageLimit === null ? '' : String(c.usageLimit),
  perUserLimit: String(c.perUserLimit),
});

/** AdminCouponInput from checked form values (see validateCoupon in the form). */
export const toCouponInput = (v: CouponFormValues) => ({
  code: v.code.trim().toUpperCase(),
  description: v.description.trim() || null,
  discountType: v.discountType.toUpperCase(),
  discountValue: v.discountValue.trim(),
  maxDiscount: v.discountType === 'percent' && v.maxDiscount.trim() ? v.maxDiscount.trim() : null,
  minOrderAmount: v.minOrderAmount.trim() || null,
  validFrom: v.validFrom,
  validTo: v.validTo || null,
  usageLimit: v.usageLimit.trim() ? Number(v.usageLimit) : null,
  perUserLimit: Number(v.perUserLimit),
});
type CouponInput = ReturnType<typeof toCouponInput>;

export const ADMIN_CREATE_COUPON_MUTATION: TypedDocumentNode<
  { adminCreateCoupon: RawCoupon },
  { input: CouponInput }
> = gql`
  mutation AdminCreateCoupon($input: AdminCouponInput!) {
    adminCreateCoupon(input: $input) { ${FIELDS} }
  }
`;

export const ADMIN_UPDATE_COUPON_MUTATION: TypedDocumentNode<
  { adminUpdateCoupon: RawCoupon },
  { id: string; input: CouponInput }
> = gql`
  mutation AdminUpdateCoupon($id: ID!, $input: AdminCouponInput!) {
    adminUpdateCoupon(id: $id, input: $input) { ${FIELDS} }
  }
`;

export const ADMIN_SET_COUPON_ACTIVE_MUTATION: TypedDocumentNode<
  { adminSetCouponActive: { id: string; isActive: boolean; status: string } },
  { id: string; active: boolean }
> = gql`
  mutation AdminSetCouponActive($id: ID!, $active: Boolean!) {
    adminSetCouponActive(id: $id, active: $active) {
      id
      isActive
      status
    }
  }
`;
