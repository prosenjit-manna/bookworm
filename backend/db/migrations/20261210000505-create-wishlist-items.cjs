'use strict';
const { uuidPk, timestamps, fk } = require('../migration-helpers.cjs');

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        'wishlist_items',
        {
          id: uuidPk(Sequelize),
          user_id: fk(Sequelize.UUID, 'users', { onDelete: 'CASCADE' }),
          book_id: fk(Sequelize.UUID, 'books', { onDelete: 'CASCADE' }),
          ...timestamps(Sequelize),
        },
        { transaction },
      );
      await queryInterface.addIndex('wishlist_items', ['user_id', 'book_id'], {
        unique: true,
        transaction,
      });
      await queryInterface.addIndex('wishlist_items', ['book_id'], { transaction });
    });
  },
  async down(queryInterface) {
    await queryInterface.dropTable('wishlist_items');
  },
};
