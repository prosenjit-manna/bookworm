'use strict';
const { seed, randomUUID, stamps, idMap, ref } = require('../seed-helpers.cjs');

/** The store, its policies and catalogs, with catalog visibility by role (FR-CAT-05). */
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const storeId = randomUUID();
      await queryInterface.bulkInsert(
        'stores',
        [{ id: storeId, name: seed.store.name, slug: seed.store.slug, ...stamps() }],
        { transaction },
      );
      await queryInterface.bulkInsert(
        'store_policies',
        seed.store.policies.map((p) => ({
          id: randomUUID(),
          store_id: storeId,
          type: p.type,
          title: p.title,
          content: p.content,
          ...stamps(),
        })),
        { transaction },
      );

      const roles = await idMap(queryInterface, 'roles', 'code', transaction);
      const books = await idMap(queryInterface, 'books', 'slug', transaction);
      for (const c of seed.store.catalogs) {
        const catalogId = randomUUID();
        await queryInterface.bulkInsert(
          'catalogs',
          [{ id: catalogId, store_id: storeId, name: c.name, slug: c.slug, ...stamps() }],
          { transaction },
        );
        // "all" = every book except those listed in excludeBooks (e.g. members-only titles).
        const exclude = new Set(c.excludeBooks ?? []);
        for (const slug of exclude) ref(books, slug, 'book');
        const bookSlugs =
          c.books === 'all' ? [...books.keys()].filter((slug) => !exclude.has(slug)) : c.books;
        await queryInterface.bulkInsert(
          'catalog_books',
          bookSlugs.map((slug) => ({
            catalog_id: catalogId,
            book_id: ref(books, slug, 'book'),
            ...stamps(),
          })),
          { transaction },
        );
        await queryInterface.bulkInsert(
          'catalog_roles',
          c.visibleTo.map((code) => ({
            catalog_id: catalogId,
            role_id: ref(roles, code, 'role'),
            ...stamps(),
          })),
          { transaction },
        );
      }
    });
  },
  async down(queryInterface) {
    // Policies, catalogs and their join rows go with the store (ON DELETE CASCADE).
    await queryInterface.bulkDelete('stores', { slug: seed.store.slug });
  },
};
