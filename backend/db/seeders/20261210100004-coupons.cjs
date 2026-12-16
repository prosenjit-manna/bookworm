'use strict';
const { seed, randomUUID, stamps } = require('../seed-helpers.cjs');

/** Coupons, including an expired one for testing COUPON_INVALID. */
module.exports = {
  async up(queryInterface) {
    await queryInterface.bulkInsert(
      'coupons',
      seed.coupons.map((c) => ({
        id: randomUUID(),
        code: c.code.toUpperCase(),
        description: c.description,
        discount_type: c.discountType,
        discount_value: c.discountValue,
        max_discount: c.maxDiscount,
        min_order_amount: c.minOrderAmount,
        valid_from: new Date(c.validFrom),
        valid_to: c.validTo ? new Date(c.validTo) : null,
        usage_limit: c.usageLimit,
        per_user_limit: c.perUserLimit,
        is_active: c.isActive,
        ...stamps(),
      })),
    );
  },
  async down(queryInterface) {
    await queryInterface.bulkDelete('coupons', {
      code: seed.coupons.map((c) => c.code.toUpperCase()),
    });
  },
};
