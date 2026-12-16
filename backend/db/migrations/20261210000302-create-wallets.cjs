'use strict';
const { uuidPk, timestamps, fk, money, check } = require('../migration-helpers.cjs');

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        'wallets',
        {
          id: uuidPk(Sequelize),
          user_id: { ...fk(Sequelize.UUID, 'users', { onDelete: 'CASCADE' }), unique: true },
          points_balance: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
          balance: { type: money(Sequelize), allowNull: false, defaultValue: 0 },
          ...timestamps(Sequelize),
        },
        { transaction },
      );
      await check(
        queryInterface,
        'wallets',
        'wallets_points_non_negative',
        'points_balance >= 0',
        transaction,
      );
      await check(
        queryInterface,
        'wallets',
        'wallets_balance_non_negative',
        'balance >= 0',
        transaction,
      );
    });
  },
  async down(queryInterface) {
    await queryInterface.dropTable('wallets');
  },
};
