// Admin Console: writers and publishers (T-11.9, FR-ADM-10, BR-10).

import { gql, type ApolloCache, type TypedDocumentNode } from '@apollo/client';
import { evictShopCatalogue } from './adminBooks';

export type AdminBrandSort = 'name' | 'name_desc' | 'books_high' | 'books_low';

export interface AdminWriter {
  id: string;
  name: string;
  slug: string;
  bio: string | null;
  photoUrl: string | null;
  /** Books by this writer, also hidden and members-only ones. */
  bookCount: number;
}

export interface AdminPublisher {
  id: string;
  name: string;
  slug: string;
  website: string | null;
  bookCount: number;
}

interface PageInfo {
  totalCount: number;
  totalPages: number;
}

export interface AdminBrandsVariables {
  search?: string;
  sort: string;
  page: { page: number; pageSize: number };
}

const WRITER_FIELDS = `id name slug bio photoUrl bookCount`;
const PUBLISHER_FIELDS = `id name slug website bookCount`;

export const ADMIN_WRITERS_QUERY: TypedDocumentNode<
  { adminAuthors: { items: AdminWriter[]; pageInfo: PageInfo } },
  AdminBrandsVariables
> = gql`
  query AdminWriters($search: String, $sort: AdminBrandSort, $page: PageInput) {
    adminAuthors(search: $search, sort: $sort, page: $page) {
      items { ${WRITER_FIELDS} }
      pageInfo { totalCount totalPages }
    }
  }
`;

export const ADMIN_PUBLISHERS_QUERY: TypedDocumentNode<
  { adminPublishers: { items: AdminPublisher[]; pageInfo: PageInfo } },
  AdminBrandsVariables
> = gql`
  query AdminPublishers($search: String, $sort: AdminBrandSort, $page: PageInput) {
    adminPublishers(search: $search, sort: $sort, page: $page) {
      items { ${PUBLISHER_FIELDS} }
      pageInfo { totalCount totalPages }
    }
  }
`;

export interface AdminWriterInput {
  name: string;
  slug: string | null;
  bio: string | null;
  /** Upload path or the current photo URL; null removes the photo. */
  photo: string | null;
}

export interface AdminPublisherInput {
  name: string;
  slug: string | null;
  website: string | null;
}

export const ADMIN_CREATE_WRITER_MUTATION: TypedDocumentNode<
  { adminCreateAuthor: AdminWriter },
  { input: AdminWriterInput }
> = gql`
  mutation AdminCreateWriter($input: AdminAuthorInput!) {
    adminCreateAuthor(input: $input) { ${WRITER_FIELDS} }
  }
`;

export const ADMIN_UPDATE_WRITER_MUTATION: TypedDocumentNode<
  { adminUpdateAuthor: AdminWriter },
  { id: string; input: AdminWriterInput }
> = gql`
  mutation AdminUpdateWriter($id: ID!, $input: AdminAuthorInput!) {
    adminUpdateAuthor(id: $id, input: $input) { ${WRITER_FIELDS} }
  }
`;

export const ADMIN_DELETE_WRITER_MUTATION: TypedDocumentNode<
  { adminDeleteAuthor: string },
  { id: string }
> = gql`
  mutation AdminDeleteWriter($id: ID!) {
    adminDeleteAuthor(id: $id)
  }
`;

export const ADMIN_CREATE_PUBLISHER_MUTATION: TypedDocumentNode<
  { adminCreatePublisher: AdminPublisher },
  { input: AdminPublisherInput }
> = gql`
  mutation AdminCreatePublisher($input: AdminPublisherInput!) {
    adminCreatePublisher(input: $input) { ${PUBLISHER_FIELDS} }
  }
`;

export const ADMIN_UPDATE_PUBLISHER_MUTATION: TypedDocumentNode<
  { adminUpdatePublisher: AdminPublisher },
  { id: string; input: AdminPublisherInput }
> = gql`
  mutation AdminUpdatePublisher($id: ID!, $input: AdminPublisherInput!) {
    adminUpdatePublisher(id: $id, input: $input) { ${PUBLISHER_FIELDS} }
  }
`;

export const ADMIN_DELETE_PUBLISHER_MUTATION: TypedDocumentNode<
  { adminDeletePublisher: string },
  { id: string }
> = gql`
  mutation AdminDeletePublisher($id: ID!) {
    adminDeletePublisher(id: $id)
  }
`;

/**
 * After a writer or publisher changes: reload the admin lists (new rows, counts) and drop
 * the shop's cached writers, publishers and books, so My Writers and the book pages show
 * the new name, bio or photo at once. The book form's choices reload too.
 */
export function evictBrands(cache: ApolloCache) {
  for (const fieldName of ['adminAuthors', 'adminPublishers', 'adminBookOptions', 'adminBooks'])
    cache.evict({ id: 'ROOT_QUERY', fieldName });
  evictShopCatalogue(cache);
}
