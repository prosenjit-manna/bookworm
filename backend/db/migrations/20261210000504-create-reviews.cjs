'use strict';
const { uuidPk, timestamps, fk, check } = require('../migration-helpers.cjs');

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        'reviews',
        {
          id: uuidPk(Sequelize),
          book_id: fk(Sequelize.UUID, 'books', { onDelete: 'CASCADE' }),
          user_id: fk(Sequelize.UUID, 'users', { onDelete: 'CASCADE' }),
          rating: { type: Sequelize.SMALLINT, allowNull: false },
          // The app enforces review.maxLength from config; the column is wider on purpose.
          comment: { type: Sequelize.STRING(500) },
          ...timestamps(Sequelize),
        },
        { transaction },
      );
      await check(
        queryInterface,
        'reviews',
        'reviews_rating_range',
        'rating BETWEEN 1 AND 5',
        transaction,
      );
      // One review per user per book; also serves book_id look-ups.
      await queryInterface.addIndex('reviews', ['book_id', 'user_id'], {
        unique: true,
        transaction,
      });
      await queryInterface.addIndex('reviews', ['user_id'], { transaction });
    });
  },
  async down(queryInterface) {
    await queryInterface.dropTable('reviews');
  },
};
