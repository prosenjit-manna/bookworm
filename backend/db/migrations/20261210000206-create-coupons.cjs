'use strict';
const { uuidPk, timestamps, money, check, dropEnums } = require('../migration-helpers.cjs');

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        'coupons',
        {
          id: uuidPk(Sequelize),
          code: { type: Sequelize.STRING(30), allowNull: false, unique: true },
          description: { type: Sequelize.STRING(255) },
          discount_type: { type: Sequelize.ENUM('flat', 'percent'), allowNull: false },
          discount_value: { type: money(Sequelize), allowNull: false },
          max_discount: { type: money(Sequelize) },
          min_order_amount: { type: money(Sequelize), allowNull: false, defaultValue: 0 },
          valid_from: { type: Sequelize.DATE, allowNull: false },
          valid_to: { type: Sequelize.DATE },
          usage_limit: { type: Sequelize.INTEGER },
          per_user_limit: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 1 },
          used_count: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
          is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
          ...timestamps(Sequelize),
        },
        { transaction },
      );
      await check(
        queryInterface,
        'coupons',
        'coupons_discount_value_positive',
        'discount_value > 0',
        transaction,
      );
      await check(
        queryInterface,
        'coupons',
        'coupons_code_upper',
        'code = upper(code)',
        transaction,
      );
    });
  },
  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.dropTable('coupons', { transaction });
      await dropEnums(queryInterface, 'coupons', ['discount_type'], transaction);
    });
  },
};
