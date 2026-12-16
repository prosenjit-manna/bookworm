// Reviews (T-5.10, FR-PDP-08, BR-06). Rules: services/reviewService.ts.

import { z } from 'zod';
import { cached, type GraphQLContext } from '../graphql/context.js';
import { requireUser } from '../graphql/guards.js';
import { pageInput, reviewInput, validate } from '../graphql/validation.js';
import type { Book } from '../models/Book.js';
import type { Review } from '../models/Review.js';
import { models } from '../models/index.js';
import { addReview, myReview, reviewerName, reviewsForBook } from '../services/reviewService.js';

const pageArgs = z.object({ page: pageInput });

export const reviewResolvers = {
  Mutation: {
    addReview: (_: unknown, args: { input?: unknown }, ctx: GraphQLContext) =>
      addReview(ctx.roleCode, requireUser(ctx).id, validate(reviewInput, args.input)),
  },
  Book: {
    reviews: (book: Book, args: unknown, ctx: GraphQLContext) =>
      cached(ctx, `reviews:${book.id}:${JSON.stringify(args)}`, () =>
        reviewsForBook(book.id, validate(pageArgs, args).page),
      ),
    /** Null for guests and when the user has not reviewed this book. */
    myReview: (book: Book, _: unknown, ctx: GraphQLContext) =>
      ctx.user ? myReview(ctx.user.id, book.id) : null,
  },
  Review: {
    reviewerName: (review: Review) => reviewerName(review),
    book: (review: Review, _: unknown, ctx: GraphQLContext) =>
      cached(ctx, `book:${review.bookId}`, () => models.Book.findByPk(review.bookId)),
  },
};
