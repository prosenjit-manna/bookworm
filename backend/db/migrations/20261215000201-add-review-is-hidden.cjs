'use strict';

/**
 * Review moderation (T-11.16, FR-ADM-16, BR-06): reviews.is_hidden. A hidden review leaves
 * the product page and does not count in books.rating_avg / rating_count. Existing reviews
 * stay visible. Undo shows every review again, so it first recounts the ratings of books
 * that had hidden reviews, then drops the column.
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('reviews', 'is_hidden', {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    });
  },
  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.sequelize.query(
        `UPDATE books b
            SET rating_avg = COALESCE((SELECT ROUND(AVG(r.rating), 1) FROM reviews r WHERE r.book_id = b.id), 0),
                rating_count = (SELECT COUNT(*) FROM reviews r WHERE r.book_id = b.id),
                updated_at = now()
          WHERE b.id IN (SELECT book_id FROM reviews WHERE is_hidden)`,
        { transaction },
      );
      await queryInterface.removeColumn('reviews', 'is_hidden', { transaction });
    });
  },
};
