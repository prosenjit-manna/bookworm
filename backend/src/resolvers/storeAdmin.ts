// Store administration (T-5.19, FR-STR-01..03; P2). Admin only via @auth(requires: ADMIN);
// FEATURE_DISABLED while features.storeAdmin is off. Rules: services/storeAdminService.ts.
// T-11.17 adds store / catalog by id, the update calls and the admin-only fields.

import { cached, type GraphQLContext } from '../graphql/context.js';
import { requireRole } from '../graphql/guards.js';
import {
  catalogIdArgs,
  createCatalogArgs,
  createStoreArgs,
  setStorePolicyActiveArgs,
  storeIdArgs,
  storePolicyArgs,
  updateCatalogArgs,
  updateStoreArgs,
  validate,
} from '../graphql/validation.js';
import type { Catalog } from '../models/Catalog.js';
import type { Store } from '../models/Store.js';
import { models } from '../models/index.js';
import {
  assertStoreAdminEnabled,
  catalogBookCount,
  catalogBooks,
  catalogRoles,
  catalogsOfStore,
  createCatalog,
  createStore,
  getCatalog,
  getStore,
  listStores,
  policiesOfStore,
  setStorePolicyActive,
  updateCatalog,
  updateStore,
  upsertStorePolicy,
} from '../services/storeAdminService.js';

/** Admin check first (the directive does it too), then the feature flag, then the input. */
function admin(ctx: GraphQLContext) {
  requireRole(ctx, 'admin');
  assertStoreAdminEnabled();
}

export const storeAdminResolvers = {
  Query: {
    stores: (_: unknown, __: unknown, ctx: GraphQLContext) => {
      admin(ctx);
      return listStores();
    },
    store: (_: unknown, args: unknown, ctx: GraphQLContext) => {
      admin(ctx);
      return getStore(validate(storeIdArgs, args).id);
    },
    catalog: (_: unknown, args: unknown, ctx: GraphQLContext) => {
      admin(ctx);
      return getCatalog(validate(catalogIdArgs, args).id);
    },
  },
  Mutation: {
    createStore: (_: unknown, args: unknown, ctx: GraphQLContext) => {
      admin(ctx);
      return createStore(validate(createStoreArgs, args).input);
    },
    createCatalog: (_: unknown, args: unknown, ctx: GraphQLContext) => {
      admin(ctx);
      return createCatalog(validate(createCatalogArgs, args).input);
    },
    upsertStorePolicy: (_: unknown, args: unknown, ctx: GraphQLContext) => {
      admin(ctx);
      return upsertStorePolicy(validate(storePolicyArgs, args).input);
    },
    updateStore: (_: unknown, args: unknown, ctx: GraphQLContext) => {
      admin(ctx);
      const { id, input } = validate(updateStoreArgs, args);
      return updateStore(id, input);
    },
    updateCatalog: (_: unknown, args: unknown, ctx: GraphQLContext) => {
      admin(ctx);
      const { id, input } = validate(updateCatalogArgs, args);
      return updateCatalog(id, input);
    },
    setStorePolicyActive: (_: unknown, args: unknown, ctx: GraphQLContext) => {
      admin(ctx);
      const { id, active } = validate(setStorePolicyActiveArgs, args);
      return setStorePolicyActive(id, active);
    },
  },
  Store: {
    catalogs: (s: Store) => catalogsOfStore(s.id),
    policies: (s: Store) => policiesOfStore(s.id),
  },
  Catalog: {
    /** Cached for the request: the admin book list asks for the same few catalogs per row. */
    visibleTo: (c: Catalog, _: unknown, ctx: GraphQLContext) =>
      cached(ctx, `catalogRoles:${c.id}`, () => catalogRoles(c.id)),
    bookCount: (c: Catalog) => catalogBookCount(c.id),
    store: (c: Catalog, _: unknown, ctx: GraphQLContext) =>
      cached(ctx, `store:${c.storeId}`, () => models.Store.findByPk(c.storeId)),
    books: (c: Catalog) => catalogBooks(c.id),
  },
};
