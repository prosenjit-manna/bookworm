'use strict';
const { uuidPk, timestamps, fk } = require('../migration-helpers.cjs');

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        'catalogs',
        {
          id: uuidPk(Sequelize),
          store_id: fk(Sequelize.UUID, 'stores', { onDelete: 'CASCADE' }),
          name: { type: Sequelize.STRING(150), allowNull: false },
          slug: { type: Sequelize.STRING(150), allowNull: false },
          is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
          ...timestamps(Sequelize),
        },
        { transaction },
      );
      // Slug is unique per store; the index also serves store_id look-ups.
      await queryInterface.addIndex('catalogs', ['store_id', 'slug'], {
        unique: true,
        transaction,
      });
    });
  },
  async down(queryInterface) {
    await queryInterface.dropTable('catalogs');
  },
};
