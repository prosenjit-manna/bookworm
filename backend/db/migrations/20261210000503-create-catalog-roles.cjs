'use strict';
const { timestamps, fk } = require('../migration-helpers.cjs');

/** Join table: roles that may see a catalog (FR-CAT-05). Composite primary key (catalog_id, role_id). */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        'catalog_roles',
        {
          catalog_id: fk(Sequelize.UUID, 'catalogs', { onDelete: 'CASCADE', primaryKey: true }),
          role_id: fk(Sequelize.INTEGER, 'roles', { onDelete: 'CASCADE', primaryKey: true }),
          ...timestamps(Sequelize),
        },
        { transaction },
      );
      // The primary key covers catalog_id look-ups; index the second column too.
      await queryInterface.addIndex('catalog_roles', ['role_id'], { transaction });
    });
  },
  async down(queryInterface) {
    await queryInterface.dropTable('catalog_roles');
  },
};
