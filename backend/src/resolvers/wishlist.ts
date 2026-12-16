// My Wishlist (T-5.9, FR-WSH-01, FR-PDP-06). Rules: services/wishlistService.ts.

import { cached, type GraphQLContext } from '../graphql/context.js';
import { requireUser } from '../graphql/guards.js';
import { bookIdArgs, validate } from '../graphql/validation.js';
import type { Book } from '../models/Book.js';
import { cartView } from '../services/cartService.js';
import {
  addToWishlist,
  moveWishlistItemToCart,
  removeFromWishlist,
  wishlist,
  wishlistBookIds,
} from '../services/wishlistService.js';

export const wishlistResolvers = {
  Query: {
    wishlist: (_: unknown, __: unknown, ctx: GraphQLContext) =>
      wishlist(ctx.roleCode, requireUser(ctx).id),
  },
  Mutation: {
    addToWishlist: (_: unknown, args: unknown, ctx: GraphQLContext) =>
      addToWishlist(ctx.roleCode, requireUser(ctx).id, validate(bookIdArgs, args).bookId),
    removeFromWishlist: (_: unknown, args: unknown, ctx: GraphQLContext) =>
      removeFromWishlist(requireUser(ctx).id, validate(bookIdArgs, args).bookId),
    moveWishlistItemToCart: async (_: unknown, args: unknown, ctx: GraphQLContext) => {
      const userId = requireUser(ctx).id;
      await moveWishlistItemToCart(ctx.roleCode, userId, validate(bookIdArgs, args).bookId);
      return cartView(ctx.roleCode, userId);
    },
  },
  Book: {
    /** False for guests; one wishlist query per request, however many books are listed. */
    isInWishlist: async (book: Book, _: unknown, ctx: GraphQLContext) => {
      if (!ctx.user) return false;
      const userId = ctx.user.id;
      return (await cached(ctx, 'wishlistBookIds', () => wishlistBookIds(userId))).has(book.id);
    },
  },
};
