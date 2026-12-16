// Admin Console: stores, catalogs and store policies (T-11.17, FR-ADM-17, FR-STR-01..03,
// FR-CAT-05). The API answers FEATURE_DISABLED while store.config.json `features.storeAdmin`
// is off, so the screens check the flag first. Enums arrive in upper case.

import { gql, type ApolloCache, type TypedDocumentNode } from '@apollo/client';
import { evictShopCatalogue } from './adminBooks';

export type CatalogRole = 'guest' | 'customer' | 'admin';
export type PolicyType = 'cancellation' | 'returns' | 'shipping' | 'privacy' | 'terms';

export const CATALOG_ROLES: CatalogRole[] = ['guest', 'customer', 'admin'];
export const POLICY_TYPES: PolicyType[] = [
  'cancellation',
  'returns',
  'shipping',
  'privacy',
  'terms',
];

export const roleLabel: Record<CatalogRole, string> = {
  guest: 'Guests',
  customer: 'Customers',
  admin: 'Admins',
};
export const roleHint: Record<CatalogRole, string> = {
  guest: 'Shoppers who are not logged in.',
  customer: 'Logged-in customers.',
  admin: 'Admins browsing the shop.',
};
export const policyLabel: Record<PolicyType, string> = {
  cancellation: 'Cancellation',
  returns: 'Returns',
  shipping: 'Shipping',
  privacy: 'Privacy',
  terms: 'Terms of use',
};

/** Limits shared with the API. */
export const STORE_NAME_MAX = 150;
export const POLICY_CONTENT_MAX = 20_000;
export const CATALOG_BOOKS_MAX = 1000;

export interface AdminStoreCatalog {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  visibleTo: CatalogRole[];
  bookCount: number;
}

export interface AdminStorePolicy {
  id: string;
  type: PolicyType;
  title: string;
  content: string;
  isActive: boolean;
}

export interface AdminStore {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  catalogs: AdminStoreCatalog[];
  policies: AdminStorePolicy[];
}

export interface CatalogBook {
  id: string;
  slug: string;
  title: string;
  coverFrontUrl: string;
  isActive: boolean;
  author: { name: string };
}

export interface AdminCatalogDetail extends AdminStoreCatalog {
  store: { id: string; name: string };
  books: CatalogBook[];
}

// ---- Raw results -------------------------------------------------------------------

type RawCatalog = Omit<AdminStoreCatalog, 'visibleTo'> & { visibleTo: { code: string }[] };
type RawPolicy = Omit<AdminStorePolicy, 'type'> & { type: string };
type RawStore = Omit<AdminStore, 'catalogs' | 'policies'> & {
  catalogs: RawCatalog[];
  policies: RawPolicy[];
};
type RawCatalogDetail = RawCatalog & { store: { id: string; name: string }; books: CatalogBook[] };

const toCatalog = ({ visibleTo, ...c }: RawCatalog): AdminStoreCatalog => ({
  ...c,
  visibleTo: visibleTo.map((r) => r.code.toLowerCase() as CatalogRole),
});
const toPolicy = (p: RawPolicy): AdminStorePolicy => ({
  ...p,
  type: p.type.toLowerCase() as PolicyType,
});
export const toAdminStore = (s: RawStore): AdminStore => ({
  ...s,
  catalogs: s.catalogs.map(toCatalog),
  policies: s.policies.map(toPolicy),
});
export const toCatalogDetail = ({ store, books, ...c }: RawCatalogDetail): AdminCatalogDetail => ({
  ...toCatalog(c),
  store,
  books,
});

/** "Everyone", "Customers and admins", … from a catalog's roles. */
export function audienceOf(roles: readonly CatalogRole[]): string {
  if (roles.length === 0) return 'Nobody';
  if (CATALOG_ROLES.every((r) => roles.includes(r))) return 'Everyone';
  const names = CATALOG_ROLES.filter((r) => roles.includes(r)).map((r) => roleLabel[r]);
  return names.length === 1 ? `${names[0]} only` : names.join(' and ');
}

// ---- GraphQL -----------------------------------------------------------------------

const CATALOG_FIELDS = `id name slug isActive visibleTo { code } bookCount`;
const POLICY_FIELDS = `id type title content isActive`;
const STORE_FIELDS = `id name slug isActive
  catalogs { ${CATALOG_FIELDS} }
  policies { ${POLICY_FIELDS} }`;

export const STORES_QUERY: TypedDocumentNode<{ stores: RawStore[] }> = gql`
  query AdminStores {
    stores { ${STORE_FIELDS} }
  }
`;

export const STORE_QUERY: TypedDocumentNode<{ store: RawStore | null }, { id: string }> = gql`
  query AdminStore($id: ID!) {
    store(id: $id) { ${STORE_FIELDS} }
  }
`;

export const CATALOG_QUERY: TypedDocumentNode<
  { catalog: RawCatalogDetail | null },
  { id: string }
> = gql`
  query AdminCatalog($id: ID!) {
    catalog(id: $id) {
      ${CATALOG_FIELDS}
      store { id name }
      books { id slug title coverFrontUrl isActive author { id name } }
    }
  }
`;

export interface StoreInput {
  name: string;
  slug: string;
}

export const CREATE_STORE_MUTATION: TypedDocumentNode<
  { createStore: { id: string; name: string } },
  { input: StoreInput }
> = gql`
  mutation AdminCreateStore($input: CreateStoreInput!) {
    createStore(input: $input) {
      id
      name
    }
  }
`;

export const UPDATE_STORE_MUTATION: TypedDocumentNode<
  { updateStore: { id: string; name: string; slug: string; isActive: boolean } },
  { id: string; input: StoreInput & { isActive: boolean } }
> = gql`
  mutation AdminUpdateStore($id: ID!, $input: UpdateStoreInput!) {
    updateStore(id: $id, input: $input) {
      id
      name
      slug
      isActive
    }
  }
`;

export interface CatalogInput {
  name: string;
  slug: string;
  visibleTo: string[];
  bookIds: string[];
}

export const CREATE_CATALOG_MUTATION: TypedDocumentNode<
  { createCatalog: { id: string; name: string } },
  { input: CatalogInput & { storeId: string } }
> = gql`
  mutation AdminCreateCatalog($input: CreateCatalogInput!) {
    createCatalog(input: $input) {
      id
      name
    }
  }
`;

export const UPDATE_CATALOG_MUTATION: TypedDocumentNode<
  { updateCatalog: { id: string; name: string } },
  { id: string; input: CatalogInput & { isActive: boolean } }
> = gql`
  mutation AdminUpdateCatalog($id: ID!, $input: UpdateCatalogInput!) {
    updateCatalog(id: $id, input: $input) {
      id
      name
    }
  }
`;

export const UPSERT_POLICY_MUTATION: TypedDocumentNode<
  { upsertStorePolicy: RawPolicy },
  { input: { storeId: string; type: string; title: string; content: string } }
> = gql`
  mutation AdminUpsertStorePolicy($input: StorePolicyInput!) {
    upsertStorePolicy(input: $input) { ${POLICY_FIELDS} }
  }
`;

export const SET_POLICY_ACTIVE_MUTATION: TypedDocumentNode<
  { setStorePolicyActive: { id: string; isActive: boolean } },
  { id: string; active: boolean }
> = gql`
  mutation AdminSetStorePolicyActive($id: ID!, $active: Boolean!) {
    setStorePolicyActive(id: $id, active: $active) {
      id
      isActive
    }
  }
`;

/**
 * After a store or catalog change: the store screens, the book list's catalogs, the book
 * form's choices, the console's store name and the shop's book lists all load again
 * (who sees which book may have changed).
 */
export function evictStoreAdmin(cache: ApolloCache) {
  for (const fieldName of [
    'stores',
    'store',
    'catalog',
    'adminBooks',
    'adminBook',
    'adminBookOptions',
    'adminConsole',
  ])
    cache.evict({ id: 'ROOT_QUERY', fieldName });
  evictShopCatalogue(cache);
}

/** After a policy change: the store screens and the public policy list. */
export function evictPolicies(cache: ApolloCache) {
  for (const fieldName of ['stores', 'store', 'storePolicies'])
    cache.evict({ id: 'ROOT_QUERY', fieldName });
  cache.gc();
}
