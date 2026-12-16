'use strict';
const { timestamps, fk } = require('../migration-helpers.cjs');

/** Join table: books in a catalog. Composite primary key (catalog_id, book_id). */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        'catalog_books',
        {
          catalog_id: fk(Sequelize.UUID, 'catalogs', { onDelete: 'CASCADE', primaryKey: true }),
          book_id: fk(Sequelize.UUID, 'books', { onDelete: 'CASCADE', primaryKey: true }),
          ...timestamps(Sequelize),
        },
        { transaction },
      );
      // The primary key covers catalog_id look-ups; index the second column too.
      await queryInterface.addIndex('catalog_books', ['book_id'], { transaction });
    });
  },
  async down(queryInterface) {
    await queryInterface.dropTable('catalog_books');
  },
};
