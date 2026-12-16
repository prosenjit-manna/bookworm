'use strict';
const { uuidPk, timestamps, fk, check } = require('../migration-helpers.cjs');

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        'cart_items',
        {
          id: uuidPk(Sequelize),
          cart_id: fk(Sequelize.UUID, 'carts', { onDelete: 'CASCADE' }),
          book_id: fk(Sequelize.UUID, 'books', { onDelete: 'CASCADE' }),
          quantity: { type: Sequelize.INTEGER, allowNull: false },
          ...timestamps(Sequelize),
        },
        { transaction },
      );
      await check(
        queryInterface,
        'cart_items',
        'cart_items_quantity_positive',
        'quantity > 0',
        transaction,
      );
      await queryInterface.addIndex('cart_items', ['cart_id', 'book_id'], {
        unique: true,
        transaction,
      });
      await queryInterface.addIndex('cart_items', ['book_id'], { transaction });
    });
  },
  async down(queryInterface) {
    await queryInterface.dropTable('cart_items');
  },
};
