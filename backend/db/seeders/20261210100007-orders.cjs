'use strict';
const {
  seed,
  storeConfig,
  randomUUID,
  DAY_MS,
  HOUR_MS,
  stamps,
  dateOnly,
  idMap,
  ref,
} = require('../seed-helpers.cjs');

const PAID = new Set(['confirmed', 'shipped', 'delivered', 'cancelled', 'returned', 'refunded']);

/**
 * Order history with items, payments and shipments, plus the gift-point ledger.
 * Dates are relative to now (placedDaysAgo), so the 48-hour cancel window and
 * "this month" stay valid whenever you seed. Amounts are pre-computed in the seed
 * data with the store config defaults.
 */
module.exports = {
  async up(queryInterface) {
    const now = Date.now();
    const { cancelWindowHours } = storeConfig.order;
    const { estimateDays } = storeConfig.delivery;

    await queryInterface.sequelize.transaction(async (transaction) => {
      const users = await idMap(queryInterface, 'users', 'email', transaction);
      const coupons = await idMap(queryInterface, 'coupons', 'code', transaction);
      const [bookRows] = await queryInterface.sequelize.query(
        `SELECT b.id, b.slug, b.title, b.cover_front_url, a.name AS author_name, f.name AS format_name, f.is_digital
           FROM books b JOIN authors a ON a.id = b.author_id JOIN book_formats f ON f.id = b.format_id`,
        { transaction },
      );
      const books = new Map(bookRows.map((b) => [b.slug, b]));
      const addresses = new Map(seed.addresses.map((a) => [a.user, a]));
      const orderIds = new Map();

      for (const o of seed.orders) {
        const id = randomUUID();
        orderIds.set(o.ref, id);
        const placedAt = new Date(now - o.placedDaysAgo * DAY_MS);
        const paid = PAID.has(o.status);
        const a = ref(addresses, o.address, 'address');
        const p = o.pricing;
        const couponCode = o.coupon ? o.coupon.toUpperCase() : null;

        await queryInterface.bulkInsert(
          'orders',
          [
            {
              id,
              order_number: o.orderNumber,
              user_id: ref(users, o.user, 'user'),
              status: o.status,
              shipping_address: JSON.stringify({
                firstName: a.firstName,
                lastName: a.lastName,
                email: a.email,
                phoneCode: a.phoneCode,
                phone: a.phone,
                line1: a.line1,
                line2: a.line2,
                city: a.city,
                state: a.state,
                pin: a.pin,
                country: a.country,
              }),
              subtotal: p.subtotal,
              tax_rate: p.taxRate,
              tax_amount: p.taxAmount,
              delivery_charge: p.deliveryCharge,
              coupon_id: couponCode ? ref(coupons, couponCode, 'coupon') : null,
              coupon_code: couponCode,
              discount_amount: p.discountAmount,
              points_redeemed: p.pointsRedeemed,
              points_value: p.pointsValue,
              total_amount: p.totalAmount,
              points_earned: p.pointsEarned,
              placed_at: placedAt,
              confirmed_at: paid ? placedAt : null,
              // BR-01: the window is copied onto the order when it is confirmed.
              cancellable_until: paid
                ? new Date(placedAt.getTime() + cancelWindowHours * HOUR_MS)
                : null,
              ...stamps(placedAt),
            },
          ],
          { transaction },
        );

        const deliveryDate = dateOnly(new Date(placedAt.getTime() + estimateDays * DAY_MS));
        await queryInterface.bulkInsert(
          'order_items',
          o.items.map((i) => {
            const b = ref(books, i.book, 'book');
            return {
              id: randomUUID(),
              order_id: id,
              book_id: b.id,
              title: b.title,
              author_name: b.author_name,
              format_name: b.format_name,
              cover_url: b.cover_front_url,
              unit_price: i.unitPrice,
              quantity: i.quantity,
              line_total: (Number(i.unitPrice) * i.quantity).toFixed(2),
              estimated_delivery_date: b.is_digital ? null : deliveryDate,
              ...stamps(placedAt),
            };
          }),
          { transaction },
        );

        const pay = o.payment;
        await queryInterface.bulkInsert(
          'payments',
          [
            {
              id: randomUUID(),
              order_id: id,
              method: pay.method,
              status: pay.status,
              amount: p.totalAmount,
              gateway_ref: `SEED-${o.orderNumber}`,
              card_brand: pay.cardBrand ?? null,
              card_last4: pay.cardLast4 ?? null,
              upi_id: pay.upiId ?? null,
              paid_at: pay.status === 'succeeded' ? placedAt : null,
              ...stamps(placedAt),
            },
          ],
          { transaction },
        );

        if (o.shipment) {
          const s = o.shipment;
          const delivered = s.status === 'delivered';
          await queryInterface.bulkInsert(
            'shipments',
            [
              {
                id: randomUUID(),
                order_id: id,
                status: s.status,
                carrier: s.carrier,
                tracking_number: s.trackingNumber,
                estimated_delivery_date: deliveryDate,
                shipped_at:
                  delivered || s.status === 'shipped'
                    ? new Date(placedAt.getTime() + DAY_MS)
                    : null,
                delivered_at: delivered
                  ? new Date(placedAt.getTime() + (estimateDays - 1) * DAY_MS)
                  : null,
                ...stamps(placedAt),
              },
            ],
            { transaction },
          );
        }

        if (couponCode) {
          await queryInterface.sequelize.query(
            'UPDATE coupons SET used_count = used_count + 1 WHERE code = :code',
            {
              replacements: { code: couponCode },
              transaction,
            },
          );
        }
      }

      // Gift-point ledger: running balance per wallet, then the wallet total.
      const [walletRows] = await queryInterface.sequelize.query(
        'SELECT w.id, u.email FROM wallets w JOIN users u ON u.id = w.user_id',
        { transaction },
      );
      const wallets = new Map(walletRows.map((w) => [w.email, w.id]));
      for (const w of seed.wallets) {
        let balance = 0;
        const rows = w.transactions.map((t) => {
          balance += t.points;
          return {
            id: randomUUID(),
            wallet_id: ref(wallets, w.user, 'wallet'),
            order_id: t.order ? ref(orderIds, t.order, 'order') : null,
            type: t.type,
            points: t.points,
            balance_after: balance,
            note: t.note,
            ...stamps(),
          };
        });
        if (rows.length)
          await queryInterface.bulkInsert('gift_point_transactions', rows, { transaction });
        await queryInterface.bulkUpdate(
          'wallets',
          { points_balance: balance },
          { id: ref(wallets, w.user, 'wallet') },
          { transaction },
        );
      }
    });
  },
  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const orderNumbers = seed.orders.map((o) => o.orderNumber);
      const [rows] = await queryInterface.sequelize.query(
        'SELECT id FROM orders WHERE order_number IN (:orderNumbers)',
        { replacements: { orderNumbers }, transaction },
      );
      const ids = rows.map((r) => r.id);
      const [walletRows] = await queryInterface.sequelize.query(
        'SELECT w.id FROM wallets w JOIN users u ON u.id = w.user_id WHERE u.email IN (:emails)',
        { replacements: { emails: seed.wallets.map((w) => w.user) }, transaction },
      );
      const walletIds = walletRows.map((w) => w.id);
      if (walletIds.length) {
        await queryInterface.bulkDelete(
          'gift_point_transactions',
          { wallet_id: walletIds },
          { transaction },
        );
        await queryInterface.bulkUpdate(
          'wallets',
          { points_balance: 0 },
          { id: walletIds },
          { transaction },
        );
      }
      for (const o of seed.orders.filter((x) => x.coupon)) {
        await queryInterface.sequelize.query(
          'UPDATE coupons SET used_count = GREATEST(used_count - 1, 0) WHERE code = :code',
          { replacements: { code: o.coupon.toUpperCase() }, transaction },
        );
      }
      // Items, payments and shipments go with the orders (ON DELETE CASCADE).
      if (ids.length) await queryInterface.bulkDelete('orders', { id: ids }, { transaction });
    });
  },
};
