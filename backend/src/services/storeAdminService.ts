// Store administration (T-5.19, FR-STR-01..03; P2). Admin only (@auth(requires: ADMIN) in
// the schema) and only when features.storeAdmin is on (FEATURE_DISABLED otherwise; BRD Q-02:
// by default stores and catalogs come from seed data).
//
// - createStore: unique slug.
// - createCatalog: slug unique within the store; `visibleTo` lists the roles that may see the
//   catalog's books (entitlement, FR-CAT-05); `bookIds` must all exist. Visibility changes at
//   once, because every catalogue query checks catalog_roles live.
// - upsertStorePolicy: one policy per store and type; saving again replaces title and content.
//
// Update calls for the Admin Console (T-11.17, FR-ADM-17):
// - updateStore: name, slug (unique) and active. Only active stores count: their catalogs
//   decide what the shop shows (entitlementService), their policies are public and the book
//   form lists their catalogs. The last active store cannot be turned off.
// - updateCatalog: name, slug (unique in the store), active, roles and books, all replaced.
//   A book removed from every active catalog its role sees leaves the shop for that role.
// - setStorePolicyActive: hide or show a policy (saving it shows it again).

import { UniqueConstraintError } from 'sequelize';
import { storeConfig } from '../config/storeConfig.js';
import { sequelize } from '../db/sequelize.js';
import { appError } from '../graphql/errors.js';
import type { PolicyType } from '../models/enums.js';
import type { Book } from '../models/Book.js';
import { models } from '../models/index.js';

export function assertStoreAdminEnabled() {
  if (!storeConfig.features.storeAdmin)
    throw appError('FEATURE_DISABLED', 'Store administration is not enabled.');
}

const fieldError = (field: string, message: string) =>
  appError('BAD_USER_INPUT', 'Some fields are not valid.', { fieldErrors: { [field]: message } });

/** Unique-index races end up here too, so two parallel creates give the same field error. */
async function unique<T>(field: string, message: string, create: () => Promise<T>) {
  try {
    return await create();
  } catch (error) {
    if (error instanceof UniqueConstraintError) throw fieldError(field, message);
    throw error;
  }
}

export function listStores() {
  assertStoreAdminEnabled();
  return models.Store.findAll({ order: [['name', 'ASC']] });
}

export function getStore(id: string) {
  assertStoreAdminEnabled();
  return models.Store.findByPk(id);
}

export function getCatalog(id: string) {
  assertStoreAdminEnabled();
  return models.Catalog.findByPk(id);
}

async function existingStore(storeId: string) {
  const store = await models.Store.findByPk(storeId);
  if (!store) throw appError('NOT_FOUND', 'Store not found.');
  return store;
}

export async function createStore(input: { name: string; slug: string }) {
  assertStoreAdminEnabled();
  if (await models.Store.findOne({ where: { slug: input.slug } }))
    throw fieldError('input.slug', 'This slug is already used');
  return unique('input.slug', 'This slug is already used', () => models.Store.create(input));
}

export async function createCatalog(input: {
  storeId: string;
  name: string;
  slug: string;
  visibleTo: string[];
  bookIds: string[];
}) {
  assertStoreAdminEnabled();
  await existingStore(input.storeId);
  if (await models.Catalog.findOne({ where: { storeId: input.storeId, slug: input.slug } }))
    throw fieldError('input.slug', 'This slug is already used in this store');
  const roles = await models.Role.findAll({ where: { code: input.visibleTo } });
  const bookIds = [...new Set(input.bookIds)];
  await assertBooksExist(bookIds);

  return unique('input.slug', 'This slug is already used in this store', () =>
    sequelize.transaction(async (transaction) => {
      const catalog = await models.Catalog.create(
        { storeId: input.storeId, name: input.name, slug: input.slug },
        { transaction },
      );
      await models.CatalogRole.bulkCreate(
        roles.map((r) => ({ catalogId: catalog.id, roleId: r.id })),
        { transaction },
      );
      await models.CatalogBook.bulkCreate(
        bookIds.map((bookId) => ({ catalogId: catalog.id, bookId })),
        { transaction },
      );
      return catalog;
    }),
  );
}

/** Every id must be a book (any status). */
async function assertBooksExist(bookIds: string[]) {
  const found = await models.Book.count({ where: { id: bookIds } });
  if (found !== bookIds.length) throw fieldError('input.bookIds', 'Unknown book in the list');
}

export async function updateStore(
  id: string,
  input: { name: string; slug: string; isActive: boolean },
) {
  assertStoreAdminEnabled();
  return unique('input.slug', 'This slug is already used', () =>
    sequelize.transaction(async (transaction) => {
      // Every store row locked, so two admins cannot each turn off one of the last two.
      const stores = await models.Store.findAll({
        lock: transaction.LOCK.UPDATE,
        transaction,
        order: [['id', 'ASC']],
      });
      const store = stores.find((s) => s.id === id);
      if (!store) throw appError('NOT_FOUND', 'Store not found.');
      if (stores.some((s) => s.id !== id && s.slug === input.slug))
        throw fieldError('input.slug', 'This slug is already used');
      if (store.isActive && !input.isActive && !stores.some((s) => s.id !== id && s.isActive))
        throw fieldError(
          'input.isActive',
          'This is the only active store. The shop shows the books of active stores only, so it must stay active.',
        );
      return store.update(input, { transaction });
    }),
  );
}

export async function updateCatalog(
  id: string,
  input: {
    name: string;
    slug: string;
    isActive: boolean;
    visibleTo: string[];
    bookIds: string[];
  },
) {
  assertStoreAdminEnabled();
  const bookIds = [...new Set(input.bookIds)];
  await assertBooksExist(bookIds);
  const roles = await models.Role.findAll({ where: { code: input.visibleTo } });
  return unique('input.slug', 'This slug is already used in this store', () =>
    sequelize.transaction(async (transaction) => {
      const catalog = await models.Catalog.findByPk(id, {
        lock: transaction.LOCK.UPDATE,
        transaction,
      });
      if (!catalog) throw appError('NOT_FOUND', 'Catalog not found.');
      const clash = await models.Catalog.findOne({
        where: { storeId: catalog.storeId, slug: input.slug },
        transaction,
      });
      if (clash && clash.id !== id)
        throw fieldError('input.slug', 'This slug is already used in this store');
      await catalog.update(
        { name: input.name, slug: input.slug, isActive: input.isActive },
        { transaction },
      );
      await models.CatalogRole.destroy({ where: { catalogId: id }, transaction });
      await models.CatalogRole.bulkCreate(
        roles.map((r) => ({ catalogId: id, roleId: r.id })),
        { transaction },
      );
      await models.CatalogBook.destroy({ where: { catalogId: id }, transaction });
      await models.CatalogBook.bulkCreate(
        bookIds.map((bookId) => ({ catalogId: id, bookId })),
        { transaction },
      );
      return catalog;
    }),
  );
}

export async function setStorePolicyActive(id: string, active: boolean) {
  assertStoreAdminEnabled();
  const policy = await models.StorePolicy.findByPk(id);
  if (!policy) throw appError('NOT_FOUND', 'Policy not found.');
  return policy.isActive === active ? policy : policy.update({ isActive: active });
}

export async function upsertStorePolicy(input: {
  storeId: string;
  type: PolicyType;
  title: string;
  content: string;
}) {
  assertStoreAdminEnabled();
  await existingStore(input.storeId);
  return sequelize.transaction(async (transaction) => {
    const existing = await models.StorePolicy.findOne({
      where: { storeId: input.storeId, type: input.type },
      lock: transaction.LOCK.UPDATE,
      transaction,
    });
    if (existing)
      return existing.update(
        { title: input.title, content: input.content, isActive: true },
        { transaction },
      );
    return models.StorePolicy.create(input, { transaction });
  });
}

export function catalogsOfStore(storeId: string) {
  return models.Catalog.findAll({ where: { storeId }, order: [['name', 'ASC']] });
}

export function policiesOfStore(storeId: string) {
  return models.StorePolicy.findAll({ where: { storeId }, order: [['type', 'ASC']] });
}

export async function catalogRoles(catalogId: string) {
  const catalog = await models.Catalog.findByPk(catalogId, {
    include: [{ association: 'roles', through: { attributes: [] } }],
  });
  return ((catalog?.get('roles') as { id: number }[] | undefined) ?? []).sort(
    (a, b) => a.id - b.id,
  );
}

export function catalogBookCount(catalogId: string) {
  return models.CatalogBook.count({ where: { catalogId } });
}

/** The catalog's books, any status, by title. */
export async function catalogBooks(catalogId: string): Promise<Book[]> {
  const links = await models.CatalogBook.findAll({ where: { catalogId }, attributes: ['bookId'] });
  if (links.length === 0) return [];
  return models.Book.findAll({
    where: { id: links.map((l) => l.bookId) },
    order: [
      ['title', 'ASC'],
      ['id', 'ASC'],
    ],
  });
}
