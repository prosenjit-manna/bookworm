'use strict';
const { uuidPk, timestamps, fk, dropEnums } = require('../migration-helpers.cjs');

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        'shipments',
        {
          id: uuidPk(Sequelize),
          order_id: fk(Sequelize.UUID, 'orders', { onDelete: 'CASCADE' }),
          direction: {
            type: Sequelize.ENUM('forward', 'return'),
            allowNull: false,
            defaultValue: 'forward',
          },
          status: {
            type: Sequelize.ENUM(
              'pending',
              'packed',
              'shipped',
              'out_for_delivery',
              'delivered',
              'cancelled',
            ),
            allowNull: false,
            defaultValue: 'pending',
          },
          carrier: { type: Sequelize.STRING(100) },
          tracking_number: { type: Sequelize.STRING(100) },
          estimated_delivery_date: { type: Sequelize.DATEONLY },
          shipped_at: { type: Sequelize.DATE },
          delivered_at: { type: Sequelize.DATE },
          ...timestamps(Sequelize),
        },
        { transaction },
      );
      await queryInterface.addIndex('shipments', ['order_id'], { transaction });
    });
  },
  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.dropTable('shipments', { transaction });
      await dropEnums(queryInterface, 'shipments', ['direction', 'status'], transaction);
    });
  },
};
