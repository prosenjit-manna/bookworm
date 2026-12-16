'use strict';
const { seed, stamps } = require('../seed-helpers.cjs');

/** Roles, book formats and languages (lookup tables with SERIAL ids). */
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.bulkInsert(
        'roles',
        seed.roles.map((r) => ({ code: r.code, name: r.name, ...stamps() })),
        { transaction },
      );
      await queryInterface.bulkInsert(
        'book_formats',
        seed.bookFormats.map((f) => ({
          code: f.code,
          name: f.name,
          is_digital: f.isDigital,
          ...stamps(),
        })),
        { transaction },
      );
      await queryInterface.bulkInsert(
        'languages',
        seed.languages.map((l) => ({ code: l.code, name: l.name, ...stamps() })),
        { transaction },
      );
    });
  },
  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.bulkDelete(
        'languages',
        { code: seed.languages.map((l) => l.code) },
        { transaction },
      );
      await queryInterface.bulkDelete(
        'book_formats',
        { code: seed.bookFormats.map((f) => f.code) },
        { transaction },
      );
      await queryInterface.bulkDelete(
        'roles',
        { code: seed.roles.map((r) => r.code) },
        { transaction },
      );
    });
  },
};
