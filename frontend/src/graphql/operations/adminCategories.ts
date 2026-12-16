// Admin Console: categories (T-11.10, FR-ADM-11, BR-10).

import { gql, type ApolloCache, type TypedDocumentNode } from '@apollo/client';
import { evictShopCatalogue } from './adminBooks';

export interface AdminCategory {
  id: string;
  name: string;
  slug: string;
  sortOrder: number;
  showInSidebar: boolean;
  /** Books tagged with it or with it as primary category (any status), not sub-categories. */
  ownBookCount: number;
  parent: { id: string } | null;
}

/** A category with its sub-categories, for the tree. */
export interface CategoryNode extends AdminCategory {
  level: number;
  /** "Fiction › Romance": names from the top, for choices and screen readers. */
  path: string;
  children: CategoryNode[];
}

const FIELDS = `id name slug sortOrder showInSidebar ownBookCount parent { id }`;

export const ADMIN_CATEGORIES_QUERY: TypedDocumentNode<{ adminCategories: AdminCategory[] }> = gql`
  query AdminCategories {
    adminCategories { ${FIELDS} }
  }
`;

/**
 * The tree from the flat list (which comes by sortOrder, then name): roots first, each
 * node's children in the same order. A category whose parent is missing becomes a root.
 */
export function buildCategoryTree(list: readonly AdminCategory[]): CategoryNode[] {
  const ids = new Set(list.map((c) => c.id));
  const childrenOf = new Map<string | null, AdminCategory[]>();
  for (const c of list) {
    const key = c.parent && ids.has(c.parent.id) ? c.parent.id : null;
    childrenOf.set(key, [...(childrenOf.get(key) ?? []), c]);
  }
  const build = (parentId: string | null, level: number, prefix: string): CategoryNode[] =>
    (childrenOf.get(parentId) ?? []).map((c) => {
      const path = prefix ? `${prefix} › ${c.name}` : c.name;
      return { ...c, level, path, children: build(c.id, level + 1, path) };
    });
  return build(null, 1, '');
}

/** Every node, parents before their children (tree order). */
export const flattenTree = (nodes: readonly CategoryNode[]): CategoryNode[] =>
  nodes.flatMap((n) => [n, ...flattenTree(n.children)]);

/** Levels below a node: 0 for a leaf. */
export const subtreeHeight = (node: CategoryNode): number =>
  node.children.length ? 1 + Math.max(...node.children.map(subtreeHeight)) : 0;

export interface AdminCategoryInput {
  name: string;
  slug: string | null;
  parentId: string | null;
  sortOrder: number | null;
  showInSidebar: boolean;
}

export const ADMIN_CREATE_CATEGORY_MUTATION: TypedDocumentNode<
  { adminCreateCategory: AdminCategory },
  { input: AdminCategoryInput }
> = gql`
  mutation AdminCreateCategory($input: AdminCategoryInput!) {
    adminCreateCategory(input: $input) { ${FIELDS} }
  }
`;

export const ADMIN_UPDATE_CATEGORY_MUTATION: TypedDocumentNode<
  { adminUpdateCategory: AdminCategory },
  { id: string; input: AdminCategoryInput }
> = gql`
  mutation AdminUpdateCategory($id: ID!, $input: AdminCategoryInput!) {
    adminUpdateCategory(id: $id, input: $input) { ${FIELDS} }
  }
`;

export const ADMIN_DELETE_CATEGORY_MUTATION: TypedDocumentNode<
  { adminDeleteCategory: string },
  { id: string }
> = gql`
  mutation AdminDeleteCategory($id: ID!) {
    adminDeleteCategory(id: $id)
  }
`;

/**
 * After a category changes: reload the admin tree and drop the shop's cached sidebar,
 * category pages and books, so the sidebar and breadcrumbs follow at once.
 */
export function evictCategories(cache: ApolloCache) {
  cache.evict({ id: 'ROOT_QUERY', fieldName: 'adminCategories' });
  evictShopCatalogue(cache);
}
