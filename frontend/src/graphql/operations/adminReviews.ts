// Admin Console: review moderation (T-11.16, FR-ADM-16, BR-06). Every review with its book,
// customer, rating, text and date; filter and sort; hide and show. A hidden review leaves the
// product page and the book's rating average and count. Enums arrive in upper case.

import { gql, type TypedDocumentNode } from '@apollo/client';
import type { PageInfo } from './adminCustomers';

export type AdminReviewSort = 'newest' | 'oldest' | 'rating_high' | 'rating_low';
export type AdminReviewStatus = 'visible' | 'hidden';

export interface AdminReview {
  id: string;
  rating: number;
  comment: string | null;
  createdAt: string;
  isHidden: boolean;
  reviewerName: string;
  book: {
    id: string;
    slug: string;
    title: string;
    coverFrontUrl: string;
    ratingAvg: number;
    ratingCount: number;
    author: { name: string };
  };
  customer: { id: string; firstName: string; lastName: string | null; email: string } | null;
}

export interface AdminReviewsVariables {
  filter: { search?: string; rating?: number; status?: string };
  sort: string;
  page: { page: number; pageSize: number };
}

const REVIEW_FIELDS = `id rating comment createdAt isHidden reviewerName
  book { id slug title coverFrontUrl ratingAvg ratingCount author { id name } }
  customer { id firstName lastName email }`;

export const ADMIN_REVIEWS_QUERY: TypedDocumentNode<
  { adminReviews: { items: AdminReview[]; pageInfo: PageInfo } },
  AdminReviewsVariables
> = gql`
  query AdminReviews($filter: AdminReviewFilter, $sort: AdminReviewSort, $page: PageInput) {
    adminReviews(filter: $filter, sort: $sort, page: $page) {
      items { ${REVIEW_FIELDS} }
      pageInfo { page pageSize totalCount totalPages }
    }
  }
`;

/**
 * Hides or shows a review. The answer carries the book's new rating, so cached books update;
 * the shop's book pages and lists are dropped so they show the change at once.
 */
export const ADMIN_SET_REVIEW_HIDDEN_MUTATION: TypedDocumentNode<
  { adminSetReviewHidden: AdminReview },
  { id: string; hidden: boolean }
> = gql`
  mutation AdminSetReviewHidden($id: ID!, $hidden: Boolean!) {
    adminSetReviewHidden(id: $id, hidden: $hidden) { ${REVIEW_FIELDS} }
  }
`;
