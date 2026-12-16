'use strict';
const { uuidPk, timestamps, fk, money, check, dropEnums } = require('../migration-helpers.cjs');

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        'orders',
        {
          id: uuidPk(Sequelize),
          order_number: { type: Sequelize.STRING(20), allowNull: false, unique: true },
          user_id: fk(Sequelize.UUID, 'users', { onDelete: 'RESTRICT' }),
          status: {
            type: Sequelize.ENUM(
              'pending_payment',
              'payment_failed',
              'confirmed',
              'shipped',
              'delivered',
              'cancelled',
              'returned',
              'refunded',
            ),
            allowNull: false,
            defaultValue: 'pending_payment',
          },
          // Copy of the chosen address (snapshot).
          shipping_address: { type: Sequelize.JSONB, allowNull: false },
          subtotal: { type: money(Sequelize), allowNull: false },
          // Rates are copied from store config when the order is placed.
          tax_rate: { type: Sequelize.DECIMAL(5, 2), allowNull: false },
          tax_amount: { type: money(Sequelize), allowNull: false },
          delivery_charge: { type: money(Sequelize), allowNull: false, defaultValue: 0 },
          coupon_id: fk(Sequelize.UUID, 'coupons', { allowNull: true, onDelete: 'SET NULL' }),
          coupon_code: { type: Sequelize.STRING(30) },
          discount_amount: { type: money(Sequelize), allowNull: false, defaultValue: 0 },
          points_redeemed: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
          points_value: { type: money(Sequelize), allowNull: false, defaultValue: 0 },
          total_amount: { type: money(Sequelize), allowNull: false },
          points_earned: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
          currency: { type: Sequelize.CHAR(3), allowNull: false, defaultValue: 'INR' },
          placed_at: { type: Sequelize.DATE, allowNull: false },
          confirmed_at: { type: Sequelize.DATE },
          // confirmed_at + order.cancelWindowHours, stored so config changes don't affect old orders (BR-01).
          cancellable_until: { type: Sequelize.DATE },
          cancelled_at: { type: Sequelize.DATE },
          cancel_reason: { type: Sequelize.STRING(255) },
          ...timestamps(Sequelize),
        },
        { transaction },
      );
      await check(
        queryInterface,
        'orders',
        'orders_total_non_negative',
        'total_amount >= 0',
        transaction,
      );
      await check(
        queryInterface,
        'orders',
        'orders_amounts_non_negative',
        'subtotal >= 0 AND tax_amount >= 0 AND delivery_charge >= 0 AND discount_amount >= 0 AND points_value >= 0 AND points_redeemed >= 0 AND points_earned >= 0',
        transaction,
      );
      // My Orders: newest first per user.
      await queryInterface.addIndex('orders', ['user_id', { name: 'placed_at', order: 'DESC' }], {
        name: 'orders_user_id_placed_at_desc',
        transaction,
      });
      await queryInterface.addIndex('orders', ['status'], { transaction });
      await queryInterface.addIndex('orders', ['coupon_id'], { transaction });
    });
  },
  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.dropTable('orders', { transaction });
      await dropEnums(queryInterface, 'orders', ['status'], transaction);
    });
  },
};
