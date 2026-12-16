'use strict';

/** pg_trgm powers the fuzzy title search index on books (FR-CAT-06). */
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query('CREATE EXTENSION IF NOT EXISTS pg_trgm');
  },
  async down(queryInterface) {
    await queryInterface.sequelize.query('DROP EXTENSION IF EXISTS pg_trgm');
  },
};
