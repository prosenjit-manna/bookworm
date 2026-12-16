'use strict';
const { uuidPk, timestamps, fk, money, check, dropEnums } = require('../migration-helpers.cjs');

/** Never stores the full card number, CVV or expiry (NFR-06). */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        'payments',
        {
          id: uuidPk(Sequelize),
          order_id: fk(Sequelize.UUID, 'orders', { onDelete: 'CASCADE' }),
          method: {
            type: Sequelize.ENUM('credit_card', 'debit_card', 'upi', 'wallet'),
            allowNull: false,
          },
          status: {
            type: Sequelize.ENUM('initiated', 'succeeded', 'failed', 'refunded'),
            allowNull: false,
            defaultValue: 'initiated',
          },
          amount: { type: money(Sequelize), allowNull: false },
          currency: { type: Sequelize.CHAR(3), allowNull: false, defaultValue: 'INR' },
          gateway_ref: { type: Sequelize.STRING(100) },
          card_brand: { type: Sequelize.STRING(20) },
          card_last4: { type: Sequelize.CHAR(4) },
          upi_id: { type: Sequelize.STRING(100) },
          wallet_provider: { type: Sequelize.STRING(50) },
          failure_reason: { type: Sequelize.STRING(255) },
          paid_at: { type: Sequelize.DATE },
          refund_amount: { type: money(Sequelize) },
          refunded_at: { type: Sequelize.DATE },
          ...timestamps(Sequelize),
        },
        { transaction },
      );
      await check(
        queryInterface,
        'payments',
        'payments_amount_positive',
        'amount > 0',
        transaction,
      );
      await check(
        queryInterface,
        'payments',
        'payments_card_last4_digits',
        "card_last4 ~ '^[0-9]{4}$'",
        transaction,
      );
      await queryInterface.addIndex('payments', ['order_id'], { transaction });
    });
  },
  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.dropTable('payments', { transaction });
      await dropEnums(queryInterface, 'payments', ['method', 'status'], transaction);
    });
  },
};
