'use strict';

/**
 * Adds the `skipped` payment method (T-5.21): with store config `payment.skipPayment`,
 * Pay Now confirms the order without a gateway and saves a succeeded payment with this
 * method, so it is clear later that no money was taken.
 * Undo stops without changes if a payment still uses the skipped method.
 */
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(
      `ALTER TYPE enum_payments_method ADD VALUE IF NOT EXISTS 'skipped'`,
    );
  },
  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const [[{ count }]] = await queryInterface.sequelize.query(
        `SELECT COUNT(*)::int AS count FROM payments WHERE method = 'skipped'`,
        { transaction },
      );
      if (count > 0)
        throw new Error(
          `${count} payment(s) use the skipped method. Change or delete them (or re-seed) first.`,
        );
      await queryInterface.sequelize.query(
        `ALTER TYPE enum_payments_method RENAME TO enum_payments_method_old;
         CREATE TYPE enum_payments_method AS ENUM ('credit_card', 'debit_card', 'upi', 'paypal');
         ALTER TABLE payments ALTER COLUMN method TYPE enum_payments_method
           USING method::text::enum_payments_method;
         DROP TYPE enum_payments_method_old;`,
        { transaction },
      );
    });
  },
};
