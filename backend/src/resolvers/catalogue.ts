// Catalogue lookups: categories (sidebar tree), languages and formats.
// Books, writers and publishers are in books.ts (T-5.3).

import { z } from 'zod';
import { cached, type GraphQLContext } from '../graphql/context.js';
import { slug, validate } from '../graphql/validation.js';
import type { Category } from '../models/Category.js';
import {
  bookCountsByCategory,
  listBookFormats,
  listCategories,
  listLanguages,
} from '../services/catalogService.js';

export const allCategories = (ctx: GraphQLContext) => cached(ctx, 'categories', listCategories);

export const catalogueResolvers = {
  Query: {
    async categories(_: unknown, args: { sidebarOnly?: boolean | null }, ctx: GraphQLContext) {
      const list = await allCategories(ctx);
      return args.sidebarOnly === false ? list : list.filter((c) => c.showInSidebar);
    },
    async category(_: unknown, args: { slug: string }, ctx: GraphQLContext) {
      const input = validate(z.object({ slug }), args);
      return (await allCategories(ctx)).find((c) => c.slug === input.slug) ?? null;
    },
    languages: () => listLanguages(),
    bookFormats: () => listBookFormats(),
  },
  Category: {
    async parent(category: Category, _: unknown, ctx: GraphQLContext) {
      if (!category.parentId) return null;
      return (await allCategories(ctx)).find((c) => c.id === category.parentId) ?? null;
    },
    async children(category: Category, _: unknown, ctx: GraphQLContext) {
      return (await allCategories(ctx)).filter((c) => c.parentId === category.id);
    },
    async bookCount(category: Category, _: unknown, ctx: GraphQLContext) {
      const counts = await cached(ctx, `bookCounts:${ctx.roleCode}`, async () =>
        bookCountsByCategory(ctx.roleCode, await allCategories(ctx)),
      );
      return counts.get(category.id) ?? 0;
    },
  },
};
