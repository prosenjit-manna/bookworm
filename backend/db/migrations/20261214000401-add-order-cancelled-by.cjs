'use strict';

/**
 * Admin cancel (T-11.5, FR-ADM-06): records who cancelled an order, so the order can say
 * whether the customer or the store cancelled it. Existing cancelled orders were all
 * cancelled by their customer, so they get the order's own user. A deleted user leaves
 * NULL. Undo drops the column.
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.addColumn(
        'orders',
        'cancelled_by_user_id',
        {
          type: Sequelize.UUID,
          references: { model: 'users', key: 'id' },
          onDelete: 'SET NULL',
          onUpdate: 'CASCADE',
        },
        { transaction },
      );
      await queryInterface.sequelize.query(
        `UPDATE orders SET cancelled_by_user_id = user_id WHERE status = 'cancelled'`,
        { transaction },
      );
    });
  },
  async down(queryInterface) {
    await queryInterface.removeColumn('orders', 'cancelled_by_user_id');
  },
};
