'use strict';

/**
 * Book covers and writer photos moved from the frontend (public/covers, public/authors)
 * to the backend (backend/uploads, served at /uploads). Rewrites the stored paths:
 * /covers/x.jpg -> /uploads/covers/x.jpg and /authors/x.jpg -> /uploads/authors/x.jpg,
 * including the covers copied onto order items. Other values (e.g. full URLs) are kept.
 */
const COLUMNS = [
  ['books', 'cover_front_url'],
  ['books', 'cover_back_url'],
  ['authors', 'photo_url'],
  ['order_items', 'cover_url'],
];

const rewrite = (queryInterface, transaction, from, to) =>
  Promise.all(
    COLUMNS.map(([table, column]) =>
      queryInterface.sequelize.query(
        `UPDATE ${table} SET ${column} = regexp_replace(${column}, :from, :to)
         WHERE ${column} ~ :from`,
        { replacements: { from, to }, transaction },
      ),
    ),
  );

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction((transaction) =>
      rewrite(queryInterface, transaction, '^/(covers|authors)/', '/uploads/\\1/'),
    );
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction((transaction) =>
      rewrite(queryInterface, transaction, '^/uploads/(covers|authors)/', '/\\1/'),
    );
  },
};
