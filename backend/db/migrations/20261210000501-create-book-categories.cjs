'use strict';
const { timestamps, fk } = require('../migration-helpers.cjs');

/** Join table: genre tags on a book. Composite primary key (book_id, category_id). */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        'book_categories',
        {
          book_id: fk(Sequelize.UUID, 'books', { onDelete: 'CASCADE', primaryKey: true }),
          category_id: fk(Sequelize.UUID, 'categories', { onDelete: 'CASCADE', primaryKey: true }),
          ...timestamps(Sequelize),
        },
        { transaction },
      );
      // The primary key covers book_id look-ups; index the second column too.
      await queryInterface.addIndex('book_categories', ['category_id'], { transaction });
    });
  },
  async down(queryInterface) {
    await queryInterface.dropTable('book_categories');
  },
};
