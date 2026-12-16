'use strict';
const { uuidPk, timestamps, fk, check } = require('../migration-helpers.cjs');

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        'carts',
        {
          id: uuidPk(Sequelize),
          // One active cart per user.
          user_id: { ...fk(Sequelize.UUID, 'users', { onDelete: 'CASCADE' }), unique: true },
          coupon_id: fk(Sequelize.UUID, 'coupons', { allowNull: true, onDelete: 'SET NULL' }),
          points_to_redeem: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
          ...timestamps(Sequelize),
        },
        { transaction },
      );
      await check(
        queryInterface,
        'carts',
        'carts_points_non_negative',
        'points_to_redeem >= 0',
        transaction,
      );
      await queryInterface.addIndex('carts', ['coupon_id'], { transaction });
    });
  },
  async down(queryInterface) {
    await queryInterface.dropTable('carts');
  },
};
