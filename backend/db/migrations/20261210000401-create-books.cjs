'use strict';
const { uuidPk, timestamps, fk, money, check } = require('../migration-helpers.cjs');

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        'books',
        {
          id: uuidPk(Sequelize),
          title: { type: Sequelize.STRING(255), allowNull: false },
          slug: { type: Sequelize.STRING(255), allowNull: false, unique: true },
          short_description: { type: Sequelize.STRING(300), allowNull: false },
          description: { type: Sequelize.TEXT },
          isbn: { type: Sequelize.STRING(17), unique: true },
          author_id: fk(Sequelize.UUID, 'authors', { onDelete: 'RESTRICT' }),
          publisher_id: fk(Sequelize.UUID, 'publishers', { allowNull: true, onDelete: 'SET NULL' }),
          format_id: fk(Sequelize.INTEGER, 'book_formats', { onDelete: 'RESTRICT' }),
          language_id: fk(Sequelize.INTEGER, 'languages', { onDelete: 'RESTRICT' }),
          primary_category_id: fk(Sequelize.UUID, 'categories', {
            allowNull: true,
            onDelete: 'SET NULL',
          }),
          price: { type: money(Sequelize), allowNull: false },
          stock_qty: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
          cover_front_url: { type: Sequelize.STRING(500), allowNull: false },
          cover_back_url: { type: Sequelize.STRING(500) },
          published_at: { type: Sequelize.DATEONLY },
          copies_sold: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
          rating_avg: { type: Sequelize.DECIMAL(2, 1), allowNull: false, defaultValue: 0 },
          rating_count: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
          is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
          ...timestamps(Sequelize),
        },
        { transaction },
      );
      await check(queryInterface, 'books', 'books_price_positive', 'price > 0', transaction);
      await check(
        queryInterface,
        'books',
        'books_stock_non_negative',
        'stock_qty >= 0',
        transaction,
      );
      await check(
        queryInterface,
        'books',
        'books_rating_range',
        'rating_avg BETWEEN 0 AND 5',
        transaction,
      );

      for (const column of [
        'author_id',
        'publisher_id',
        'primary_category_id',
        'language_id',
        'format_id',
        'price',
      ]) {
        await queryInterface.addIndex('books', [column], { transaction });
      }
      // "New Launches" sort.
      await queryInterface.addIndex('books', [{ name: 'published_at', order: 'DESC' }], {
        name: 'books_published_at_desc',
        transaction,
      });
      // Fuzzy title search (FR-CAT-06), needs pg_trgm.
      await queryInterface.sequelize.query(
        'CREATE INDEX books_title_trgm ON books USING gin (title gin_trgm_ops)',
        { transaction },
      );
    });
  },
  async down(queryInterface) {
    await queryInterface.dropTable('books');
  },
};
