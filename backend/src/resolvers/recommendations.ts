// Related Reads, Recommended for You and cart recommendations (T-5.6);
// up-sell and cross-sell (T-5.7).
// Scoring rules: services/recommendationService.ts.

import { z } from 'zod';
import type { GraphQLContext } from '../graphql/context.js';
import { requireUser } from '../graphql/guards.js';
import { sectionLimit, validate } from '../graphql/validation.js';
import type { Book } from '../models/Book.js';
import {
  cartRecommendations,
  crossSellBooks,
  recommendedBooks,
  relatedBooks,
  upsellBooks,
} from '../services/recommendationService.js';

const limitArgs = z.object({ limit: sectionLimit });

export const recommendationResolvers = {
  Query: {
    /** Landing page. Guests (no order history) get popular books. FR-CAT-11, BR-05 */
    recommendedBooks: (_: unknown, args: { limit?: number }, ctx: GraphQLContext) =>
      recommendedBooks(ctx.roleCode, ctx.user?.id ?? null, validate(limitArgs, args).limit),
    /** Cart page (@auth). FR-CRT-04, BR-05 */
    cartRecommendations: (_: unknown, args: { limit?: number }, ctx: GraphQLContext) =>
      cartRecommendations(ctx.roleCode, requireUser(ctx).id, validate(limitArgs, args).limit),
  },
  Book: {
    /** Related Reads on the book page: same writer or category. FR-PDP-09 */
    relatedBooks: (book: Book, args: { limit?: number }, ctx: GraphQLContext) =>
      relatedBooks(ctx.roleCode, book.id, validate(limitArgs, args).limit),
    /** Pricier alternatives. FR-CAT-12 */
    upsells: (book: Book, args: { limit?: number }, ctx: GraphQLContext) =>
      upsellBooks(ctx.roleCode, book.id, validate(limitArgs, args).limit),
    /** Frequently bought together. FR-CAT-12 */
    crossSells: (book: Book, args: { limit?: number }, ctx: GraphQLContext) =>
      crossSellBooks(ctx.roleCode, book.id, validate(limitArgs, args).limit),
  },
};
