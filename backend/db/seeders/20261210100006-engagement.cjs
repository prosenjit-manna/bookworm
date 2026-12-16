'use strict';
const { seed, randomUUID, stamps, idMap, ref } = require('../seed-helpers.cjs');

/** Reviews (and each book's rating), wishlists and saved carts. */
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const users = await idMap(queryInterface, 'users', 'email', transaction);
      const books = await idMap(queryInterface, 'books', 'slug', transaction);
      const coupons = await idMap(queryInterface, 'coupons', 'code', transaction);

      await queryInterface.bulkInsert(
        'reviews',
        seed.reviews.map((r) => ({
          id: randomUUID(),
          book_id: ref(books, r.book, 'book'),
          user_id: ref(users, r.user, 'user'),
          rating: r.rating,
          comment: r.comment,
          ...stamps(),
        })),
        { transaction },
      );
      // rating_avg / rating_count are kept on the book for fast listing; fill them from the reviews.
      await queryInterface.sequelize.query(
        `UPDATE books b
            SET rating_avg = s.avg, rating_count = s.count
           FROM (SELECT book_id, ROUND(AVG(rating), 1) AS avg, COUNT(*) AS count
                   FROM reviews GROUP BY book_id) s
          WHERE s.book_id = b.id`,
        { transaction },
      );

      await queryInterface.bulkInsert(
        'wishlist_items',
        seed.wishlist.map((w) => ({
          id: randomUUID(),
          user_id: ref(users, w.user, 'user'),
          book_id: ref(books, w.book, 'book'),
          ...stamps(),
        })),
        { transaction },
      );

      for (const c of seed.carts) {
        const cartId = randomUUID();
        await queryInterface.bulkInsert(
          'carts',
          [
            {
              id: cartId,
              user_id: ref(users, c.user, 'user'),
              coupon_id: c.coupon ? ref(coupons, c.coupon.toUpperCase(), 'coupon') : null,
              points_to_redeem: c.pointsToRedeem,
              ...stamps(),
            },
          ],
          { transaction },
        );
        await queryInterface.bulkInsert(
          'cart_items',
          c.items.map((i) => ({
            id: randomUUID(),
            cart_id: cartId,
            book_id: ref(books, i.book, 'book'),
            quantity: i.quantity,
            ...stamps(),
          })),
          { transaction },
        );
      }
    });
  },
  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const users = await idMap(queryInterface, 'users', 'email', transaction);
      const userIds = seed.users.map((u) => users.get(u.email.toLowerCase())).filter(Boolean);
      if (userIds.length === 0) return;
      // cart_items go with the carts (ON DELETE CASCADE).
      await queryInterface.bulkDelete('carts', { user_id: userIds }, { transaction });
      await queryInterface.bulkDelete('wishlist_items', { user_id: userIds }, { transaction });
      await queryInterface.bulkDelete('reviews', { user_id: userIds }, { transaction });
      await queryInterface.sequelize.query(
        `UPDATE books b
            SET rating_avg = COALESCE(s.avg, 0), rating_count = COALESCE(s.count, 0)
           FROM books b2
           LEFT JOIN (SELECT book_id, ROUND(AVG(rating), 1) AS avg, COUNT(*) AS count
                        FROM reviews GROUP BY book_id) s ON s.book_id = b2.id
          WHERE b.id = b2.id`,
        { transaction },
      );
    });
  },
};
