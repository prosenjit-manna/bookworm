'use strict';

/**
 * PayPal payments (T-5.14.5):
 * - adds `paypal` to enum_payments_method;
 * - payments.gateway_ref keeps the gateway's order ID (PayPal order ID) and the new
 *   payments.gateway_capture_ref keeps the gateway's payment ID (PayPal capture ID),
 *   which refunds use;
 * - both are unique, so a PayPal order or capture can never be recorded twice.
 *   NULLs are allowed many times (payments not sent to a gateway yet).
 * Undo stops without changes if a payment still uses the paypal method.
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.sequelize.query(
        `ALTER TYPE enum_payments_method ADD VALUE IF NOT EXISTS 'paypal'`,
        { transaction },
      );
      await queryInterface.addColumn(
        'payments',
        'gateway_capture_ref',
        { type: Sequelize.STRING(100) },
        { transaction },
      );
      await queryInterface.addIndex('payments', ['gateway_ref'], {
        name: 'payments_gateway_ref_unique',
        unique: true,
        transaction,
      });
      await queryInterface.addIndex('payments', ['gateway_capture_ref'], {
        name: 'payments_gateway_capture_ref_unique',
        unique: true,
        transaction,
      });
    });
  },
  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const [[{ count }]] = await queryInterface.sequelize.query(
        `SELECT COUNT(*)::int AS count FROM payments WHERE method = 'paypal'`,
        { transaction },
      );
      if (count > 0)
        throw new Error(
          `${count} payment(s) use the paypal method. Change or delete them (or re-seed) first.`,
        );
      await queryInterface.removeIndex('payments', 'payments_gateway_capture_ref_unique', {
        transaction,
      });
      await queryInterface.removeIndex('payments', 'payments_gateway_ref_unique', { transaction });
      await queryInterface.removeColumn('payments', 'gateway_capture_ref', { transaction });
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
};
