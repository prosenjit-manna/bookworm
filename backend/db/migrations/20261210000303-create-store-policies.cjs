'use strict';
const { uuidPk, timestamps, fk, dropEnums } = require('../migration-helpers.cjs');

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        'store_policies',
        {
          id: uuidPk(Sequelize),
          store_id: fk(Sequelize.UUID, 'stores', { onDelete: 'CASCADE' }),
          type: {
            type: Sequelize.ENUM('cancellation', 'returns', 'shipping', 'privacy', 'terms'),
            allowNull: false,
          },
          title: { type: Sequelize.STRING(150), allowNull: false },
          content: { type: Sequelize.TEXT, allowNull: false },
          is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
          ...timestamps(Sequelize),
        },
        { transaction },
      );
      await queryInterface.addIndex('store_policies', ['store_id', 'type'], {
        unique: true,
        transaction,
      });
    });
  },
  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.dropTable('store_policies', { transaction });
      await dropEnums(queryInterface, 'store_policies', ['type'], transaction);
    });
  },
};
