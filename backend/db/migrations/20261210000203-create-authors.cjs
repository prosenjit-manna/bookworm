'use strict';
const { uuidPk, timestamps } = require('../migration-helpers.cjs');

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('authors', {
      id: uuidPk(Sequelize),
      name: { type: Sequelize.STRING(150), allowNull: false },
      slug: { type: Sequelize.STRING(150), allowNull: false, unique: true },
      bio: { type: Sequelize.TEXT },
      photo_url: { type: Sequelize.STRING(500) },
      ...timestamps(Sequelize),
    });
  },
  async down(queryInterface) {
    await queryInterface.dropTable('authors');
  },
};
