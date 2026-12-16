'use strict';
const { uuidPk, timestamps, fk } = require('../migration-helpers.cjs');

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        'categories',
        {
          id: uuidPk(Sequelize),
          parent_id: fk(Sequelize.UUID, 'categories', { allowNull: true, onDelete: 'SET NULL' }),
          name: { type: Sequelize.STRING(100), allowNull: false },
          slug: { type: Sequelize.STRING(100), allowNull: false, unique: true },
          sort_order: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
          show_in_sidebar: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
          ...timestamps(Sequelize),
        },
        { transaction },
      );
      await queryInterface.addIndex('categories', ['parent_id'], { transaction });
    });
  },
  async down(queryInterface) {
    await queryInterface.dropTable('categories');
  },
};
