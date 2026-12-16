'use strict';

/**
 * Removes the WALLET payment method (Paytm / PhonePe / Amazon Pay) and payments.wallet_provider.
 * Online payment will come through PayPal and Razorpay (planned). Gift points and the
 * `wallets` table are not affected.
 * Stops without changes if a payment still uses the wallet method.
 */
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const [[{ count }]] = await queryInterface.sequelize.query(
        `SELECT COUNT(*)::int AS count FROM payments WHERE method = 'wallet'`,
        { transaction },
      );
      if (count > 0)
        throw new Error(
          `${count} payment(s) use the wallet method. Change or delete them (or re-seed) first.`,
        );
      await queryInterface.removeColumn('payments', 'wallet_provider', { transaction });
      await queryInterface.sequelize.query(
        `ALTER TYPE enum_payments_method RENAME TO enum_payments_method_old;
         CREATE TYPE enum_payments_method AS ENUM ('credit_card', 'debit_card', 'upi');
         ALTER TABLE payments ALTER COLUMN method TYPE enum_payments_method
           USING method::text::enum_payments_method;
         DROP TYPE enum_payments_method_old;`,
        { transaction },
      );
    });
  },
  async down(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.sequelize.query(
        `ALTER TYPE enum_payments_method ADD VALUE IF NOT EXISTS 'wallet'`,
        { transaction },
      );
      await queryInterface.addColumn(
        'payments',
        'wallet_provider',
        { type: Sequelize.STRING(50) },
        { transaction },
      );
    });
  },
};
