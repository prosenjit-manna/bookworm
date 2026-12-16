'use strict';

/**
 * Order fulfilment (T-11.4, FR-ADM-05, BR-09): the admin moves a shipment through
 * pending → packed → shipped → out for delivery → delivered. `shipped_at` and
 * `delivered_at` already exist; these two record the other steps for the order timeline.
 * Both are nullable, so existing rows need no change. Undo drops them.
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.addColumn(
        'shipments',
        'packed_at',
        { type: Sequelize.DATE },
        { transaction },
      );
      await queryInterface.addColumn(
        'shipments',
        'out_for_delivery_at',
        { type: Sequelize.DATE },
        { transaction },
      );
    });
  },
  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.removeColumn('shipments', 'out_for_delivery_at', { transaction });
      await queryInterface.removeColumn('shipments', 'packed_at', { transaction });
    });
  },
};
