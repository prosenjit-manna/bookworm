'use strict';
const { uuidPk, timestamps, fk, money, check } = require('../migration-helpers.cjs');

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        'order_items',
        {
          id: uuidPk(Sequelize),
          order_id: fk(Sequelize.UUID, 'orders', { onDelete: 'CASCADE' }),
          // Nullable so order history survives a deleted book.
          book_id: fk(Sequelize.UUID, 'books', { allowNull: true, onDelete: 'SET NULL' }),
          title: { type: Sequelize.STRING(255), allowNull: false },
          author_name: { type: Sequelize.STRING(150), allowNull: false },
          format_name: { type: Sequelize.STRING(50), allowNull: false },
          cover_url: { type: Sequelize.STRING(500) },
          unit_price: { type: money(Sequelize), allowNull: false },
          quantity: { type: Sequelize.INTEGER, allowNull: false },
          line_total: { type: money(Sequelize), allowNull: false },
          estimated_delivery_date: { type: Sequelize.DATEONLY },
          ...timestamps(Sequelize),
        },
        { transaction },
      );
      await check(
        queryInterface,
        'order_items',
        'order_items_quantity_positive',
        'quantity > 0',
        transaction,
      );
      await queryInterface.addIndex('order_items', ['order_id'], { transaction });
      await queryInterface.addIndex('order_items', ['book_id'], { transaction });
    });
  },
  async down(queryInterface) {
    await queryInterface.dropTable('order_items');
  },
};
