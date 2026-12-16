'use strict';
const { uuidPk, timestamps, fk, dropEnums } = require('../migration-helpers.cjs');

/** Audit ledger for gift points; `reversal` gives points back on cancel (BR-08). */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        'gift_point_transactions',
        {
          id: uuidPk(Sequelize),
          wallet_id: fk(Sequelize.UUID, 'wallets', { onDelete: 'CASCADE' }),
          order_id: fk(Sequelize.UUID, 'orders', { allowNull: true, onDelete: 'SET NULL' }),
          type: { type: Sequelize.ENUM('earn', 'redeem', 'reversal'), allowNull: false },
          // Positive = added, negative = spent.
          points: { type: Sequelize.INTEGER, allowNull: false },
          balance_after: { type: Sequelize.INTEGER, allowNull: false },
          note: { type: Sequelize.STRING(255) },
          ...timestamps(Sequelize),
        },
        { transaction },
      );
      await queryInterface.addIndex('gift_point_transactions', ['wallet_id'], { transaction });
      await queryInterface.addIndex('gift_point_transactions', ['order_id'], { transaction });
    });
  },
  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.dropTable('gift_point_transactions', { transaction });
      await dropEnums(queryInterface, 'gift_point_transactions', ['type'], transaction);
    });
  },
};
