'use strict';

/**
 * Gift point adjustments (T-11.15, FR-ADM-15): adds `adjustment` to the ledger's types, for
 * points an admin adds or removes by hand (with a reason in the note).
 * Undo stops without changes if a ledger entry still uses the adjustment type.
 */
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(
      `ALTER TYPE enum_gift_point_transactions_type ADD VALUE IF NOT EXISTS 'adjustment'`,
    );
  },
  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const [[{ count }]] = await queryInterface.sequelize.query(
        `SELECT COUNT(*)::int AS count FROM gift_point_transactions WHERE type = 'adjustment'`,
        { transaction },
      );
      if (count > 0)
        throw new Error(
          `${count} gift point entr${count === 1 ? 'y uses' : 'ies use'} the adjustment type. Delete them (or re-seed) first.`,
        );
      await queryInterface.sequelize.query(
        `ALTER TYPE enum_gift_point_transactions_type RENAME TO enum_gift_point_transactions_type_old;
         CREATE TYPE enum_gift_point_transactions_type AS ENUM ('earn', 'redeem', 'reversal');
         ALTER TABLE gift_point_transactions ALTER COLUMN type TYPE enum_gift_point_transactions_type
           USING type::text::enum_gift_point_transactions_type;
         DROP TYPE enum_gift_point_transactions_type_old;`,
        { transaction },
      );
    });
  },
};
