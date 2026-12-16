'use strict';
const { seed, randomUUID, stamps, idMap, ref } = require('../seed-helpers.cjs');

/** Publishers, authors, categories (tree), books and their genre tags. */
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.bulkInsert(
        'publishers',
        seed.publishers.map((p) => ({
          id: randomUUID(),
          name: p.name,
          slug: p.slug,
          website: p.website,
          ...stamps(),
        })),
        { transaction },
      );
      await queryInterface.bulkInsert(
        'authors',
        seed.authors.map((a) => ({
          id: randomUUID(),
          name: a.name,
          slug: a.slug,
          bio: a.bio,
          photo_url: a.photoUrl,
          ...stamps(),
        })),
        { transaction },
      );

      // Categories reference their parent by slug: create every id first, parents first.
      const categoryIds = new Map(seed.categories.map((c) => [c.slug, randomUUID()]));
      const parentsFirst = [...seed.categories].sort(
        (a, b) => Number(Boolean(a.parent)) - Number(Boolean(b.parent)),
      );
      await queryInterface.bulkInsert(
        'categories',
        parentsFirst.map((c) => ({
          id: categoryIds.get(c.slug),
          parent_id: c.parent ? ref(categoryIds, c.parent, 'category') : null,
          name: c.name,
          slug: c.slug,
          sort_order: c.sortOrder,
          show_in_sidebar: c.showInSidebar,
          ...stamps(),
        })),
        { transaction },
      );

      const authors = await idMap(queryInterface, 'authors', 'slug', transaction);
      const publishers = await idMap(queryInterface, 'publishers', 'slug', transaction);
      const formats = await idMap(queryInterface, 'book_formats', 'code', transaction);
      const languages = await idMap(queryInterface, 'languages', 'code', transaction);

      const books = seed.books.map((b) => ({ seed: b, id: randomUUID() }));
      await queryInterface.bulkInsert(
        'books',
        books.map(({ seed: b, id }) => ({
          id,
          title: b.title,
          slug: b.slug,
          short_description: b.shortDescription,
          description: b.description,
          isbn: b.isbn,
          author_id: ref(authors, b.author, 'author'),
          publisher_id: b.publisher ? ref(publishers, b.publisher, 'publisher') : null,
          format_id: ref(formats, b.format, 'format'),
          language_id: ref(languages, b.language, 'language'),
          primary_category_id: b.primaryCategory
            ? ref(categoryIds, b.primaryCategory, 'category')
            : null,
          price: b.price,
          stock_qty: b.stockQty,
          cover_front_url: b.coverFrontUrl,
          cover_back_url: b.coverBackUrl,
          published_at: b.publishedAt,
          copies_sold: b.copiesSold,
          ...stamps(),
        })),
        { transaction },
      );
      await queryInterface.bulkInsert(
        'book_categories',
        books.flatMap(({ seed: b, id }) =>
          b.categories.map((slug) => ({
            book_id: id,
            category_id: ref(categoryIds, slug, 'category'),
            ...stamps(),
          })),
        ),
        { transaction },
      );
    });
  },
  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      // book_categories rows go with the books (ON DELETE CASCADE).
      await queryInterface.bulkDelete(
        'books',
        { slug: seed.books.map((b) => b.slug) },
        { transaction },
      );
      await queryInterface.bulkDelete(
        'categories',
        { slug: seed.categories.map((c) => c.slug) },
        { transaction },
      );
      await queryInterface.bulkDelete(
        'authors',
        { slug: seed.authors.map((a) => a.slug) },
        { transaction },
      );
      await queryInterface.bulkDelete(
        'publishers',
        { slug: seed.publishers.map((p) => p.slug) },
        { transaction },
      );
    });
  },
};
